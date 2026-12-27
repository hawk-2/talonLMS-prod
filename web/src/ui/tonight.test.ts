import { expect, test } from "bun:test";
import type { Block, Flight } from "../core/records/index.ts";
import { nightOf } from "../../../server/students/store.ts";
import { night, tonightEntry } from "./tonight.ts";

const block = (id: string, state: Block["state"]) => ({ id, state }) as Block;
const flight = (confirmedAt: string, states: Block["state"][], rating?: number): Flight => ({
  roundId: confirmedAt,
  stopTime: confirmedAt,
  confirmedAt,
  blocks: states.map((s, i) => block(String(i), s)),
  breaks: [],
  ...(rating === undefined ? {} : { rating }),
});
const at = (time: string) => Date.parse(`${time}-05:00`);
const evening = at("2026-12-22T21:36:00");
const landed = flight("2026-12-22T19:00:00-05:00", ["done", "done"], 1234.6);

test("a finished Flight stays landed once nothing on screen holds it", () => {
  expect(tonightEntry([landed], undefined, evening)).toEqual({
    state: "landed",
    done: 2,
    planned: 2,
    rating: 1235,
  });
});

test("a finished Flight without a rating sends none", () => {
  const unrated = flight("2026-12-22T19:00:00-05:00", ["done"]);
  expect(tonightEntry([unrated], undefined, evening)).toEqual({
    state: "landed",
    done: 1,
    planned: 1,
  });
});

test("a Flight saved before every rating was shared still shows its rating", () => {
  const older = { ...landed, ranked: false };
  expect(tonightEntry([older], undefined, evening).rating).toBe(1235);
});

test("it lasts until 8 AM in New York, and not the next evening", () => {
  expect(tonightEntry([landed], undefined, at("2026-12-23T07:59:00")).state).toBe("landed");
  expect(tonightEntry([landed], undefined, at("2026-12-23T08:00:00"))).toEqual({
    done: 0,
    planned: 0,
  });
  expect(tonightEntry([landed], landed, at("2026-12-23T18:00:00")).state).toBeUndefined();
});

test("a new Flight flies until its last block is done", () => {
  const next = (states: Block["state"][]) => flight("2026-12-22T21:00:00-05:00", states);
  const sent = (states: Block["state"][]) =>
    tonightEntry([landed, next(states)], next(states), evening);
  expect(sent(["done", "planned"])).toEqual({ state: "flying", done: 1, planned: 2 });
  expect(sent(["done", "unconfirmed"]).state).toBe("flying");
  expect(sent(["moved", "done"])).toEqual({ state: "landed", done: 1, planned: 1 });
});

test("tonight is the same night the server means", () => {
  const start = Date.parse("2026-10-31T00:00:00Z");
  for (let t = start; t < start + 4 * 86_400_000; t += 17 * 60_000)
    expect(night(t)).toBe(nightOf(t));
});
