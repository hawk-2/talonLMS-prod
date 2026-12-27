// Reads Google Classroom straight from the browser, for a hosted copy of Talon. Google's own page
// asks for permission in its own window and sends back a read-only login that lasts about an hour.
// Renewing it without the student would need a hidden Google frame, which browsers that block
// third-party cookies refuse, so they link again when it runs out.
import { localDue, type AssignmentContent } from "@hawk2/osprey";
import type { SchoolHomework } from "../../core/live/index.ts";
import { download, pickFiles, type FoundFile } from "./google-picker.ts";
import type { SchoolReader } from "./reader.ts";

/** The same id and name as the helper's Classroom, so records stay the same between the two. */
const SOURCE = { id: "merlin", name: "Google Classroom" };
const KEY = "talon-google";
const CHANNEL = "talon-google";
const API = "https://classroom.googleapis.com/v1/";
const SCOPES = ["courses.readonly", "coursework.me.readonly", "announcements.readonly"].map(
  (name) => `https://www.googleapis.com/auth/classroom.${name}`,
);
/** Opens only the files a student picks in Google's own list. It's asked for by itself, and only then. */
const PICKED_FILES = "https://www.googleapis.com/auth/drive.file";

const DAY = 86_400_000;
const WAIT_MS = 10 * 60_000;
/** One request, and one whole read. */
const REQUEST_MS = 20_000;
const READ_MS = 60_000;
/** Asks Google to also sign a note that says which account linked. It opens nothing by itself. */
const WHO = "openid";
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
/** Google lists the newest classes first. */
const MAX_COURSES = 60;
const AT_ONCE = 6;

export const RAN_OUT = "Google's sign-in ran out. Link it again.";
const BLOCKED = "Google wouldn't let Talon read your classes. Your school may be blocking it.";
const UNREACHED = "Talon couldn't read Google Classroom. Try again.";
const NOT_LINKED = "Link Google Classroom first.";
const NOT_SET_UP = "Google Classroom can't be linked on this site yet.";

interface Login {
  /** Empty once Google has refused it. */
  token: string;
  until: number;
  /** Google's signed note about which account this is. Missing if Google sent none. */
  note?: string;
}
interface Course {
  id?: string;
  name?: string;
}
interface Material {
  driveFile?: { driveFile?: { id?: string; title?: string } };
  youtubeVideo?: { title?: string; alternateLink?: string };
  link?: { title?: string; url?: string };
  form?: { title?: string; formUrl?: string };
}
interface CourseWork {
  id?: string;
  title?: string;
  description?: string;
  materials?: Material[];
  dueDate?: { year?: number; month?: number; day?: number };
  /** Google leaves out zeros, so {} is midnight. */
  dueTime?: { hours?: number; minutes?: number };
}
interface Submission {
  courseWorkId?: string;
  state?: string;
}
interface Announcement {
  id?: string;
  text?: string;
  materials?: Material[];
  creationTime?: string;
  updateTime?: string;
}

/** Google answered, but not with what was asked for. */
class Refused extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Google answered with ${status}`);
    this.status = status;
  }
}
const refusedWith = (error: unknown, ...codes: number[]) =>
  error instanceof Refused && codes.includes(error.status);

/** What the tests swap out. */
export interface Browser {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">;
  now: () => number;
  timeZone: () => string;
}
const real: Browser = {
  fetch: (url, init) => fetch(url, init),
  storage: () => localStorage,
  now: () => Date.now(),
  timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
};

/** Google's due dates are in UTC. One without a time stays on the date the teacher picked. */
export function dueOf(
  { dueDate, dueTime }: Pick<CourseWork, "dueDate" | "dueTime">,
  timeZone: string,
): { date: string; time?: string } | undefined {
  const { year, month, day } = dueDate ?? {};
  if (!year || !month || !day) return undefined;
  const at = new Date(Date.UTC(year, month - 1, day, dueTime?.hours ?? 0, dueTime?.minutes ?? 0));
  if (Number.isNaN(at.getTime())) return undefined;
  return dueTime ? localDue(at.toISOString(), timeZone) : { date: at.toISOString().slice(0, 10) };
}

/** Only work the student has handed in counts. Work they took back is open again. */
const statusOf = (state?: string) =>
  state === "RETURNED" ? "returned" : state === "TURNED_IN" ? "submitted" : "open";

const fileNames = (materials: Material[] = []) =>
  materials.flatMap((m) => m.driveFile?.driveFile?.title?.trim() || []);
const linkNames = (materials: Material[] = []) =>
  materials.flatMap(
    ({ youtubeVideo, link, form }) =>
      youtubeVideo?.title ||
      youtubeVideo?.alternateLink ||
      link?.title ||
      link?.url ||
      form?.title ||
      form?.formUrl ||
      [],
  );
const lines = (...parts: (string | undefined)[]) =>
  parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join("\n");

/** The helper joins ids with colons, so one that holds a colon can't be used. */
const usable = (id: string | undefined): id is string => Boolean(id) && !id!.includes(":");

/** The note, if it was made for this sign-in. Talon's server checks the signature. */
function noteIn(answer: URLSearchParams, nonce: string): string | undefined {
  const note = answer.get("id_token") ?? "";
  try {
    const body = note.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(body)) as { nonce?: unknown }).nonce === nonce ? note : undefined;
  } catch {
    return undefined;
  }
}

/** The access Google gave, or an error a student can read. */
export function readAnswer(
  answer: URLSearchParams,
  now: number,
  nonce = "",
  scopes = SCOPES,
): Login {
  const error = answer.get("error");
  if (error === "access_denied")
    throw new Error("Talon wasn't given permission. Link it again and choose Continue.");
  if (error === "admin_policy_enforced" || error === "org_internal")
    throw new Error("Your school blocks Talon from Google Classroom.");
  const token = answer.get("access_token") ?? "";
  if (error || !/^[\w.~+/=-]+$/.test(token))
    throw new Error("Google's sign-in didn't work. Try again.");
  // Google can answer with its other name for the coursework access.
  const granted = (answer.get("scope") ?? "")
    .split(" ")
    .map((scope) => scope.replace("student-submissions.me.readonly", "coursework.me.readonly"));
  if (!scopes.every((scope) => granted.includes(scope)))
    throw new Error("Talon needs every box ticked on Google's page. Link it again.");
  // A minute early, so a read doesn't start on a login that's about to end.
  const seconds = Number(answer.get("expires_in")) || 3600;
  const note = noteIn(answer, nonce);
  return { token, until: now + (seconds - 60) * 1000, ...(note ? { note } : {}) };
}

/** At most `max` of the given jobs run at the same time. */
function limiter(max: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (running >= max) await new Promise<void>((go) => waiting.push(go));
    else running++;
    try {
      return await job();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

const failed = (message: string): SchoolHomework => ({
  sources: [{ ...SOURCE, ok: false, message }],
  assignments: [],
  announcements: [],
});

export interface GoogleReader extends SchoolReader {
  link(signal?: AbortSignal): Promise<void>;
  /** It was linked, and the login has run out since. */
  stopped(): boolean;
  /** Whether this copy of Talon can show Google's list of files. */
  picks(): Promise<boolean>;
  /** Asks the student which of an assignment's files Talon can read, and gets those. */
  pick(id: string): Promise<FoundFile[]>;
  /** Google's note about who linked, while it's still good. */
  note(): string | undefined;
}

export function createGoogleReader(browser: Browser = real): GoogleReader {
  let client = "";
  let picker = "";
  /** Good for the files picked so far, and never saved. */
  let drive: Login | undefined;
  let cancel: ((reason: string) => void) | undefined;
  // Some private windows have no storage. The login then lasts as long as the page.
  let temporary: Login | undefined;

  function saved(): Login | undefined {
    if (temporary) return temporary;
    try {
      const login = JSON.parse(browser.storage().getItem(KEY) ?? "null") as Login | null;
      return typeof login?.token === "string" && typeof login.until === "number"
        ? login
        : undefined;
    } catch {
      return undefined;
    }
  }
  function save(login: Login) {
    try {
      browser.storage().setItem(KEY, JSON.stringify(login));
      temporary = undefined;
    } catch {
      temporary = login;
    }
  }
  function forget() {
    temporary = drive = undefined;
    try {
      browser.storage().removeItem(KEY);
    } catch {
      /* Nothing was saved there. */
    }
  }
  /** Still linked, but the student has to sign in again. A newer login is left alone. */
  function ranOut(token: string) {
    if (saved()?.token === token) save({ token: "", until: 0 });
  }
  const working = () => {
    const login = saved();
    return login?.token && login.until > browser.now() ? login.token : undefined;
  };

  async function clientId(): Promise<string> {
    if (client) return client;
    try {
      const reply = await browser.fetch("/signin/config.json", {
        signal: AbortSignal.timeout(5000),
      });
      const { google, picker: key } = (await reply.json()) as {
        google?: unknown;
        picker?: unknown;
      };
      client = typeof google === "string" ? google.trim() : "";
      picker = typeof key === "string" ? key.trim() : "";
    } catch {
      /* Asked again next time. */
    }
    return client;
  }

  async function get<T>(path: string, token: string, signal?: AbortSignal): Promise<T> {
    const limit = AbortSignal.timeout(REQUEST_MS);
    const reply = await browser.fetch(API + path, {
      headers: { authorization: `Bearer ${token}` },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
    if (!reply.ok) throw new Refused(reply.status);
    return (await reply.json()) as T;
  }

  /** Every page of a list, up to a limit. `cut` is true when there was more. */
  async function list<T>(
    ask: (path: string) => Promise<Record<string, unknown>>,
    path: string,
    field: string,
    query: Record<string, string> = {},
    enough: (rows: T[]) => boolean = () => false,
  ): Promise<{ rows: T[]; cut: boolean }> {
    const rows: T[] = [];
    let token = "";
    for (let page = 0; page < MAX_PAGES; page++) {
      const search = new URLSearchParams({
        ...query,
        pageSize: String(PAGE_SIZE),
        ...(token ? { pageToken: token } : {}),
      });
      const reply = await ask(`${path}?${search}`);
      rows.push(...((reply[field] as T[] | undefined) ?? []));
      const next = reply.nextPageToken;
      if (typeof next !== "string" || !next) return { rows, cut: false };
      if (next === token || enough(rows)) break;
      token = next;
    }
    return { rows, cut: true };
  }

  async function readAll(token: string): Promise<SchoolHomework> {
    const stop = new AbortController();
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(READ_MS)]);
    const turn = limiter(AT_ONCE);
    let expired = false;
    const ask = (path: string) =>
      turn(async () => {
        try {
          return await get<Record<string, unknown>>(path, token, signal);
        } catch (error) {
          // Every other request would be refused the same way.
          if (refusedWith(error, 401)) {
            expired = true;
            stop.abort();
          }
          throw error;
        }
      });

    const timeZone = browser.timeZone();
    const since = browser.now() - 30 * DAY;
    const school: SchoolHomework = { sources: [], assignments: [], announcements: [] };
    const missed: string[] = [];
    let blocked = 0;

    async function readCourse(id: string, course: string) {
      const base = `courses/${encodeURIComponent(id)}`;
      const [work, handedIn, news] = await Promise.allSettled([
        list<CourseWork>(ask, `${base}/courseWork`, "courseWork"),
        list<Submission>(ask, `${base}/courseWork/-/studentSubmissions`, "studentSubmissions", {
          userId: "me",
        }),
        // Newest first, so the rest can be skipped once they're old.
        list<Announcement>(
          ask,
          `${base}/announcements`,
          "announcements",
          { orderBy: "updateTime desc" },
          (rows) => Date.parse(rows.at(-1)?.updateTime ?? "") < since,
        ),
      ]);
      // Without the submissions, finished work would come back as open.
      if (work.status === "fulfilled" && handedIn.status === "fulfilled") {
        const states = new Map(handedIn.value.rows.map((s) => [s.courseWorkId, s.state]));
        for (const w of work.value.rows) {
          if (!usable(w.id) || !w.title?.trim()) continue;
          if (handedIn.value.cut && !states.has(w.id)) continue;
          const due = dueOf(w, timeZone);
          const instructions = lines(
            w.description,
            ...fileNames(w.materials),
            ...linkNames(w.materials),
          );
          school.assignments.push({
            id: `${SOURCE.id}:${id}:${w.id}`,
            title: w.title,
            course,
            status: statusOf(states.get(w.id)),
            ...(due ? { due } : {}),
            ...(instructions ? { instructions } : {}),
          });
        }
      } else {
        missed.push(course);
        const errors = [work, handedIn].flatMap((r) => (r.status === "rejected" ? r.reason : []));
        if (errors.every((error) => refusedWith(error, 403))) blocked++;
      }
      if (news.status === "fulfilled")
        for (const a of news.value.rows) {
          const text = lines(a.text, ...fileNames(a.materials), ...linkNames(a.materials));
          const posted = Date.parse(a.creationTime ?? "");
          if (!usable(a.id) || !text || !(posted >= since)) continue;
          school.announcements.push({
            id: `${SOURCE.id}:${id}:${a.id}`,
            course,
            text,
            postedAt: new Date(posted).toISOString(),
          });
        }
      // A class can keep its announcements private. Any other failure is worth another try.
      else if (!refusedWith(news.reason, 403, 404) && !missed.includes(course)) missed.push(course);
    }

    try {
      const { rows } = await list<Course>(ask, "courses", "courses", {
        studentId: "me",
        courseStates: "ACTIVE",
      });
      const courses = rows
        .filter((c) => usable(c.id))
        .slice(0, MAX_COURSES)
        .map((c) => ({ id: c.id!, name: c.name?.trim() || "Class" }));
      // Names every class, including ones with nothing due. Reading what's in them needs more access.
      school.materials = courses.map(({ name }) => ({ course: name }));
      await Promise.all(courses.map((c) => readCourse(c.id, c.name)));
      if (expired) throw new Refused(401);
      if (courses.length && blocked === courses.length) return failed(BLOCKED);
    } catch (error) {
      if (expired) {
        ranOut(token);
        return failed(RAN_OUT);
      }
      return failed(refusedWith(error, 403) ? BLOCKED : UNREACHED);
    }
    // Not ok when a class is missing, so its homework from the last read isn't taken for deleted.
    const others = missed.length - 1;
    const more = others > 0 ? ` and ${others} other ${others === 1 ? "class" : "classes"}` : "";
    school.sources = [
      missed.length
        ? { ...SOURCE, ok: false, message: `Talon couldn't read ${missed[0]}${more} on Google.` }
        : { ...SOURCE, ok: true },
    ];
    return school;
  }

  /** Waits for the answer to this sign-in. Rejects when the student gives up on it. */
  const answerTo = (state: string, tab: Window) =>
    new Promise<URLSearchParams>((resolve, reject) => {
      const started = browser.now();
      const channel = new BroadcastChannel(CHANNEL);
      const finish = () => {
        clearInterval(timer);
        channel.close();
        removeEventListener("message", onMessage);
        cancel = undefined;
      };
      const giveUp = (reason: string) => {
        finish();
        reject(new Error(reason));
      };
      const onMessage = (event: MessageEvent) => {
        const data = event.data as { type?: unknown; answer?: unknown } | null;
        if (event.origin !== location.origin || data?.type !== "talon:google-answer") return;
        const answer = new URLSearchParams(String(data.answer));
        // Anything else is another tab's sign-in, or one Talon didn't start.
        if (answer.get("state") !== state) return;
        finish();
        resolve(answer);
      };
      channel.addEventListener("message", onMessage);
      addEventListener("message", onMessage);
      // Google's page can make an open window read as closed. The student is only back here with
      // this page in front, so that's what counts, and for longer if the window looked closed
      // while they were still away in it.
      let cutOff = false;
      let back = 0;
      const timer = setInterval(() => {
        if (browser.now() - started > WAIT_MS)
          return giveUp("Google's sign-in took too long. Try again.");
        const here = document.hasFocus();
        if (!tab.closed || !here) {
          if (tab.closed) cutOff = true;
          back = 0;
          return;
        }
        back ||= browser.now();
        if (browser.now() - back >= (cutOff ? 10_000 : 2000))
          giveUp(
            "Google's window closed before it finished. If it said Talon is blocked, ask your school.",
          );
      }, 500);
      cancel = giveUp;
    });

  return {
    source: SOURCE,
    ready: async () => Boolean(await clientId()),
    linked: () => Boolean(working()),
    stopped: () => Boolean(saved()) && !working(),
    note: () => (working() ? saved()?.note : undefined),
    async link(signal) {
      cancel?.("Google's sign-in was started again.");
      // Opened before anything is waited for, or the browser takes it for an unwanted pop-up.
      const tab = window.open("about:blank", "_blank", "popup,width=520,height=680");
      if (!tab)
        throw new Error("Your browser blocked Google's window. Allow pop-ups, then try again.");
      const state = crypto.randomUUID();
      const nonce = crypto.randomUUID();
      try {
        const waiting = answerTo(state, tab);
        signal?.addEventListener("abort", () => cancel?.("Google's sign-in was stopped."), {
          once: true,
        });
        // The wait can end while the address is still being made.
        waiting.catch(() => {});
        const id = await clientId();
        if (!id) {
          cancel?.("");
          throw new Error(NOT_SET_UP);
        }
        const search = new URLSearchParams({
          client_id: id,
          redirect_uri: `${location.origin}/google/`,
          response_type: "token id_token",
          scope: [WHO, ...SCOPES].join(" "),
          state,
          nonce,
          // Many students are signed in to their own account as well as the school's.
          prompt: "select_account",
        });
        if (!tab.closed)
          tab.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${search}`;
        save(readAnswer(await waiting, browser.now(), nonce));
      } finally {
        tab.close();
      }
    },
    async unlink() {
      cancel?.("Google's sign-in was stopped.");
      const token = working();
      forget();
      if (!token) return;
      // Google doesn't let a page read the reply, but the request still ends the login.
      await browser
        .fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          mode: "no-cors",
          credentials: "omit",
          keepalive: true,
          body: new URLSearchParams({ token }),
          signal: AbortSignal.timeout(5000),
        })
        .catch(() => {});
    },
    async read() {
      if (!saved()) return failed(NOT_LINKED);
      const token = working();
      if (!token) return failed(RAN_OUT);
      try {
        const school = await readAll(token);
        // The student signed out while this was running.
        return saved() ? school : failed(NOT_LINKED);
      } catch {
        return failed(UNREACHED);
      }
    },
    async assignment(id): Promise<AssignmentContent> {
      const [source, course, work, extra] = id.split(":");
      if (source !== SOURCE.id || !course || !work || extra !== undefined)
        throw new Error("That isn't Google Classroom work.");
      if (!saved()) throw new Error(NOT_LINKED);
      const token = working();
      if (!token) throw new Error(RAN_OUT);
      try {
        const page = await get<CourseWork>(
          `courses/${encodeURIComponent(course)}/courseWork/${encodeURIComponent(work)}`,
          token,
        );
        const instructions = lines(page.description, ...linkNames(page.materials));
        return {
          ...(instructions ? { instructions } : {}),
          resources: fileNames(page.materials),
        };
      } catch (error) {
        if (!refusedWith(error, 401)) throw new Error(UNREACHED);
        ranOut(token);
        throw new Error(RAN_OUT);
      }
    },
    // The files are in Drive, which Talon only opens when the student picks them.
    file: async () => undefined,
    picks: async () => Boolean((await clientId()) && picker),
    async pick(id) {
      cancel?.("Google's window was opened again.");
      const [source, course, work] = id.split(":");
      const token = working();
      if (source !== SOURCE.id || !course || !work || !token) throw new Error(RAN_OUT);
      const allowed = drive && drive.until > browser.now() ? drive : undefined;
      // As when linking, the window has to open before anything is waited for.
      const tab = allowed
        ? undefined
        : window.open("about:blank", "_blank", "popup,width=520,height=680");
      if (tab === null)
        throw new Error("Your browser blocked Google's window. Allow pop-ups, then try again.");
      try {
        if (tab) {
          const state = crypto.randomUUID();
          const waiting = answerTo(state, tab);
          waiting.catch(() => {});
          const search = new URLSearchParams({
            client_id: await clientId(),
            redirect_uri: `${location.origin}/google/`,
            response_type: "token",
            scope: PICKED_FILES,
            state,
          });
          if (!tab.closed)
            tab.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${search}`;
          drive = readAnswer(await waiting, browser.now(), "", [PICKED_FILES]);
        }
      } finally {
        tab?.close();
      }
      const login = allowed ?? drive!;
      const page = await get<CourseWork>(
        `courses/${encodeURIComponent(course)}/courseWork/${encodeURIComponent(work)}`,
        token,
      ).catch((error: unknown) => {
        if (!refusedWith(error, 401)) throw new Error(UNREACHED);
        ranOut(token);
        throw new Error(RAN_OUT);
      });
      const ids = (page.materials ?? []).flatMap((m) => m.driveFile?.driveFile?.id || []);
      if (!ids.length) throw new Error("There aren't any Google files on this one now.");
      const picked = await pickFiles({
        ids,
        token: login.token,
        key: picker,
        app: client.split("-")[0]!,
      });
      return Promise.all(picked.map((file) => download(file, login.token, browser.fetch)));
    },
  };
}

export const googleReader: GoogleReader = createGoogleReader();
