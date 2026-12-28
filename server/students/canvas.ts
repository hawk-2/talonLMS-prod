// Checks who linked Canvas. Canvas has no signed note like Google's, so the student's access token is
// used for one question: whose is it? It's never saved, remembered or logged here.
import { createHmac } from "node:crypto";
import { limiter } from "@hawk2/rook";
import { canvasHost } from "../../web/src/ui/school/canvas-client.ts";

/** The student a token belongs to, or null when Canvas doesn't take it. Throws if Canvas can't be reached. */
export type IdentifyCanvas = (address: string, token: string) => Promise<string | null>;

/** Printable, with no spaces, so it can't add to the request's headers. */
const TOKEN = /^[\x21-\x7e]{10,300}$/;

export function canvasIdentity(
  secret: string,
  ask: typeof fetch = fetch,
  now = Date.now,
): IdentifyCanvas {
  // Keeps this service from being used to try out tokens in bulk.
  const mayAsk = limiter({ max: 300, windowMs: 60_000, now });
  return async (address, token) => {
    const host = canvasHost(address);
    if (!host || !TOKEN.test(token)) return null;
    if (!mayAsk()) throw new Error("Too many questions for Canvas.");
    const reply = await ask(`https://${host}/api/v1/users/self`, {
      // Some ids are too long for a JavaScript number, so they're asked for as text.
      headers: { accept: "application/json+canvas-string-ids", authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (reply.status === 401) return null;
    if (!reply.ok) throw new Error("Canvas didn't answer.");
    const { id } = ((await reply.json()) ?? {}) as { id?: unknown };
    const known = typeof id === "number" && Number.isSafeInteger(id) ? String(id) : id;
    if (typeof known !== "string" || !/^\d+(~\d+)?$/.test(known))
      throw new Error("No student in the reply.");
    // Each school counts its own students, so the number only means something with its address.
    return createHmac("sha256", secret).update(`canvas\n${host}\n${known}`).digest("hex");
  };
}
