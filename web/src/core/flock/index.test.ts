import { describe, expect, test } from "bun:test";
import type { Assignment, Block, Estimate, Flight } from "../records/index.ts";
import {
  chooseFlock,
  distance,
  FLOCK_SIZE,
  inCommon,
  isWorkProfile,
  workProfile,
  type OpenFlock,
  type WorkProfile,
} from "./index.ts";

const math: WorkProfile = { mix: { "problem set": 1 }, difficulty: 5 };
const essay: WorkProfile = { mix: { writing: 1 }, difficulty: 5 };
const hardMath: WorkProfile = { mix: { "problem set": 1 }, difficulty: 9 };
const mostlyMath: WorkProfile = { mix: { "problem set": 0.8, reading: 0.2 }, difficulty: 5.5 };

/** Places students one after another, all still flying, and returns each one's flock. */
function arrive(list: WorkProfile[]): number[] {
  const flocks: (OpenFlock & { birds: { work: WorkProfile; flying: boolean }[] })[] = [];
  return list.map((work) => {
    let id = chooseFlock(work, flocks);
    if (id === null) flocks.push({ id: (id = flocks.length + 1), birds: [] });
    flocks.find((f) => f.id === id)!.birds.push({ work, flying: true });
    return id;
  });
}

describe("matching", () => {
  test("similar work flies together", () => {
    expect(arrive([math, mostlyMath, math, mostlyMath, math])).toEqual([1, 1, 1, 1, 1]);
  });
  test("different kinds of work fly apart", () => {
    expect(arrive([math, math, math, essay, essay, math, essay])).toEqual([1, 1, 1, 2, 2, 1, 2]);
  });
  test("the same kind at a very different difficulty flies apart", () => {
    expect(arrive([math, math, math, hardMath, hardMath, math])).toEqual([1, 1, 1, 2, 2, 1]);
  });
  test("two groups sort themselves out when they arrive mixed together", () => {
    const flocks = arrive([math, essay, math, essay, math, essay, math, essay]);
    expect(flocks).toEqual([1, 1, 1, 2, 1, 2, 1, 2]);
  });
  test("a flock stops at its limit", () => {
    const flocks = arrive(Array.from({ length: FLOCK_SIZE * 2 + 1 }, () => math));
    for (const id of [1, 2]) expect(flocks.filter((f) => f === id)).toHaveLength(FLOCK_SIZE);
    expect(flocks.at(-1)).toBe(3);
  });
  test("the first few go together however different they are", () => {
    expect(arrive([math, essay, hardMath])).toEqual([1, 1, 1]);
  });
  test("a bird flying alone gets the next one who fits nowhere else", () => {
    const lab: WorkProfile = { mix: { "lab report": 1 }, difficulty: 5 };
    expect(arrive([math, math, math, essay, lab])).toEqual([1, 1, 1, 2, 2]);
  });
  test("between two similar flocks, the one with a single bird comes first", () => {
    const bird = (work: WorkProfile) => ({ work, flying: true });
    const nearly = { mix: { "problem set": 0.9, reading: 0.1 }, difficulty: 5.5 };
    const flocks = [
      { id: 1, birds: [bird(math), bird(math)] },
      { id: 2, birds: [bird(nearly)] },
    ];
    expect(distance(math, nearly)).toBeGreaterThan(0);
    expect(chooseFlock(math, flocks)).toBe(2);
  });
  test("nobody joins a flock that has all landed", () => {
    expect(chooseFlock(math, [{ id: 1, birds: [{ work: math, flying: false }] }])).toBeNull();
  });
});

describe("what a flock has in common", () => {
  test("only true things are said, and never about two birds", () => {
    expect(inCommon(math, [math, mostlyMath])).toEqual({ kind: "problem set", asHard: true });
    expect(inCommon(math, [math])).toBeUndefined();
    expect(inCommon(essay, [math, math])).toBeUndefined();
    const harder = { ...math, difficulty: 7 };
    expect(inCommon(math, [harder, harder])).toEqual({ kind: "problem set" });
    const other: WorkProfile = { mix: { other: 1 }, difficulty: 5 };
    expect(inCommon(other, [other, other])).toEqual({ asHard: true });
  });
});

describe("a student's profile", () => {
  const assignment = (id: string, type: string) =>
    ({ id, type, title: "Secret title", course: "Chemistry" }) as Assignment;
  const block = (assignmentId: string, minutes: number, more: Partial<Block> = {}): Block => ({
    id: assignmentId,
    kind: "homework",
    assignmentId,
    start: "2026-12-22T19:00:00Z",
    end: new Date(Date.parse("2026-12-22T19:00:00Z") + minutes * 60_000).toISOString(),
    locked: true,
    state: "planned",
    ...more,
  });
  const flight = (blocks: Block[]): Flight => ({ roundId: "f", stopTime: "", blocks, breaks: [] });
  const assignments = [assignment("m", "worksheet"), assignment("r", "reading")];
  const rated: Estimate = { assignmentId: "m", complexity: 8, volume: 8 };

  test("weighs kinds and difficulty by planned minutes, and holds nothing else", () => {
    const work = workProfile(flight([block("m", 60), block("r", 20)]), {
      assignments,
      estimates: [rated, { assignmentId: "r", complexity: 4, volume: 4 }],
    })!;
    expect(work).toEqual({ mix: { reading: 0.25, "problem set": 0.75 }, difficulty: 7 });
    expect(JSON.stringify(work)).not.toMatch(/Secret|Chemistry/);
    expect(isWorkProfile(work)).toBe(true);
  });
  test("unrated work goes by its minutes", () => {
    const state = { assignments, estimates: [{ assignmentId: "r", talonMinutes: 5 }] };
    expect(workProfile(flight([block("r", 30)]), state)!.difficulty).toBe(1);
    expect(workProfile(flight([block("m", 400)]), state)!.difficulty).toBe(10);
  });
  test("review, moved blocks and missing work don't count", () => {
    const blocks = [
      block("m", 30, { kind: "review" }),
      block("r", 30, { state: "moved" }),
      block("gone", 30),
    ];
    expect(workProfile(flight(blocks), { assignments, estimates: [] })).toBeUndefined();
  });
  test("work already finished is still found", () => {
    const finishedWork = [{ assignmentId: "m", doneAt: "", assignment: assignments[0]! }];
    const state = { assignments: [], estimates: [], finishedWork };
    expect(workProfile(flight([block("m", 30)]), state)!.mix).toEqual({ "problem set": 1 });
  });
  test("three equal parts still read as a profile after rounding", () => {
    const state = { assignments: [...assignments, assignment("w", "essay")], estimates: [] };
    const work = workProfile(flight([block("m", 30), block("r", 30), block("w", 30)]), state);
    expect(isWorkProfile(work)).toBe(true);
  });
});
