// A change to tonight's plan, asked for in the student's own words. The model only picks one of the
// changes the Flight page already offers. Talon checks it, and the planner makes it.
import type { Action } from "../flight/index.ts";

/** The longest request that's sent. */
export const ASK_LIMIT = 200;

export interface AskBlock {
  id: string;
  title: string;
  course: string;
  state: "planned" | "running" | "unconfirmed";
  /** On the student's clock, as "20:15". */
  start: string;
  minutes: number;
}
export interface AskInput {
  text: string;
  now: string;
  blocks: AskBlock[];
}
export type Ask =
  | { change: "more"; blockId: string; minutes: number }
  | { change: "break"; minutes: number }
  | { change: "move"; blockId: string; start: string; minutes?: number };
export type Asker = (input: AskInput) => Promise<Ask | null>;

export const isTime = (v: unknown): v is string =>
  typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isLength = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 600;

/** The model's reply, or nothing unless it's a change this plan could really have. */
export function readAsk(value: unknown, blocks: readonly AskBlock[]): Ask | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const block = blocks.find((b) => b.id === v.blockId);
  if (v.change === "break")
    return isLength(v.minutes) ? { change: "break", minutes: v.minutes } : null;
  if (!block) return null;
  if (v.change === "more")
    return block.state !== "planned" && isLength(v.minutes)
      ? { change: "more", blockId: block.id, minutes: v.minutes }
      : null;
  if (v.change !== "move" || block.state !== "planned" || !isTime(v.start)) return null;
  return {
    change: "move",
    blockId: block.id,
    start: v.start,
    ...(isLength(v.minutes) ? { minutes: v.minutes } : {}),
  };
}

/** The same change as if the student had used the page's own buttons. */
export function askAction(
  ask: Ask,
  blocks: readonly AskBlock[],
  now: Date,
  at: (time: string) => string,
): Action {
  if (ask.change === "break")
    return {
      type: "break",
      id: `break-${now.getTime()}`,
      start: now.toISOString(),
      minutes: ask.minutes,
      kind: "unplanned",
    };
  const block = blocks.find((b) => b.id === ask.blockId)!;
  if (ask.change === "move")
    return {
      type: "adjust",
      blockId: ask.blockId,
      start: at(ask.start),
      minutes: ask.minutes ?? block.minutes,
    };
  const back = block.state === "unconfirmed" && blocks.some((b) => b.state === "running");
  return { type: back ? "go-back" : "more", blockId: ask.blockId, minutes: ask.minutes };
}

/** An asker reached over HTTP: null when it can't make that change, and undefined when it didn't answer. */
export function httpAsker(
  send: typeof fetch,
  url: string,
): (input: AskInput) => Promise<Ask | null | undefined> {
  return async (input) => {
    try {
      const response = await send(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return undefined;
      return readAsk(((await response.json()) as { ask?: unknown } | null)?.ask, input.blocks);
    } catch {
      return undefined;
    }
  };
}
