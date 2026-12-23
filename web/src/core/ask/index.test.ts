import { describe, expect, test } from "bun:test";
import { askAction, httpAsker, readAsk, type AskBlock } from "./index.ts";

const blocks: AskBlock[] = [
  {
    id: "a",
    title: "Quadratic practice",
    course: "Mathematics",
    state: "unconfirmed",
    start: "16:05",
    minutes: 60,
  },
  {
    id: "b",
    title: "River fees reading",
    course: "History",
    state: "running",
    start: "17:05",
    minutes: 30,
  },
  {
    id: "c",
    title: "Setting essay",
    course: "English",
    state: "planned",
    start: "19:30",
    minutes: 45,
  },
];
const now = new Date("2026-12-22T22:10:00Z");
const at = (time: string) => `at ${time}`;

describe("asking for a change", () => {
  test("keeps only changes this plan could have", () => {
    expect(readAsk({ change: "move", blockId: "c", start: "20:00" }, blocks)).toEqual({
      change: "move",
      blockId: "c",
      start: "20:00",
    });
    expect(readAsk({ change: "break", minutes: 10, extra: "x" }, blocks)).toEqual({
      change: "break",
      minutes: 10,
    });
    for (const bad of [
      null,
      "move",
      { change: "none" },
      { change: "done", blockId: "b" },
      { change: "move", blockId: "zzz", start: "20:00" },
      { change: "move", blockId: "b", start: "20:00" },
      { change: "move", blockId: "c", start: "25:00" },
      { change: "more", blockId: "c", minutes: 10 },
      { change: "more", blockId: "b", minutes: 0 },
      { change: "more", blockId: "b", minutes: 5000 },
      { change: "break", minutes: 2.5 },
    ])
      expect(readAsk(bad, blocks)).toBeNull();
  });

  test("becomes the same action as the page's own buttons", () => {
    expect(askAction({ change: "move", blockId: "c", start: "20:00" }, blocks, now, at)).toEqual({
      type: "adjust",
      blockId: "c",
      start: "at 20:00",
      minutes: 45,
    });
    expect(askAction({ change: "more", blockId: "b", minutes: 10 }, blocks, now, at)).toEqual({
      type: "more",
      blockId: "b",
      minutes: 10,
    });
    expect(askAction({ change: "more", blockId: "a", minutes: 10 }, blocks, now, at)).toEqual({
      type: "go-back",
      blockId: "a",
      minutes: 10,
    });
    expect(askAction({ change: "break", minutes: 5 }, blocks, now, at)).toMatchObject({
      type: "break",
      minutes: 5,
      start: now.toISOString(),
    });
  });

  test("a failed request reads as no answer", async () => {
    const ask = (reply: () => Promise<Response>) =>
      httpAsker(reply as unknown as typeof fetch, "/ask")({ text: "more", now: "17:10", blocks });
    expect(await ask(async () => new Response("no", { status: 429 }))).toBeUndefined();
    expect(await ask(async () => Promise.reject(new Error("offline")))).toBeUndefined();
    expect(await ask(async () => Response.json({ ask: null }))).toBeNull();
    expect(
      await ask(async () => Response.json({ ask: { change: "more", blockId: "b", minutes: 15 } })),
    ).toEqual({ change: "more", blockId: "b", minutes: 15 });
  });
});
