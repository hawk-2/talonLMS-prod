// Sends each student's block alerts to the phones and browsers that asked for them, even when
// Talon is closed or the phone is locked.
import { sendNotification } from "web-push";
import type { DueAlert, PushAddress, Store } from "./store.ts";

/** Only the browsers' own push services, so nobody can point this server at another address. */
const SERVICES =
  /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const KEY = /^[A-Za-z0-9_-]{16,200}={0,2}$/;

/** The address a browser gave for its alerts, or nothing when it isn't one. */
export function pushAddress(v: unknown): PushAddress | undefined {
  const a = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const { p256dh, auth } = a?.keys ?? {};
  if (typeof a?.endpoint !== "string" || a.endpoint.length > 1000) return undefined;
  if (typeof p256dh !== "string" || typeof auth !== "string") return undefined;
  if (!KEY.test(p256dh) || !KEY.test(auth)) return undefined;
  try {
    const url = new URL(a.endpoint);
    if (url.protocol !== "https:" || url.port || !SERVICES.test(url.hostname)) return undefined;
  } catch {
    return undefined;
  }
  return { endpoint: a.endpoint, p256dh, auth };
}

/** Resolves false when the browser no longer wants alerts. Throws when it couldn't be reached. */
export type SendAlert = (to: PushAddress, text: string) => Promise<boolean>;

export function webPushSender(subject: string, publicKey: string, privateKey: string): SendAlert {
  return async ({ endpoint, p256dh, auth }, text) => {
    try {
      await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify({ text }), {
        vapidDetails: { subject, publicKey, privateKey },
        // An alert about a block is no use long after the block changed.
        TTL: 300,
        urgency: "high",
        timeout: 10_000,
      });
      return true;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return false;
      throw error;
    }
  };
}

/** Sends everything due now. Each alert is taken before it's sent, so none goes out twice. */
export async function sendDue(store: Store, send: SendAlert): Promise<void> {
  await Promise.all(
    store.takeDueAlerts().map(async ({ to, text }: DueAlert) => {
      for (let tries = 0; tries < 2; tries++) {
        try {
          if (!(await send(to, text))) store.removePush(to.endpoint);
          return;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode ?? "no answer";
          if (tries) console.error(`An alert wasn't delivered (${status}).`);
        }
      }
    }),
  );
}
