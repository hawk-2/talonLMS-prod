// Putting Talon on the Home Screen. Chrome offers a real install prompt. An iPhone or iPad only
// lets the student do it, so there Talon shows the steps.
const LATER = "talon-install-later";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
let offer: InstallEvent | undefined;

export const installed = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

/** An iPad calls itself a Mac, but only the iPad has a touch screen. */
export const onApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const onAndroid = () => /Android/.test(navigator.userAgent);

const postponed = () => {
  try {
    return localStorage.getItem(LATER) === "1";
  } catch {
    return false;
  }
};
export function postponeInstall() {
  try {
    localStorage.setItem(LATER, "1");
  } catch {
    /* It's offered again on the next visit. */
  }
}

/** How this browser can install Talon, if it can. `asked` ignores an earlier "Not now". */
export function canInstall(asked = false): "" | "steps" | "menu" | "button" {
  if (installed() || (!asked && postponed())) return "";
  // Android browsers that make no offer still have it in their menu. That's shown when asked for.
  return offer ? "button" : onApple() ? "steps" : asked && onAndroid() ? "menu" : "";
}

/** Calls back now, and again once Chrome says Talon can be installed. */
export function watchInstall(changed: () => void): () => void {
  const keep = (e: Event) => {
    e.preventDefault();
    offer = e as InstallEvent;
    changed();
  };
  window.addEventListener("beforeinstallprompt", keep);
  queueMicrotask(changed);
  return () => window.removeEventListener("beforeinstallprompt", keep);
}

export async function installNow() {
  const event = offer;
  offer = undefined; // It works once.
  postponeInstall();
  await event?.prompt().catch(() => {});
}
