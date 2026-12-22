// This device's own Talon login. It outlasts the school's, which ends after a while unused, and it
// only opens the student's plan, log and Flock entry.
const KEY = "talon-device";

let kept: string | undefined;
export function deviceLogin(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return kept;
  }
}
export function keepDevice(token: string) {
  kept = token;
  try {
    localStorage.setItem(KEY, token);
  } catch {
    /* Lasts until the page closes. */
  }
}
export function forgetDevice() {
  kept = undefined;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Nothing was stored. */
  }
}
