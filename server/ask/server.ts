import { limiter, type Route } from "@hawk2/rook";
import {
  ASK_LIMIT,
  isTime,
  type AskBlock,
  type Asker,
  type AskInput,
} from "../../web/src/core/ask/index.ts";

export const ASK_PATH = "/ask";
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

export function readAskRequest(body: string | undefined): AskInput | null {
  try {
    const v = JSON.parse(body ?? "") as Record<string, unknown> | null;
    if (!v || !text(v.text, ASK_LIMIT) || !v.text.trim() || !isTime(v.now)) return null;
    if (!Array.isArray(v.blocks) || !v.blocks.length || v.blocks.length > 40) return null;
    const blocks = v.blocks.map((item: unknown): AskBlock => {
      const b = item as Record<string, unknown>;
      if (
        !text(b.id, 200) ||
        !text(b.title, 300) ||
        !text(b.course, 100) ||
        !["planned", "running", "unconfirmed"].includes(b.state as string) ||
        !isTime(b.start) ||
        typeof b.minutes !== "number"
      )
        throw new Error();
      return {
        id: b.id,
        title: b.title,
        course: b.course,
        state: b.state as AskBlock["state"],
        start: b.start,
        minutes: b.minutes,
      };
    });
    return { text: v.text, now: v.now, blocks };
  } catch {
    return null;
  }
}

export function askRoute(asker: Asker, perMinute = 60): Route {
  const allow = limiter({ max: perMinute, windowMs: 60_000 });
  return {
    method: "POST",
    path: ASK_PATH,
    bodyLimit: 32_000,
    limiter: () => allow(),
    handler: async ({ body }) => {
      const input = readAskRequest(body);
      if (!input) return { status: 400, body: { ask: null } };
      return { status: 200, body: { ask: await asker(input).catch(() => null) } };
    },
  };
}
