import { expect, test } from "bun:test";
import { choicesBetween, choicesCsv, withChoices, type Moment } from "./index.ts";

const block = {
  id: "b",
  work: "secret-title-id",
  kind: "homework",
  start: "2026-12-22T23:00:00Z",
  end: "2026-12-22T23:40:00Z",
  state: "planned",
};
const empty: Moment = {
  screen: "homework",
  roundId: "r1",
  tonight: [],
  times: {},
  blocks: [],
  finished: [],
  difficultClasses: 0,
  calendars: 0,
  busyTimes: 0,
  quizzes: [],
};
const what = (a: Moment, b: Moment) => choicesBetween(a, b).map((c) => c.what);

test("notices picking, timing, placing, moving, finishing and taking off", () => {
  expect(what(empty, empty)).toEqual([]);
  const picked = { ...empty, tonight: ["w"], screen: "planning" };
  expect(what(empty, picked)).toEqual(["Picked for tonight", "Went to"]);
  const timed = choicesBetween(empty, { ...empty, times: { w: { talon: 40, student: 20 } } });
  expect(timed[0]?.detail).toBe("Talon 40 min, student 20 min");
  const placed = { ...empty, blocks: [block] };
  expect(what(empty, placed)).toEqual(["Placed homework"]);
  const moved = {
    ...block,
    start: "2026-12-23T00:00:00Z",
    end: "2026-12-23T00:20:00Z",
    state: "done",
  };
  expect(what(placed, { ...empty, blocks: [moved], finished: ["w"] })).toEqual([
    "Moved homework",
    "Resized homework",
    "Block done",
    "Marked done",
  ]);
  expect(what(placed, empty)).toEqual(["Took off homework"]);
});
test("a new evening's empty plan isn't a choice", () => {
  expect(what({ ...empty, blocks: [block] }, { ...empty, roundId: "r2" })).toEqual([]);
});
test("the shared file numbers homework and leaves its id out", () => {
  const at = new Date("2026-12-22T23:00:00Z");
  const choices = choicesBetween(empty, { ...empty, blocks: [block] });
  let log = withChoices({ rows: [], works: [] }, choices, at, () => "reading");
  log = withChoices(log, choices, at, () => "reading");
  expect(log.rows.map((r) => r.work)).toEqual(["Work 1, reading", "Work 1, reading"]);
  const csv = choicesCsv(log);
  expect(csv.split("\r\n")).toHaveLength(3);
  expect(csv).not.toContain("secret");
});
