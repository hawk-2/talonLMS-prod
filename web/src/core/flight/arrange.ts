// Finds new times for the work that's left after a change the student asked for in their own words.
// Whole blocks only: it never shortens, splits or drops one. When they can't all fit, the caller
// falls back to the simpler rules, which can.
import { LONG_STRETCH_MINUTES, REST_MINUTES } from "../burnout/index.ts";

const MINUTE = 60_000;
const REST = REST_MINUTES * MINUTE;
const LONG = LONG_STRETCH_MINUTES * MINUTE;

/** All times are in milliseconds. */
export interface Span {
  start: number;
  end: number;
}
export interface Work extends Span {
  id: string;
}
export interface Waiting extends Work {
  /** When the work is due, if it has a due time. */
  due?: number;
}
export interface Evening {
  now: number;
  stop: number;
  /** Blocks that may move, at the times they had. */
  waiting: Waiting[];
  /** Where nothing can go: events, breaks, and work that stays put. */
  taken: Span[];
  /** Work whose time is settled, so a stretch without a break can be measured. */
  settled: Work[];
  /** Time that held work before the change. Anything else was left free on purpose. */
  planned: Span[];
  /** Where the student moved a block from. Only work that lost its own time goes there. */
  vacated?: Span;
}

/** What each of these is worth, in minutes of finishing later. */
const SWAP = 10;
const NO_BREAK = 30;
const PUSH = 0.5;
/** Enough to try every order of six blocks. The student's own order is always tried first. */
const MOST_STEPS = 20_000;

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Work in stretches, split wherever there's time for a break. */
function stretches(work: readonly Work[]): (Span & { ids: Set<string> })[] {
  const found: (Span & { ids: Set<string> })[] = [];
  for (const { id, start, end } of [...work].sort((a, b) => a.start - b.start)) {
    const last = found.at(-1);
    if (last && start - last.end < REST) {
      last.end = Math.max(last.end, end);
      last.ids.add(id);
    } else found.push({ start, end, ids: new Set([id]) });
  }
  return found;
}
/** How many times work follows work inside a stretch that's too long. One long block alone is 0. */
const missedBreaks = (work: readonly Work[]) =>
  stretches(work).reduce((n, s) => n + (s.end - s.start > LONG ? s.ids.size - 1 : 0), 0);

function merge(spans: readonly Span[]): Span[] {
  const found: Span[] = [];
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    const last = found.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else found.push({ start, end });
  }
  return found;
}

/**
 * A start time for every waiting block, or null when they don't all fit before the Flight ends.
 *
 * Work that was going to be on time stays on time whenever some order allows it. After that it
 * weighs finishing early against breaks, the student's own order and how far blocks are pushed.
 */
export function arrange(evening: Evening): Map<string, number> | null {
  const { now, stop, taken, settled, vacated } = evening;
  const planned = merge(evening.planned);
  const waiting = evening.waiting
    .map((block) => {
      const own = Math.max(now, block.start);
      const length = block.end - block.start;
      const place = { start: own, end: own + length };
      return {
        ...block,
        own,
        length,
        // Work that was already going to be late has no due time left to protect.
        due: block.due !== undefined && block.end <= block.due ? block.due : Infinity,
        displaced: taken.some((x) => overlaps(x, place)),
      };
    })
    .sort((a, b) => a.start - b.start);
  type Block = (typeof waiting)[number];

  const fits = (block: Block, start: number) => {
    const place = { start, end: start + block.length };
    if (place.end > stop || taken.some((x) => overlaps(x, place))) return false;
    if (start >= block.own) return true;
    // Work moves earlier only into time that held work, never into time the student left free.
    return (
      planned.some((x) => x.start <= start && place.end <= x.end) &&
      (block.displaced || !vacated || !overlaps(vacated, place))
    );
  };
  /** The first time a block fits, and the first with a break if the work around it runs too long. */
  const options = (block: Block, from: number, placed: readonly Work[]) => {
    const work = [...settled, ...placed];
    const starts = [
      from,
      block.own,
      ...planned.map((x) => x.start),
      ...taken.map((x) => x.end),
      ...work.map((x) => x.end + REST),
    ]
      .filter((start) => start >= from && fits(block, start))
      .sort((a, b) => a - b);
    const first = starts[0];
    if (first === undefined) return [];
    const missed = (start: number) =>
      missedBreaks([...work, { id: block.id, start, end: start + block.length }]);
    const without = missed(first);
    if (!without) return [first];
    const rested = starts.find((start) => missed(start) < without);
    return rested === undefined ? [first] : [first, rested];
  };

  let best: { late: number; cost: number; moved: number; starts: Map<string, number> } | undefined;
  let steps = 0;
  const search = (
    left: readonly Block[],
    placed: readonly Work[],
    so: { late: number; end: number; push: number; swaps: number; moved: number },
  ) => {
    if (steps++ > MOST_STEPS && best) return;
    const cost = so.end / MINUTE + so.push * PUSH + so.swaps * SWAP;
    const worse = (total: number) => {
      if (!best) return false;
      // Rounding shouldn't decide anything.
      for (const by of [so.late - best.late, total - best.cost, so.moved - best.moved])
        if (Math.abs(by) > 1e-6) return by > 0;
      return true;
    };
    if (worse(cost)) return;
    if (!left.length) {
      const total = cost + missedBreaks([...settled, ...placed]) * NO_BREAK;
      if (!worse(total))
        best = {
          late: so.late,
          cost: total,
          moved: so.moved,
          starts: new Map(placed.map((x) => [x.id, x.start])),
        };
      return;
    }
    for (const [index, block] of left.entries())
      for (const start of options(block, placed.at(-1)?.end ?? now, placed)) {
        const end = start + block.length;
        search(left.toSpliced(index, 1), [...placed, { id: block.id, start, end }], {
          late: so.late + Math.max(0, end - block.due) / MINUTE,
          end: Math.max(so.end, end),
          push: Math.max(so.push, (start - block.own) / MINUTE),
          swaps: so.swaps + index,
          moved: so.moved + Math.abs(start - block.own) / MINUTE,
        });
      }
  };
  const end = Math.max(now, ...settled.map((x) => x.end));
  search(waiting, [], { late: 0, end, push: 0, swaps: 0, moved: 0 });
  return best?.starts ?? null;
}
