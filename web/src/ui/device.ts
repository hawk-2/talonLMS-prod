// This device's own Talon login. It outlasts the school's, which ends after a while unused, and it
// only opens the student's plan, log and Flock entry.
import type { AccountId } from "./live.ts";

const KEY = "talon-device";
const NOTE = "talon-device-note";

/** An account that was just linked and hasn't been matched to a student yet. */
export interface Claim {
  by: AccountId;
  /** The login this device had before, and the accounts that vouched for it. */
  before?: string;
  others: AccountId[];
}
interface Note {
  /** The accounts that vouched for the login. */
  by: AccountId[];
  claim?: Claim;
}

/** Holds what storage refuses, until the page closes. */
const kept = new Map<string, string>();
function get(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return kept.get(key);
  }
}
function put(key: string, value: string | undefined) {
  if (value === undefined) kept.delete(key);
  else kept.set(key, value);
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* Lasts until the page closes. */
  }
}
function note(): Note {
  try {
    const value = JSON.parse(get(NOTE) ?? "null") as Note | null;
    if (Array.isArray(value?.by)) return value;
  } catch {
    /* Read as one that was never written. */
  }
  // Older logins have no note. Only Blackbaud could vouch for them.
  return { by: deviceLogin() ? ["blackbaud"] : [] };
}
const write = (value: Note) => put(NOTE, JSON.stringify(value));

export const deviceLogin = () => get(KEY);
export const vouchedBy = () => note().by;
export const claim = () => note().claim;

export function keepDevice(token: string, by: AccountId[]) {
  put(KEY, token);
  write({ by: [...new Set(by)] });
}
/** The server no longer takes the login. */
export function forgetDevice() {
  put(KEY, undefined);
  write({ by: [], claim: note().claim });
}

/** Whoever linked now may not be who used this device before, so its login waits until that's known. */
export function claimDevice(by: AccountId) {
  const last = note();
  const before = deviceLogin() ?? last.claim?.before;
  const others = last.claim?.others ?? last.by;
  put(KEY, undefined);
  write({ by: [], claim: { by, before, others: before ? others.filter((o) => o !== by) : [] } });
}

/**
 * The student signed out of an account. Gives back the login to end when nothing that vouched for
 * it is left.
 */
export function leaveDevice(account: AccountId): string | undefined {
  const { by, claim } = note();
  const rest = (claim?.others ?? by).filter((o) => o !== account);
  const login = claim ? claim.before : deviceLogin();
  if (claim && claim.by !== account) {
    write({ by: [], claim: { by: claim.by, others: rest, ...(rest.length && { before: login }) } });
    return rest.length ? undefined : login;
  }
  if (!claim && !by.includes(account)) return undefined;
  put(KEY, rest.length ? login : undefined);
  write({ by: login ? rest : [] });
  return rest.length ? undefined : login;
}
