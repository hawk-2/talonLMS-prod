// Talks to the student service. The school session proves who the student is once, and this device's
// own login is used from then on. Only the hosted site has either.
import { deviceLogin, forgetDevice, keepDevice } from "./device.ts";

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

async function send(login: string, { method, path, body, keepalive }: Ask): Promise<StudentReply> {
  const reply = await fetch(`/students/${path}`, {
    method,
    keepalive,
    redirect: "error",
    headers: {
      "x-talon-blackbaud-session": login,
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
/** Trades the school session for this device's own login. */
const newDevice = () => (asking ??= makeDevice().finally(() => (asking = undefined)));
async function makeDevice(): Promise<string | undefined> {
  // Loaded on its own, so the first screen doesn't wait for it.
  const { AccountError, schoolSession, withAccount } = await import("./hosted.ts");
  return withAccount(async (account) => {
    const { session } = account.blackbaud!;
    const reply = await send(session, { method: "POST", path: "device" });
    if (reply.status === 401) throw new AccountError("expired", "Link your school again.");
    const { token } = reply.body;
    // Someone else may have linked, or signed out, while this was on its way.
    if (typeof token !== "string" || schoolSession() !== session) return undefined;
    keepDevice(token);
    return token;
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
