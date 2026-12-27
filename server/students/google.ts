// Checks who linked Google Classroom. Google signs a note that names the account and the site it was
// made for. The note opens nothing, so this service never gets access to a student's classes.
import { createHmac, createPublicKey, verify, type JsonWebKey, type KeyObject } from "node:crypto";
import type { Identify } from "./service.ts";

const KEYS = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
/** Clocks can differ a little. */
const SLACK_S = 60;
const HOUR = 3_600_000;
/** A note signed with an unknown key asks Google for its keys again, but not more often than this. */
const ASK_AGAIN_MS = 60_000;

const read = (part: string) =>
  JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;

/** `client` is the site's own Google client ID. A note made for any other site is refused. */
export function googleIdentity(
  client: string,
  secret: string,
  ask: typeof fetch = fetch,
  now = Date.now,
): Identify {
  let keys = new Map<string, KeyObject>();
  let asked = -Infinity;
  let asking: Promise<void> | undefined;
  const askKeys = async () => {
    const reply = await ask(KEYS, { redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (!reply.ok) throw new Error("Google's keys didn't load.");
    const list = ((await reply.json()) as { keys?: (JsonWebKey & { kid?: string })[] }).keys ?? [];
    const next = new Map<string, KeyObject>();
    for (const key of list)
      if (key.kid && key.kty === "RSA")
        next.set(key.kid, createPublicKey({ key, format: "jwk" }));
    if (!next.size) throw new Error("Google's keys didn't load.");
    keys = next;
    asked = now();
  };
  const keyFor = async (kid: string) => {
    const age = now() - asked;
    if (age > HOUR || (!keys.has(kid) && age > ASK_AGAIN_MS))
      await (asking ??= askKeys().finally(() => (asking = undefined)));
    return keys.get(kid);
  };

  return async (note) => {
    const parts = note.split(".");
    if (parts.length !== 3) return null;
    const [head, body, signature] = parts as [string, string, string];
    let header, claims;
    try {
      header = read(head);
      claims = read(body);
    } catch {
      return null;
    }
    if (header?.alg !== "RS256" || typeof header.kid !== "string") return null;
    const key = await keyFor(header.kid);
    if (
      !key ||
      !verify("RSA-SHA256", Buffer.from(`${head}.${body}`), key, Buffer.from(signature, "base64url"))
    )
      return null;
    const { iss, aud, exp, sub } = claims ?? {};
    if (!ISSUERS.includes(iss as string) || aud !== client) return null;
    if (typeof exp !== "number" || exp + SLACK_S < now() / 1000) return null;
    if (typeof sub !== "string" || !sub) return null;
    // Named, so it can't be the same as another school system's number.
    return createHmac("sha256", secret).update(`google\n${sub}`).digest("hex");
  };
}
