// Talks to the student service with the school session. Only the hosted site has one.
import { AccountError } from "@hawk2/osprey";
import { withAccount } from "./hosted.ts";

export interface StudentReply {
  status: number;
  body: Record<string, unknown>;
}

/** Throws when nothing useful came back, so callers can carry on without it. */
export function students(
  method: string,
  path: string,
  body?: unknown,
  keepalive = false,
): Promise<StudentReply> {
  return withAccount(async (account) => {
    const reply = await fetch(`/students/${path}`, {
      method,
      keepalive,
      redirect: "error",
      headers: {
        "x-talon-blackbaud-session": account.blackbaud!.session,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (reply.status === 401) throw new AccountError("expired", "Link your school again.");
    const value = (await reply.json()) as unknown;
    if (reply.status >= 500 || !value || typeof value !== "object")
      throw new Error("The student service didn't answer.");
    return { status: reply.status, body: value as Record<string, unknown> };
  });
}
