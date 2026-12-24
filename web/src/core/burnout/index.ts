import type { Assignment, Block, Estimate } from "../records/index.ts";

/** Homework this long without a real break gets a warning. */
export const LONG_STRETCH_MINUTES = 90;
/** A shorter gap than this is only time to switch books. */
export const REST_MINUTES = 10;
/** Homework in one evening past this gets a warning. */
export const HEAVY_EVENING_MINUTES = 240;
/** Work rated this complex, out of 10, is hard. */
export const HARD_COMPLEXITY = 7;
/** Hard work back to back has to add up to this much before it matters. */
export const HARD_RUN_MINUTES = 60;
/** Homework that ends after 11 PM cuts into sleep. */
export const LATE_HOUR = 23;
/** Hours before this still belong to the night before. */
const MORNING_HOUR = 5;

export type BurnoutRisk =
  | { kind: "long-stretch"; start: string; end: string; minutes: number }
  | { kind: "hard-run"; start: string; end: string; assignmentIds: string[] }
  | { kind: "heavy-evening"; minutes: number }
  | { kind: "late-night"; end: string };

const MINUTE = 60_000;
const length = (b: { start: string; end: string }) =>
  (Date.parse(b.end) - Date.parse(b.start)) / MINUTE;

/** Blocks in order, split wherever there's time to rest between two of them. */
function runs(blocks: readonly Block[]): Block[][] {
  const found: Block[][] = [];
  let end = -Infinity;
  for (const block of [...blocks].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    if (Date.parse(block.start) - end >= REST_MINUTES * MINUTE) found.push([]);
    found.at(-1)!.push(block);
    end = Math.max(end, Date.parse(block.end));
  }
  return found;
}
const span = (run: readonly Block[]) => ({
  start: run[0]!.start,
  end: run.reduce((last, b) => (Date.parse(b.end) > Date.parse(last) ? b.end : last), run[0]!.end),
});

/**
 * Signs that a plan will wear the student out: too long without a break, hard work back to back,
 * too much for one evening, or work that runs into the night. They're warnings, so none of them
 * stops the plan. `hourOf` gives the local hour, 0 to 23.
 */
export function burnoutRisks(
  blocks: readonly Block[],
  assignments: readonly Assignment[],
  estimates: readonly Estimate[],
  hourOf: (time: string) => number,
): BurnoutRisk[] {
  const work = blocks.filter((b) => b.state !== "moved" && length(b) > 0);
  if (!work.length) return [];
  const risks: BurnoutRisk[] = [];
  const known = new Set(assignments.map((a) => a.id));
  const hard = new Set(
    estimates
      .filter((e) => known.has(e.assignmentId) && (e.complexity ?? 0) >= HARD_COMPLEXITY)
      .map((e) => e.assignmentId),
  );
  for (const run of runs(work)) {
    const { start, end } = span(run);
    const minutes = length({ start, end });
    if (minutes > LONG_STRETCH_MINUTES)
      risks.push({ kind: "long-stretch", start, end, minutes: Math.round(minutes) });
    let row: Block[] = [];
    const settle = () => {
      const ids = [...new Set(row.map((b) => b.assignmentId!))];
      if (ids.length > 1 && row.reduce((n, b) => n + length(b), 0) >= HARD_RUN_MINUTES)
        risks.push({ kind: "hard-run", ...span(row), assignmentIds: ids });
      row = [];
    };
    for (const block of run)
      if (block.assignmentId && hard.has(block.assignmentId)) row.push(block);
      else settle();
    settle();
  }
  const total = Math.round(work.reduce((n, b) => n + length(b), 0));
  if (total > HEAVY_EVENING_MINUTES) risks.push({ kind: "heavy-evening", minutes: total });
  const { end } = span(work);
  // A block that stops at 11:00 on the dot isn't late yet.
  const hour = hourOf(new Date(Date.parse(end) - 1).toISOString());
  if (hour >= LATE_HOUR || hour < MORNING_HOUR) risks.push({ kind: "late-night", end });
  return risks;
}
