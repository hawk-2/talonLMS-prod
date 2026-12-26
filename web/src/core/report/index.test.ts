import { expect, test } from "bun:test";
import { sampleState } from "../../sample/index.ts";
import { createFlightState } from "../flight/index.ts";
import { makeReport } from "./index.ts";
import { SAMPLE_GROUP } from "../../sample/group.ts";
import { sampleEvening } from "../../sample/evening.ts";
import { reportWrongEverywhere } from "../learning/index.ts";

test("sample report derives every number from identified records", async () => {
  const state = sampleState("next-day");
  state.estimates.forEach((e) => {
    e.complexity = 5;
    e.volume = 5;
  });
  const flight = createFlightState(state.flights[0]!, [], state.assignments, state.estimates, {
    now: () => new Date("2026-12-21T20:00:00Z"),
  });
  flight.intervals = flight.flight.blocks.map((b) => ({
    blockId: b.id,
    start: b.start,
    end: b.end,
  }));
  const report = await makeReport({ state, flight, breakAssignments: {} });
  expect(report.rating!.value).toBeGreaterThan(0);
  expect(report.rating!.sources).toContain("quizAttempts[0]");
  expect(report.assignments).toHaveLength(2);
  for (const item of report.assignments) {
    expect(item.plannedMinutes.value).toBe(45);
    expect(item.actualMinutes.value).toBe(45);
    expect(item.plannedMinutes.sources.length).toBeGreaterThan(0);
    expect(item.actualMinutes.sources.length).toBeGreaterThan(0);
  }
  expect(report.needsWork[0]?.source).toBe("topics[0].history[0]");
  expect(SAMPLE_GROUP.label).toContain("Sample");
  expect(Object.keys(SAMPLE_GROUP.members[0]!).sort()).toEqual(["name", "rating"]);
});
test("work Talon could not rate, and a break between blocks, still leave a rating", async () => {
  const state = sampleState("next-day");
  const flight = createFlightState(state.flights[0]!, [], state.assignments, state.estimates, {
    now: () => new Date("2026-12-21T20:00:00Z"),
  });
  flight.flight.blocks.forEach((b) => (b.state = "done"));
  flight.intervals = flight.flight.blocks.map((b) => ({
    blockId: b.id,
    start: b.start,
    end: b.end,
  }));
  state.estimates.forEach((e, i) => {
    e.complexity = i ? 5 : null;
    e.volume = i ? 5 : null;
  });
  expect((await makeReport({ state, flight, breakAssignments: {} })).rating!.value).toBeGreaterThan(
    0,
  );
  state.estimates.forEach((e) => {
    e.complexity = 5;
    e.volume = 5;
  });
  flight.breaks.push({
    id: "b",
    start: "2026-12-20T20:00:00Z",
    end: "2026-12-20T20:10:00Z",
    kind: "unplanned",
  });
  expect((await makeReport({ state, flight, breakAssignments: {} })).rating!.value).toBeGreaterThan(
    0,
  );
});
test("writer fails safely and is not called with fewer than three comparable assignments", async () => {
  const state = sampleState("next-day");
  state.finishedWork = [];
  const flight = createFlightState(state.flights[0]!, [], state.assignments, state.estimates, {
    now: () => new Date("2026-12-21T20:00:00Z"),
  });
  let called = false;
  const report = await makeReport({
    state,
    flight,
    breakAssignments: {},
    write: async () => {
      called = true;
      throw Error();
    },
  });
  expect(called).toBe(false);
  expect(report.tryTonight).toContain("small first step");
});
test("the quiz course comes from each question's source, and disputes leave the counts", async () => {
  const sample = await sampleEvening();
  const { state } = sample;
  // Chemistry is 2 of 3 right (M_quiz 1.025). Disputing the missed question leaves two counted
  // questions, so Chemistry drops to 1.0. History keeps 3 of 3 (1.15). Worked by hand: 892.08.
  const missed = state.quizAttempts[0]!.questions[0]!;
  expect(state.quizAttempts[0]!.answers[0]).not.toBe(missed.rightChoice);
  state.quizAttempts[0] = reportWrongEverywhere({
    attempt: state.quizAttempts[0]!,
    questionId: missed.id,
    topics: state.topics,
    flights: state.flights,
    sources: state.sources,
    assignments: state.assignments,
  }).attempt;
  expect((await makeReport(sample)).rating!.value).toBeCloseTo(892.08, 1);
});
test("quiz questions whose source is the assignment itself still resolve to its course", async () => {
  const sample = await sampleEvening();
  const { state } = sample;
  state.sources = [];
  for (const q of state.quizAttempts[0]!.questions)
    q.sourceId = `assignment:${q.sourceId === "source-chem" ? "chem-reading" : "history-reading"}`;
  expect((await makeReport(sample)).rating!.value).toBeCloseTo(898.1, 1);
});
test("an earlier Flight's streak carries on unless a planned deadline was missed since", async () => {
  const sample = await sampleEvening();
  const { state } = sample;
  const confirmedAt = "2026-12-19T20:00:00.000Z";
  const id = "yesterday";
  const block = {
    id: "b",
    kind: "homework" as const,
    assignmentId: id,
    start: "2026-12-19T20:00:00.000Z",
    end: "2026-12-19T20:30:00.000Z",
    locked: false,
    state: "done" as const,
  };
  state.assignments.push({ ...state.assignments[0]!, id, dueAt: "2026-12-20T13:00:00.000Z" });
  state.flights.unshift({
    roundId: "f",
    stopTime: "2026-12-19T23:00:00.000Z",
    blocks: [block],
    breaks: [],
    confirmedAt,
    streak: 2,
  });
  // From nothing, the sample evening's first assignment is 1 and its second is 0. Only its first assignment builds on 2.
  const from2 = (await makeReport(sample)).rating!.value;
  // Two more steps of 0.036 on the first: 30.05 * 0.072 * 1.0015 * 1.025 / 139.25.
  expect(from2 - 898.1).toBeCloseTo(15.95, 1);
  state.flights[0]!.blocks[0] = { ...block, state: "unconfirmed" as const };
  expect((await makeReport(sample)).rating!.value).toBeCloseTo(898.1, 1);
});
test("planned work left unfinished counts as zero once it's due, and not before", async () => {
  const sample = await sampleEvening();
  const { state, flight } = sample;
  const id = state.assignments[4]!.id;
  flight.flight.blocks.find((b) => b.assignmentId === id)!.state = "unconfirmed";
  const rated = async (dueAt: string) => {
    state.assignments[4]!.dueAt = dueAt;
    return (await makeReport(sample)).rating!.value;
  };
  // Without Spanish, literature's streak is 1 and the scores add up to 104.35. That's over 139.25
  // minutes when Spanish counts, and 120.2 when it doesn't.
  expect(await rated("2026-12-21T13:00:00.000Z")).toBeCloseTo(749.4, 0);
  expect(await rated("2026-12-23T13:00:00.000Z")).toBeCloseTo(868.2, 0);
});
test("the rating isn't ranked until three assignments of ten minutes are finished", async () => {
  const sample = await sampleEvening();
  const { state, flight } = sample;
  state.finishedWork = [];
  flight.flight.blocks.slice(2).forEach((b) => (b.state = "unconfirmed"));
  const report = await makeReport(sample);
  expect(report.rating).not.toBeNull();
  expect(report.ranked).toBe(false);
  flight.flight.blocks[2]!.state = "done";
  expect((await makeReport(sample)).ranked).toBe(true);
});
