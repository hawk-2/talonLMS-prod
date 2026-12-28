// Talks to the student service. A school account proves who the student is once, and this device's
// own login is used from then on. Only the hosted site has either.
import { claim, deviceLogin, forgetDevice, keepDevice, type Claim } from "./device.ts";
import type { AccountId } from "./live.ts";

export interface StudentReply {
  status: number;
  body: Record<string, unknown>;
}
interface Ask {
  method: string;
  path: string;
  body?: unknown;
  keepalive?: boolean;
}

/** The account just linked and the ones here before may be two people's. Only the student can say. */
export class WhoseError extends Error {
  constructor(readonly claim: Claim) {
    super("Waiting for the student.");
  }
}

async function send(login: string, { method, path, body, keepalive }: Ask): Promise<StudentReply> {
  const reply = await fetch(`/students/${path}`, {
    method,
    keepalive,
    redirect: "error",
    headers: {
      ...(login ? { "x-talon-blackbaud-session": login } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const value = (await reply.json().catch(() => null)) as unknown;
  if (reply.status === 401) return { status: 401, body: {} };
  if (reply.status >= 500 || !value || typeof value !== "object")
    throw new Error("The student service didn't answer.");
  return { status: reply.status, body: value as Record<string, unknown> };
}

let asking: Promise<string | undefined> | undefined;
/** Trades a school account for this device's own login. `join` is the student's answer to WhoseError. */
export async function newDevice(join?: boolean): Promise<string | undefined> {
  // One already on its way was sent without the answer.
  if (join !== undefined) await asking?.catch(() => {});
  return (asking ??= makeDevice(join).finally(() => (asking = undefined)));
}
async function makeDevice(join?: boolean): Promise<string | undefined> {
  // Loaded on its own, so the first screen doesn't wait for it.
  const { AccountError, canvasProof, googleNote, schoolSession, withAccount } =
    await import("./hosted.ts");
  const mine = claim();
  const others = mine?.others ?? [];
  const about = { before: mine?.before, others: others.length > 0, join };
  /** Someone else may have linked, or signed out, while this was on its way. */
  const keep = (reply: StudentReply, by: AccountId, still: boolean) => {
    if (!still || JSON.stringify(claim()) !== JSON.stringify(mine)) return undefined;
    if (reply.body.ask === true && mine) throw new WhoseError(mine);
    const { token, how } = reply.body;
    if (typeof token !== "string") return undefined;
    keepDevice(token, how === "same" || how === "joined" ? [...others, by] : [by]);
    return token;
  };
  const google = googleNote();
  const canvas = canvasProof();
  // The account just linked answers for itself. Otherwise any that's linked will do.
  const turn = (by: AccountId) => mine?.by === by || !schoolSession();
  if (google && mine?.by !== "canvas" && turn("google")) {
    const reply = await send("", { method: "POST", path: "device", body: { google, ...about } });
    return keep(reply, "google", googleNote() === google);
  }
  if (canvas && turn("canvas")) {
    const reply = await send("", { method: "POST", path: "device", body: { canvas, ...about } });
    return keep(reply, "canvas", canvasProof()?.token === canvas.token);
  }
  return withAccount(async (account) => {
    const { session } = account.blackbaud!;
    const reply = await send(session, { method: "POST", path: "device", body: about });
    if (reply.status === 401) throw new AccountError("expired", "Link your school again.");
    return keep(reply, "blackbaud", schoolSession() === session);
  });
}

/** Throws when nothing useful came back, so callers can carry on without it. */
export async function students(
  method: string,
  path: string,
  body?: unknown,
  keepalive = false,
): Promise<StudentReply> {
  const ask = { method, path, body, keepalive };
  const mine = deviceLogin();
  if (mine) {
    const reply = await send(mine, ask);
    if (reply.status !== 401) return reply;
    if (deviceLogin() === mine) forgetDevice();
  }
  const login = await newDevice();
  if (!login) throw new Error("The student service didn't answer.");
  const reply = await send(login, ask);
  if (reply.status === 401) throw new Error("The student service didn't answer.");
  return reply;
}
