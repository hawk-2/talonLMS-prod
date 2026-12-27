import type { AssignmentContent } from "@hawk2/osprey";
import { shareSpace } from "../core/files/index.ts";
import type { AttachedFile } from "../core/records/index.ts";
import type { SchoolHomework } from "../core/live/index.ts";
import { httpArticle, type GenerateQuestions } from "../core/learning/index.ts";
import type { Candidate, Proposer } from "../core/test-dates/index.ts";
import type { FoundFile } from "./school/google-picker.ts";

/** Canvas is only offered on the website. */
export type AccountId = "blackbaud" | "google" | "canvas";
/** What the student typed to link an account. Each account uses its own part. */
export interface LinkForm {
  username: string;
  manual: boolean;
  address: string;
  token: string;
}
const ACCOUNTS: Record<string, { id: AccountId; name: string }> = {
  corvus: { id: "blackbaud", name: "Blackbaud" },
  merlin: { id: "google", name: "Google Classroom" },
  canvas: { id: "canvas", name: "Canvas" },
};
export const ACCOUNT_NAMES = Object.fromEntries(
  Object.values(ACCOUNTS).map((a) => [a.id, a.name]),
) as Record<AccountId, string>;
/** The account some homework came from. Every id starts with its source. */
export const accountOf = (id: string) => ACCOUNTS[id.split(":")[0]!];
export interface AccountStatus {
  id: AccountId;
  name: string;
  /** False when this copy of Talon hasn't been set up for it. */
  ready: boolean;
  linked: boolean;
  /** Whether the student can pick this account's files for Talon to read. Only Google needs it. */
  files?: boolean;
  /** It can tell Talon's server who the student is, so their plan can be saved there. */
  vouches?: boolean;
  /** The school username that last worked in this browser. */
  username?: string;
  /** The school's own address, for an account that needs one. */
  address?: string;
  /** Why an account that was linked needs linking again. */
  stopped?: string;
  signIn: { state: "idle" | "waiting" | "finishing" | "failed"; message?: string; url?: string };
}
/** What can be linked, from the helper on this computer or the hosted copy of Talon. */
export interface HelperStatus {
  helper: true;
  /** True on a website, where the sign-in opens in a new tab. */
  hosted?: true;
  ai: boolean;
  accounts: AccountStatus[];
}

export type Mode = "demo" | "live";
const MODE_KEY = "talon-mode";
const LINKED_KEY = "talon-linked";

/**
 * What opens: the student's own homework if they have been here before, and otherwise the linking
 * screen. Mock data opens only where it was turned on: it lasts for that tab, so the next visit
 * never starts in it. A linked school always wins over it.
 */
export function openMode(
  url: string,
  storage: Pick<Storage, "getItem"> | undefined,
  tab: Pick<Storage, "getItem" | "setItem"> | undefined,
): { mode: Mode; begun: boolean } {
  const params = new URL(url).searchParams;
  if (params.has("scene")) return { mode: "demo", begun: true };
  const asked = params.get("mode") === "demo";
  try {
    if (storage?.getItem(LINKED_KEY)) return { mode: "live", begun: true };
    if (asked) tab?.setItem(MODE_KEY, "demo");
    if (asked || tab?.getItem(MODE_KEY) === "demo") return { mode: "demo", begun: true };
    return { mode: "live", begun: storage?.getItem(MODE_KEY) === "live" };
  } catch {
    return { mode: asked ? "demo" : "live", begun: false };
  }
}

/** Remembers the choice: mock data for this tab, the rest for later visits. False if it can't. */
export function rememberMode(mode: Mode | "connect"): boolean {
  try {
    if (mode === "demo") {
      sessionStorage.setItem(MODE_KEY, "demo");
      return true;
    }
    sessionStorage.removeItem(MODE_KEY);
    if (mode === "connect") localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}
const LIVE_AI_KEY = "talon-live-ai";
/** Mock data asks Talon AI live, unless that was turned off in this tab. */
export function liveAiChosen(): boolean {
  try {
    return sessionStorage.getItem(LIVE_AI_KEY) !== "0";
  } catch {
    return true;
  }
}
export function keepLiveAi(on: boolean) {
  try {
    if (on) sessionStorage.removeItem(LIVE_AI_KEY);
    else sessionStorage.setItem(LIVE_AI_KEY, "0");
  } catch {
    /* It still works until the page is reloaded. */
  }
}
export function rememberLinked(linked: boolean) {
  try {
    if (linked) localStorage.setItem(LINKED_KEY, "1");
    else localStorage.removeItem(LINKED_KEY);
  } catch {
    /* The helper is asked again on the next visit. */
  }
}

/** Marks what mock data asks, so the model service keeps most of its daily limit for students. */
const SAMPLE = { "x-talon-sample": "1" };
export const modelFetch = (sample: boolean) =>
  ((url, init) =>
    fetch(
      url,
      sample ? { ...init, headers: { ...init?.headers, ...SAMPLE } } : init,
    )) as typeof fetch;

const post = (path: string, body: object, ms: number, headers = {}) =>
  fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });

const isStatus = (v: unknown): v is HelperStatus =>
  typeof v === "object" &&
  v !== null &&
  (v as { helper?: unknown }).helper === true &&
  Array.isArray((v as { accounts?: unknown }).accounts);

/** The helper only ever runs on the student's own computer. A website links in the browser. */
const onThisComputer = () => ["127.0.0.1", "localhost"].includes(location.hostname);
/** Loaded with the first status, so a button press can open the sign-in tab straight away. */
let hosted: typeof import("./hosted.ts") | undefined;

/** `withAi` waits until it's known whether Talon AI answers. `ai` can be false too early without it. */
export async function helperStatus(withAi = false): Promise<HelperStatus | null> {
  if (!onThisComputer()) {
    try {
      hosted ??= await import("./hosted.ts");
      return await hosted.status(withAi);
    } catch {
      return null;
    }
  }
  try {
    const response = await fetch("/live/status", { signal: AbortSignal.timeout(5000) });
    const value: unknown = await response.json();
    return isStatus(value) ? value : null;
  } catch {
    return null;
  }
}

async function change(path: string, body: object): Promise<HelperStatus> {
  let value: unknown;
  try {
    value = await (await post(path, body, 10_000)).json();
  } catch {
    throw new Error("Talon's helper stopped. Start it again on this computer.");
  }
  if (isStatus(value)) return value;
  const error = (value as { error?: unknown } | null)?.error;
  throw new Error(
    typeof error === "string" ? error : "Too many tries. Wait a minute, then try again.",
  );
}
export const pasteCallback = (url: string) => hosted!.paste(url);
export const signIn = (account: AccountId, form: LinkForm) =>
  hosted
    ? hosted.link(account, form)
    : change("/live/sign-in", {
        account,
        ...(form.username ? { username: form.username } : {}),
      });
/** Stops a sign-in under way without signing out of anything. */
export const cancelSignIn = async (account: AccountId): Promise<HelperStatus> =>
  hosted ? hosted.cancelLink(account) : signOut(account);
export const signOut = (account: AccountId) =>
  hosted ? hosted.unlink(account) : change("/live/sign-out", { account });
/** Only a hosted copy keeps a school login in this browser. */
export const keepSignedIn = () => hosted?.keepSignedIn();

export async function readHomework(): Promise<SchoolHomework> {
  if (hosted) return hosted.read();
  let value: { snapshot?: SchoolHomework; error?: unknown };
  try {
    const response = await fetch("/live/homework", { signal: AbortSignal.timeout(60_000) });
    value = await response.json();
  } catch {
    throw new Error("Talon couldn't read your homework. Check your connection and try again.");
  }
  if (!value.snapshot)
    throw new Error(typeof value.error === "string" ? value.error : "Your homework didn't load.");
  return value.snapshot;
}

async function fileBytes(id: string): Promise<Uint8Array | undefined> {
  if (hosted) return hosted.file(id);
  const { data } = (await (await post("/live/file", { id }, 45_000)).json()) as { data?: unknown };
  return typeof data === "string"
    ? Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))
    : undefined;
}

/** The files the student picks in Google's own list. */
export const googleFiles = async (id: string): Promise<FoundFile[]> =>
  hosted ? hosted.pickGoogleFiles(id) : [];

/** Reads files the student added. One without text couldn't be read. */
export async function readFiles(found: FoundFile[]): Promise<AttachedFile[]> {
  const { readFile } = await import("./attachments.ts");
  const read: AttachedFile[] = [];
  // One at a time, since a phone can't hold several photos at once.
  for (const { name, as, bytes } of found) {
    const contents = bytes
      ? await readFile(as ?? name, bytes).catch(() => {
          throw new Error("Talon's page reader didn't load. Check your connection and try again.");
        })
      : {};
    read.push({ name: name.trim().slice(0, 200) || "Added file", ...contents, added: true });
  }
  return read;
}

/** A teacher rarely attaches more, and each one is a download on the student's phone. */
const MAX_FILES = 6;

/** The assignment's page: what the teacher wrote and the files attached to it. Nothing if it can't be read. */
export async function readPage(
  id: string,
): Promise<{ instructions: string; files: AttachedFile[] } | undefined> {
  try {
    const content = hosted
      ? await hosted.assignment(id)
      : ((await (await post("/live/assignment", { id }, 20_000)).json()) as AssignmentContent);
    const listed = Array.isArray(content.files)
      ? content.files
      : (content.resources ?? []).map((name) => ({ id: "", name }));
    const files = await Promise.all(
      listed.map(async (file, place): Promise<AttachedFile> => {
        const name = file.name.trim().slice(0, 200) || "Attached file";
        if (!file.id) return { name };
        if (place >= MAX_FILES) return { name, unreadable: true };
        try {
          const bytes = await fileBytes(file.id);
          if (!bytes) return { name, unreadable: true };
          const { readFile } = await import("./attachments.ts");
          return { name, ...(await readFile(name, bytes)) };
        } catch {
          // The connection failed, so it's tried again the next time Talon opens.
          return { name };
        }
      }),
    );
    return {
      instructions: (content.instructions ?? "").trim().slice(0, 20_000),
      files: shareSpace(files),
    };
  } catch {
    return undefined;
  }
}

const quizFrom = async (reply: Promise<Response>): Promise<unknown[]> => {
  const { questions } = (await (await reply).json()) as { questions?: unknown };
  return Array.isArray(questions) ? questions : [];
};
export const askQuestions: GenerateQuestions = (input) => quizFrom(post("/quiz", input, 60_000));

export const askArticle = httpArticle(fetch.bind(globalThis), "/quiz/article");

const SAMPLE_QUIZ_MS = 30_000;
/** For mock data, which has saved questions: an empty or failed reply, or half a minute, ends the asking. */
export function askOrStop(): GenerateQuestions {
  let down = false;
  const end = Date.now() + SAMPLE_QUIZ_MS;
  return async (input) => {
    const left = end - Date.now();
    if (down || left <= 0) return [];
    const questions = await quizFrom(post("/quiz", input, left, SAMPLE)).catch(() => []);
    down = !questions.length;
    return questions;
  };
}

export const askDates: Proposer = async (source, timeZone) => {
  const reply = (await (await post("/test-dates", { ...source, timeZone }, 30_000)).json()) as {
    ok?: boolean;
    candidates?: Candidate[];
  };
  return reply.ok && Array.isArray(reply.candidates) ? reply.candidates : null;
};
