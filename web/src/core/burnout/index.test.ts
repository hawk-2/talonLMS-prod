import { describe, expect, test } from "bun:test";
import type { Assignment, Block, Estimate } from "../records/index.ts";
import { burnoutRisks } from "./index.ts";

const at = (time: string, day = "20") => `2026-12-${day}T${time}:00-05:00`;
const hourOf = (time: string) => new Date(Date.parse(time) - 5 * 3_600_000).getUTCHours();
const block = (id: string, start: string, end: string, more: Partial<Block> = {}): Block => ({
  id: `${id}-${start}`,
  kind: "homework",
  assignmentId: id,
  start,
  end,
  locked: false,
  state: "planned",
  ...more,
});
const assignments = ["a", "b", "c"].map((id): Assignment => ({
  id,
  title: id,
  course: id,
  type: "",
  dueAt: at("23:59", "21"),
  instructions: "None",
  schoolStatus: "open",
  source: "own",
}));
const rated = (complexity: Record<string, number | null>): Estimate[] =>
  Object.entries(complexity).map(([assignmentId, c]) => ({
    assignmentId,
    complexity: c,
    volume: 3,
  }));
const risks = (blocks: Block[], estimates: Estimate[] = []) =>
  burnoutRisks(blocks, assignments, estimates, hourOf);
const kinds = (...input: Parameters<typeof risks>) => risks(...input).map((r) => r.kind);

describe("burnout risks", () => {
  test("a calm evening has none, and neither does an empty one", () => {
    expect(kinds([])).toEqual([]);
    expect(
      kinds([block("a", at("16:00"), at("16:45")), block("b", at("17:00"), at("17:45"))]),
    ).toEqual([]);
  });
  test("a long stretch counts short gaps as work and a 10 minute gap as rest", () => {
    const joined = [block("b", at("16:49"), at("17:40")), block("a", at("16:00"), at("16:40"))];
    expect(risks(joined)).toEqual([
      { kind: "long-stretch", start: at("16:00"), end: at("17:40"), minutes: 100 },
    ]);
    const rested = [block("a", at("16:00"), at("16:40")), block("b", at("16:50"), at("17:40"))];
    expect(kinds(rested)).toEqual([]);
    expect(kinds([block("a", at("16:00"), at("17:30"))])).toEqual([]);
    expect(kinds([block("a", at("16:00"), at("17:31"))])).toEqual(["long-stretch"]);
  });
  test("a block inside a longer one doesn't end the stretch early", () => {
    const blocks = [
      block("a", at("16:00"), at("17:20")),
      block("b", at("16:10"), at("16:20")),
      block("c", at("17:25"), at("17:45")),
    ];
    expect(risks(blocks)[0]).toMatchObject({ kind: "long-stretch", minutes: 105 });
  });
  test("hard work back to back needs two rated assignments and an hour", () => {
    const blocks = [block("a", at("16:00"), at("16:30")), block("b", at("16:30"), at("17:00"))];
    expect(risks(blocks, rated({ a: 7, b: 9 }))).toEqual([
      { kind: "hard-run", start: at("16:00"), end: at("17:00"), assignmentIds: ["a", "b"] },
    ]);
    expect(kinds(blocks, rated({ a: 7, b: 6 }))).toEqual([]);
    expect(kinds(blocks, rated({ a: 7, b: null }))).toEqual([]);
    const same = [block("a", at("16:00"), at("16:30")), block("a", at("16:30"), at("17:00"))];
    expect(kinds(same, rated({ a: 9 }))).toEqual([]);
    const easyBetween = [
      block("a", at("16:00"), at("16:30")),
      block("c", at("16:30"), at("16:50")),
      block("b", at("16:50"), at("17:20")),
    ];
    expect(kinds(easyBetween, rated({ a: 9, b: 9, c: 2 }))).toEqual([]);
  });
  test("over four hours in one evening is heavy, even with breaks", () => {
    const hours = (n: number, last: string) => [
      ...Array.from({ length: n }, (_, i) => block("a", at(`${14 + i}:00`), at(`${14 + i}:48`))),
      block("b", at("20:00"), last),
    ];
    expect(kinds(hours(5, at("20:00")))).toEqual([]);
    expect(risks(hours(5, at("20:10")))).toEqual([{ kind: "heavy-evening", minutes: 250 }]);
  });
  test("work past 11 PM is late, through the small hours", () => {
    expect(kinds([block("a", at("22:30"), at("23:00"))])).toEqual([]);
    expect(risks([block("a", at("22:30"), at("23:15"))])).toEqual([
      { kind: "late-night", end: at("23:15") },
    ]);
    expect(kinds([block("a", at("00:30", "21"), at("01:00", "21"))])).toEqual(["late-night"]);
    expect(kinds([block("a", at("06:30", "21"), at("07:00", "21"))])).toEqual([]);
  });
  test("moved blocks are left out", () => {
    expect(kinds([block("a", at("16:00"), at("18:30"), { state: "moved" })])).toEqual([]);
  });
});
