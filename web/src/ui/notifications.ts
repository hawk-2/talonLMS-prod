// Android Chrome and installed iPhone apps refuse `new Notification()`, so a service worker shows
// it. Its scope is a folder with no pages, which keeps it out of the way of the sign-in's worker.
const SCOPE = "/notify/";

/** Whether the student already allowed notifications on an earlier visit. */
export const canNotify = () =>
  typeof Notification !== "undefined" && Notification.permission === "granted";

/** Call from a button press. True once the student has allowed notifications. */
export async function askToNotify(): Promise<boolean> {
  if (typeof Notification === "undefined") return false;
  try {
    if ((await Notification.requestPermission()) !== "granted") return false;
    await navigator.serviceWorker?.register("/notify-sw.js", { scope: SCOPE });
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
