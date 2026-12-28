// Links school accounts from a hosted copy of Talon, where no helper runs. Blackbaud is handled here:
// its sign-in opens in its own tab, and the school session is kept in this browser. Google Classroom
// and Canvas have readers of their own in school/.
import {
  AccountError,
  finishSignIn,
  getAssignment,
  getFile,
  isBlackbaudCallback,
  loadSnapshot,
  openSignInPopup,
  renewSignIn,
  startSignIn,
  waitForCallback,
  type Account,
  type AssignmentContent,
} from "@hawk2/osprey";
import { claimDevice, leaveDevice } from "./device.ts";
import { clearSchoolCookies } from "./school-cookies.ts";
import type { SchoolHomework } from "../core/live/index.ts";
import type { AccountId, AccountStatus, HelperStatus, LinkForm } from "./live.ts";
import { CANVAS_STOPPED, canvasReader } from "./school/canvas.ts";
import { RAN_OUT, googleReader } from "./school/google.ts";
import { mergeHomework } from "./school/merge.ts";

export { AccountError };

const KEY = "talon-blackbaud";
/** When the login was last made or renewed. */
const AT_KEY = "talon-blackbaud-at";
/** Blackbaud drops a login unused for 90 minutes, so an open Talon renews it well before. */
const RENEW_AFTER = 40 * 60_000;
/** The username from the last sign-in that worked. It never leaves this browser except to sign in. */
const NAME_KEY = "talon-school-username";
/** A sign-in that needs nobody takes a few seconds. One still going after this needs the student. */
const QUIET_MS = 25_000;
/** Blackbaud attempts run out after a while, and so does this wait. */
const WAIT_MS = 10 * 60_000;

let signIn: AccountStatus["signIn"] = { state: "idle" };
let cancel: (() => void) | undefined;
let attemptNumber = 0;
let available: boolean | undefined;

type ReaderId = Exclude<AccountId, "blackbaud">;
const READERS = { google: googleReader, canvas: canvasReader };
const readers = Object.values(READERS);
const readerOf = (id: string) => readers.find((r) => id.startsWith(`${r.source.id}:`));
/** The link under way for each account that has a reader. `turn` tells an old one from the latest. */
const jobs: Record<
  ReaderId,
  { signIn: AccountStatus["signIn"]; turn: number; cancelled?: boolean; stop?: AbortController }
> = {
  google: { signIn: { state: "idle" }, turn: 0 },
  canvas: { signIn: { state: "idle" }, turn: 0 },
};
let googleReady = false;
let googlePicks = false;
/** The Canvas address last typed, so a mistake in the token doesn't cost the student both. */
let canvasTyped = "";
/** Whether the site's model service answered, and when it was last asked. */
let ai = false;
let aiAsked = 0;
let asking: Promise<void> | undefined;

/** The site sends /ai/ to its model service. A copy put online without one answers with a page, which reads as no. */
function checkAi(): Promise<void> {
  if (asking) return asking;
  if (ai || Date.now() - aiAsked < 60_000) return Promise.resolve();
  aiAsked = Date.now();
  const ask = async () => {
    try {
      const reply = await fetch("/ai/healthz", { signal: AbortSignal.timeout(6000) });
      ai = reply.ok && ((await reply.json()) as { ok?: unknown }).ok === true;
    } catch {
      ai = false;
    }
  };
  return (asking = ask().finally(() => (asking = undefined)));
}

// Some cross-site frames cannot access browser storage. Keep their session
// only for the lifetime of this document.
let temporary: Account | undefined;
function saved(): Account | undefined {
  if (temporary) return temporary;
  try {
    const account = JSON.parse(localStorage.getItem(KEY) ?? "null") as Account | null;
    const b = account?.blackbaud;
    return b?.session && b.renewal && b.instance ? { teamCode: "", blackbaud: b } : undefined;
  } catch {
    return undefined;
  }
}
function save(account: Account) {
  try {
    localStorage.setItem(KEY, JSON.stringify(account));
    localStorage.setItem(AT_KEY, String(Date.now()));
    temporary = undefined;
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
    temporary = account;
  }
}
function forget() {
  temporary = undefined;
  try {
    localStorage.removeItem(KEY);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
  }
}

function username(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}
function keepUsername(name: string) {
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* The student types it again next time. */
  }
}

export const schoolSession = () => saved()?.blackbaud?.session;
export const googleNote = () => googleReader.note();
export const canvasProof = () => canvasReader.proof();

const request = (url: string, init: RequestInit = {}) => {
  const limit = AbortSignal.timeout(60_000);
  return fetch(url, {
    ...init,
    redirect: "error",
    signal: init.signal ? AbortSignal.any([init.signal, limit]) : limit,
  });
};
const explain = (error: unknown) =>
  error instanceof AccountError && !["unavailable", "bad-code"].includes(error.kind)
    ? error.message
    : "Talon couldn't reach the school service. Try again.";

/**
 * Null when this copy was put online without a relay, and so can't link anything. The model service
 * sleeps when nobody's using it and takes seconds to wake, so only `withAi` waits for its answer.
 */
export async function status(withAi = false): Promise<HelperStatus | null> {
  if (available === undefined) {
    try {
      const reply = await fetch("/signin/config.json", { signal: AbortSignal.timeout(5000) });
      available = Boolean(((await reply.json()) as { relay?: string }).relay);
    } catch {
      return null;
    }
  }
  if (!available) return null;
  const model = checkAi();
  googleReady = await googleReader.ready().catch(() => false);
  googlePicks = await googleReader.picks().catch(() => false);
  if (withAi) await model;
  return current();
}

const current = (): HelperStatus => ({
  helper: true,
  hosted: true,
  ai,
  accounts: [
    {
      id: "blackbaud",
      name: "Blackbaud",
      ready: true,
      linked: Boolean(saved()),
      vouches: Boolean(saved()),
      username: username(),
      signIn,
    },
    {
      id: "google",
      name: "Google Classroom",
      ready: googleReady,
      linked: googleReader.linked(),
      vouches: Boolean(googleNote()),
      ...(googleReader.stopped() ? { stopped: RAN_OUT } : {}),
      files: googlePicks,
      signIn: jobs.google.signIn,
    },
    {
      id: "canvas",
      name: "Canvas",
      ready: true,
      linked: canvasReader.linked(),
      vouches: Boolean(canvasProof()),
      ...(canvasReader.stopped() ? { stopped: CANVAS_STOPPED } : {}),
      address: canvasTyped || canvasReader.address(),
      signIn: jobs.canvas.signIn,
    },
  ],
});

/** Call this straight from the button press, or the browser blocks the new tab. */
export async function link(account: AccountId, form: LinkForm): Promise<HelperStatus> {
  if (account === "blackbaud") return linkBlackbaud(form.username, form.manual);
  if (account === "google") return linkReader("google", (signal) => googleReader.link(signal));
  canvasTyped = form.address;
  return linkReader("canvas", (signal) => canvasReader.link(form.address, form.token, signal));
}

/** Starts linking and says so at once. The page asks for the status until it's settled. */
function linkReader(id: ReaderId, start: (signal: AbortSignal) => Promise<void>): HelperStatus {
  const job = jobs[id];
  const turn = ++job.turn;
  job.stop?.abort();
  job.stop = new AbortController();
  job.cancelled = false;
  job.signIn = { state: id === "google" ? "waiting" : "finishing" };
  start(job.stop.signal).then(
    () => {
      if (turn === job.turn) {
        if (id === "canvas" ? canvasProof() : googleNote()) claimDevice(id);
        job.signIn = { state: "idle" };
      }
      // The student pressed Cancel and then finished in the other window anyway.
      else if (job.cancelled) void READERS[id].unlink();
    },
    (error: unknown) => {
      if (turn !== job.turn) return;
      const message = error instanceof Error ? error.message : "That didn't go through. Try again.";
      job.signIn = { state: "failed", message };
    },
  );
  return current();
}

async function linkBlackbaud(name: string, manual: boolean): Promise<HelperStatus> {
  cancel?.();
  const mine = ++attemptNumber;
  const tab = manual ? null : openSignInPopup();
  if (!manual && !tab)
    throw new Error("Your browser blocked the sign-in tab. Allow pop-ups, then try again.");
  signIn = { state: "waiting" };
  cancel = () => tab?.close();
  try {
    // Someone else's cookies must not sign this student in.
    if (name !== username()) await clearSchoolCookies();
    const { url, attempt } = await startSignIn(request, "", "", name);
    if (mine !== attemptNumber) return current();
    if (!tab) {
      signIn = { state: "waiting", url };
      const timer = setTimeout(() => {
        if (mine !== attemptNumber) return;
        cancel?.();
        signIn = { state: "failed", message: "Sign-in expired. Try again." };
      }, WAIT_MS);
      manualAttempt = { mine, attempt, name };
      cancel = () => {
        clearTimeout(timer);
        manualAttempt = undefined;
      };
      return current();
    }
    void finish(tab, mine, attempt, name);
    tab.location.href = `/signin/#${new URLSearchParams({ url, attempt })}`;
  } catch (error) {
    if (mine === attemptNumber) {
      tab?.close();
      signIn = { state: "failed", message: explain(error) };
    }
  }
  return current();
}

async function finish(tab: Window, mine: number, attempt: string, name: string) {
  const callback = await new Promise<string | undefined>((resolve) => {
    const started = Date.now();
    const settle = (url?: string) => {
      clearInterval(timer);
      stop();
      resolve(url);
    };
    const stop = waitForCallback(attempt, settle);
    const timer = setInterval(() => {
      // Closing and sending can happen together, so the address gets a moment to arrive.
      if (tab.closed || Date.now() - started > WAIT_MS) {
        clearInterval(timer);
        setTimeout(settle, 500);
      }
    }, 500);
    cancel = () => {
      settle();
      tab?.close();
    };
  });
  if (mine !== attemptNumber) return;
  tab?.close();
  if (!callback) {
    signIn = { state: "failed", message: "The sign-in tab was closed before it finished." };
    return;
  }
  await complete(mine, attempt, callback, name);
}

let manualAttempt: { mine: number; attempt: string; name: string } | undefined;

export async function paste(callback: string) {
  if (!manualAttempt) throw new Error("Start sign-in again.");
  if (
    !isBlackbaudCallback(callback) ||
    !new URL(callback).searchParams.get("state") ||
    !new URL(callback).searchParams.get("code")
  )
    throw new Error("Paste the full Blackbaud address from the error page.");
  const { mine, attempt, name } = manualAttempt;
  cancel?.();
  await complete(mine, attempt, callback, name);
  return current();
}

async function complete(mine: number, attempt: string, callback: string, name: string) {
  signIn = { state: "finishing" };
  try {
    const blackbaud = await finishSignIn(request, "", "", attempt, callback);
    if (mine !== attemptNumber) return;
    claimDevice("blackbaud");
    save({ teamCode: "", blackbaud });
    keepUsername(name);
    signIn = { state: "idle" };
  } catch (error) {
    if (mine === attemptNumber) signIn = { state: "failed", message: explain(error) };
  }
}

/** Stops a sign-in that's under way. Everything already on this device stays. */
export function cancelLink(account: AccountId): HelperStatus {
  if (account !== "blackbaud") {
    const job = jobs[account];
    job.turn++;
    job.cancelled = true;
    job.stop?.abort();
    job.signIn = { state: "idle" };
    return current();
  }
  attemptNumber++;
  cancel?.();
  cancel = undefined;
  signIn = { state: "idle" };
  return current();
}

/**
 * Signs in again with the cookies the last sign-in left in this browser, in a frame nobody sees.
 * Gives nothing when the school wants a person, such as for a password. Never throws.
 */
async function signInQuietly(): Promise<Account | undefined> {
  const name = username();
  if (!name || temporary || !available || ["waiting", "finishing"].includes(signIn.state))
    return undefined;
  const mine = attemptNumber;
  const frame = document.createElement("iframe");
  try {
    const { url, attempt } = await startSignIn(request, "", "", name);
    const callback = await new Promise<string | undefined>((resolve) => {
      const settle = (address?: string) => {
        clearTimeout(timer);
        stop();
        removeEventListener("message", onMessage);
        resolve(address);
      };
      const onMessage = (event: MessageEvent) => {
        if (event.source === frame.contentWindow && event.data?.type === "talon:needs-student")
          settle();
      };
      const stop = waitForCallback(attempt, settle);
      const timer = setTimeout(settle, QUIET_MS);
      addEventListener("message", onMessage);
      frame.inert = true;
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.style.cssText =
        "position:fixed;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
      frame.src = `/signin/#${new URLSearchParams({ url, attempt, quiet: "1" })}`;
      document.body.append(frame);
    });
    // The student signed out or started a sign-in of their own meanwhile.
    if (!callback || mine !== attemptNumber) return undefined;
    const blackbaud = await finishSignIn(request, "", "", attempt, callback);
    if (mine !== attemptNumber) return undefined;
    const account = { teamCode: "", blackbaud };
    save(account);
    return account;
  } catch {
    return undefined;
  } finally {
    frame.remove();
  }
}

/** Signs out of one account. The others and the plan stay. */
export async function unlink(account: AccountId): Promise<HelperStatus> {
  cancelLink(account);
  const device = leaveDevice(account);
  if (device)
    void fetch("/students/device", {
      method: "DELETE",
      headers: { "x-talon-blackbaud-session": device },
      keepalive: true,
    }).catch(() => {});
  if (account !== "blackbaud") {
    if (account === "canvas") canvasTyped = "";
    await READERS[account].unlink();
    return current();
  }
  forget();
  keepUsername("");
  await clearSchoolCookies();
  return current();
}

const failed = (message: string, source = { id: "corvus", name: "Blackbaud" }): SchoolHomework => ({
  sources: [{ ...source, ok: false, message }],
  assignments: [],
  announcements: [],
});

/** The files the student picks from one assignment in Google Classroom. */
export const pickGoogleFiles = (id: string) => googleReader.pick(id);

/** Every linked account at once. One that can't be read says so and leaves the others alone. */
export async function read(): Promise<SchoolHomework> {
  const linked = readers.filter((r) => r.linked());
  // Google's login can run out while Talon is open. Its reader says so.
  if (!linked.length && !saved() && googleReader.stopped()) return googleReader.read();
  if (!linked.length) return readBlackbaud();
  const unread = (source?: { id: string; name: string }) => () =>
    failed(`${source?.name ?? "Blackbaud"} couldn't be read. Try Refresh.`, source);
  return mergeHomework(
    await Promise.all([
      ...(saved() ? [readBlackbaud().catch(unread())] : []),
      ...linked.map((r) => r.read().catch(unread(r.source))),
    ]),
  );
}

/** Renewals work once, so two tabs never read at the same time. */
async function readBlackbaud(): Promise<SchoolHomework> {
  return !temporary && navigator.locks ? await navigator.locks.request(KEY, readNow) : readNow();
}

async function readNow(): Promise<SchoolHomework> {
  const account = saved();
  if (!account) throw new Error("Link your school first.");
  let latest = account;
  let expired = false;
  /** False once the student has signed out or linked again while this was running. */
  const still = () => saved()?.blackbaud?.renewal === latest.blackbaud?.renewal;
  try {
    const load = () =>
      loadSnapshot(
        request,
        "",
        latest,
        (next) => {
          if (!still()) return;
          latest = next;
          save(next);
        },
        undefined,
        { onExpired: () => (expired = true) },
      );
    const snapshot = await load();
    if (!expired) return snapshot;
    const again = still() ? await signInQuietly() : undefined;
    if (again) {
      latest = again;
      expired = false;
      const second = await load();
      if (!expired) return second;
    }
    if (still()) forget();
    return failed("Your Blackbaud sign-in ran out. Link it again.");
  } catch (error) {
    return failed(explain(error));
  }
}

let renewTried = 0;
/** Renews the login before Blackbaud would drop it. One that's already gone is left for the next read. */
export async function keepSignedIn(): Promise<void> {
  const due = () => {
    if (temporary || !saved() || Date.now() - renewTried < 10 * 60_000) return false;
    return Date.now() - Number(localStorage.getItem(AT_KEY) ?? 0) >= RENEW_AFTER;
  };
  if (!due()) return;
  const renew = async () => {
    const account = saved();
    // Another tab may have renewed it while this one waited.
    if (!account?.blackbaud || !due()) return;
    renewTried = Date.now();
    const blackbaud = await renewSignIn(request, "", "", account.blackbaud.renewal);
    if (saved()?.blackbaud?.renewal === account.blackbaud.renewal) save({ ...account, blackbaud });
  };
  try {
    await (navigator.locks ? navigator.locks.request(KEY, renew) : renew());
  } catch {
    /* The next read says so if the login is gone. */
  }
}

let renewedAt = 0;
/** One assignment's full page. */
export const assignment = (id: string): Promise<AssignmentContent> =>
  readerOf(id)?.assignment(id) ??
  withAccount((account) => getAssignment(request, "", account, id, AbortSignal.timeout(20_000)));

/** One attached file's bytes, or nothing if it can't be sent. */
export const file = (id: string): Promise<Uint8Array | undefined> =>
  readerOf(id)?.file(id) ??
  withAccount((account) => getFile(request, "", account, id, AbortSignal.timeout(45_000)));

/** Asks with the school session. One that ran out since the last read is renewed once. */
export async function withAccount<T>(ask: (account: Account) => Promise<T>): Promise<T> {
  const account = saved();
  if (!account?.blackbaud) throw new Error("Link your school first.");
  try {
    return await ask(account);
  } catch (error) {
    if (!(error instanceof AccountError) || error.kind !== "expired") throw error;
  }
  const renew = async () => {
    const latest = saved();
    if (!latest?.blackbaud) throw new Error("Link your school first.");
    // Another request may have renewed it already.
    if (latest.blackbaud.session !== account.blackbaud!.session) return latest;
    if (Date.now() - renewedAt < 60_000) throw new Error("Renewed a moment ago.");
    renewedAt = Date.now();
    let blackbaud;
    try {
      blackbaud = await renewSignIn(request, "", "", latest.blackbaud.renewal);
    } catch (error) {
      const again =
        error instanceof AccountError && error.kind === "expired" && (await signInQuietly());
      if (again) return again;
      throw error;
    }
    if (saved()?.blackbaud?.renewal !== latest.blackbaud.renewal) throw new Error("Signed out.");
    const next = { ...latest, blackbaud };
    save(next);
    return next;
  };
  return ask(await (navigator.locks ? navigator.locks.request(KEY, renew) : renew()));
}
