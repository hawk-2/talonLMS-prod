import { expect, test } from "bun:test";
import { emptyState, type State } from "../records/index.ts";
import { estimateAccuracy } from "./index.ts";

const zone = "America/New_York";
const at = (day: number, time = "19:00") => `2026-12-${day}T${time}:00-05:00`;

/** Finished work as [day, estimated minutes, worked minutes]. */
function history(...rows: [day: number, estimated?: number, worked?: number][]): State {
  const assignment = (i: number) => ({
    id: `w${i}`,
    title: `Work ${i}`,
    course: "Calculus",
    type: "Homework",
    dueAt: at(23),
    instructions: "",
    schoolStatus: "To do",
    source: "own" as const,
  });
  return {
    ...emptyState(),
    estimates: rows.map(([, finalMinutes], i) => ({ assignmentId: `w${i}`, finalMinutes })),
    finishedWork: rows.map(([day, , reportedMinutes], i) => ({
      assignmentId: `w${i}`,
      reportedMinutes,
      doneAt: at(day),
      assignment: assignment(i),
    })),
  };
}

test("running over and finishing early both count as being off", () => {
  const found = estimateAccuracy(history([15, 30, 40], [14, 30, 20], [15, 30, 30]), zone)!;
  expect(found.evenings.map((e) => [e.day, e.work.length])).toEqual([
    ["2026-12-14", 1],
    ["2026-12-15", 2],
  ]);
  expect(found.off).toBeCloseTo(20 / 3, 10);
  expect(found.change).toBeUndefined();
});

test("the last three evenings are set against the ones before", () => {
  const found = estimateAccuracy(
    history([10, 30, 50], [10, 30, 10], [11, 30, 50], [12, 30, 35], [13, 30, 25], [14, 30, 35]),
    zone,
  )!;
  expect(found.change).toEqual({ evenings: 3, recent: 5, before: 20 });
});

test("only the newest seven evenings count", () => {
  const found = estimateAccuracy(
    history(...[10, 11, 12, 13, 14, 15, 16, 17].map((d): [number, number, number] => [d, 30, 30])),
    zone,
  )!;
  expect(found.evenings.map((e) => e.day)[0]).toBe("2026-12-11");
  expect(found.evenings).toHaveLength(7);
});

test("one evening, or too little work, says nothing", () => {
  expect(estimateAccuracy(emptyState(), zone)).toBeNull();
  expect(estimateAccuracy(history([14, 30, 30], [14, 30, 30], [14, 30, 30]), zone)).toBeNull();
  expect(estimateAccuracy(history([14, 30, 30], [15, 30, 30]), zone)).toBeNull();
});

test("work without both times is left out", () => {
  const state = history([13, 30, 30], [14, 30, 30], [15, 30, 30], [15, undefined, 30], [15, 30]);
  expect(estimateAccuracy(state, zone)!.evenings.flatMap((e) => e.work)).toHaveLength(3);
});

test("work past midnight belongs to the evening before", () => {
  const state = history([14, 30, 30], [14, 30, 30], [15, 30, 30], [16, 30, 30]);
  state.finishedWork[3]!.doneAt = at(16, "01:30");
  expect(estimateAccuracy(state, zone)!.evenings.map((e) => e.day)).toEqual([
    "2026-12-14",
    "2026-12-15",
  ]);
});

test("work planned on two evenings is left out, since only the last one's minutes are kept", () => {
  const state = history([14, 30, 30], [14, 30, 30], [15, 30, 30], [15, 60, 20]);
  state.flights = [14, 15].map((d) => ({
    roundId: `night-${d}`,
    stopTime: at(d, "22:00"),
    confirmedAt: at(d, "16:00"),
    blocks: [
      {
        id: `b-${d}`,
        kind: "homework",
        assignmentId: "w3",
        start: at(d, "17:00"),
        end: at(d, "17:30"),
        locked: false,
        state: "done",
      },
    ],
    breaks: [],
  }));
  expect(estimateAccuracy(state, zone)!.evenings.flatMap((e) => e.work)).toHaveLength(3);
});
