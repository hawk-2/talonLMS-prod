import { students } from "./students.ts";

// Android Chrome and installed iPhone apps refuse `new Notification()`, so a service worker shows
// it. Its scope is a folder with no pages, which keeps it out of the way of the sign-in's worker.
const SCOPE = "/notify/";

/** Set once the server can reach this device, so a locked phone hears about each block. */
let reachable = false;
export const serverAlerts = () => reachable;

const register = async () => navigator.serviceWorker?.register("/notify-sw.js", { scope: SCOPE });

async function activeWorker() {
  const registration = await register();
  const worker = registration?.active ?? registration?.waiting ?? registration?.installing;
  if (!registration || !worker) return undefined;
  if (worker.state !== "activated")
    await new Promise<void>((done) =>
      worker.addEventListener("statechange", () => worker.state === "activated" && done()),
    );
  return registration;
}

/** Gives the server an address for this device's alerts. Does nothing unless they're allowed. */
export async function connectAlerts(): Promise<void> {
  if (!canNotify() || reachable) return;
  try {
    const registration = await activeWorker();
    if (!registration?.pushManager) return;
    const { key } = (await students("GET", "alerts")).body;
    if (typeof key !== "string") return;
    const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    );
    let address = await registration.pushManager.getSubscription();
    const old = address?.options.applicationServerKey;
    if (old && String(new Uint8Array(old)) !== String(raw)) {
      await address!.unsubscribe();
      address = null;
    }
    address ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: raw,
    });
    reachable = (await students("PUT", "alerts", address.toJSON())).status === 200;
  } catch {
    /* An open Talon still shows its own. */
  }
}
export const disconnectAlerts = () => (reachable = false);

/** Whether the student already allowed notifications on an earlier visit. */
export const canNotify = () =>
  typeof Notification !== "undefined" && Notification.permission === "granted";

const ASKED = "talon-alerts-asked";
/** Whether to offer notifications with a new Flight: only where they work, and once per device. */
export function offerAlerts(): boolean {
  try {
    return (
      typeof Notification !== "undefined" &&
      Notification.permission === "default" &&
      !localStorage.getItem(ASKED)
    );
  } catch {
    return false;
  }
}
export function alertsAnswered() {
  try {
    localStorage.setItem(ASKED, "1");
  } catch {
    /* It isn't offered at all without storage. */
  }
}

/** Call from a button press. True once the student has allowed notifications. */
export async function askToNotify(): Promise<boolean> {
  if (typeof Notification === "undefined") return false;
  try {
    if ((await Notification.requestPermission()) !== "granted") return false;
    await register();
    return true;
  } catch {
    return false;
  }
}

export async function showNotification(body: string): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const worker = await navigator.serviceWorker?.getRegistration(SCOPE);
    if (worker?.active)
      return await worker.showNotification("Talon", { body, icon: "/icons/icon-192.png" });
    const n = new Notification("Talon", { body });
    n.onclick = () => window.focus();
  } catch {
    /* The banner on the page still says it. */
  }
}
