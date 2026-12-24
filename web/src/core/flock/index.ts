// Who flies together tonight. The profile and the matching are both worked out here, with no
// titles, classes or names, so the app and the student service agree on what they mean.
import { kindOfAssignment, type KindOfWork } from "../estimates/kinds.ts";
import type { Assignment, Estimate, FinishedWork, Flight } from "../records/index.ts";
import { difficulty, difficultyFor } from "../score/index.ts";

/** All that Flock learns about a student's homework. */
export interface WorkProfile {
  /** Each kind's part of the planned minutes, adding up to about 1. */
  mix: Partial<Record<KindOfWork, number>>;
  /** 1 to 10, averaged over the planned minutes. */
  difficulty: number;
}
const KINDS: readonly KindOfWork[] = [
  "reading",
  "problem set",
  "writing",
  "lab report",
  "project",
  "other",
];
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const round = (x: number, places: number) => Math.round(x * 10 ** places) / 10 ** places;

/** The homework in a Flight as it was confirmed. Undefined when it holds none, such as only review. */
export function workProfile(
  flight: Flight,
  state: {
    assignments: readonly Assignment[];
    estimates: readonly Estimate[];
    finishedWork?: readonly FinishedWork[];
  },
): WorkProfile | undefined {
  const minutes = new Map<string, number>();
  for (const b of (flight.confirmedPlan ?? flight).blocks) {
    // A moved block carries on as a new one, so it isn't counted twice.
    if (b.kind !== "homework" || !b.assignmentId || b.state === "moved") continue;
    const length = (Date.parse(b.end) - Date.parse(b.start)) / 60_000;
    if (length > 0) minutes.set(b.assignmentId, (minutes.get(b.assignmentId) ?? 0) + length);
  }
  const work = [...minutes].flatMap(([id, planned]) => {
    // School may drop an assignment from the list once it's finished.
    const assignment =
      state.assignments.find((a) => a.id === id) ??
      state.finishedWork?.find((w) => w.assignmentId === id)?.assignment;
    if (!assignment) return [];
    const estimate = state.estimates.find((e) => e.assignmentId === id);
    // The same rule the report uses for work Talon couldn't rate.
    const hard =
      estimate?.complexity != null && estimate.volume != null
        ? difficulty(estimate.complexity, estimate.volume)
        : difficultyFor(estimate?.talonMinutes ?? planned);
    return [{ kind: kindOfAssignment(assignment), planned, hard }];
  });
  const total = sum(work.map((w) => w.planned));
  if (!total) return undefined;
  const mix: WorkProfile["mix"] = {};
  for (const kind of KINDS) {
    const share = round(sum(work.filter((w) => w.kind === kind).map((w) => w.planned)) / total, 2);
    if (share) mix[kind] = share;
  }
  return { mix, difficulty: round(sum(work.map((w) => w.hard * w.planned)) / total, 1) };
}

/** Whether something sent to the server is a profile and nothing more. */
export function isWorkProfile(v: unknown): v is WorkProfile {
  const object = (x: unknown): x is Record<string, unknown> =>
    typeof x === "object" && x !== null && !Array.isArray(x);
  if (!object(v) || !object(v.mix)) return false;
  if (Object.keys(v).some((key) => key !== "mix" && key !== "difficulty")) return false;
  const between = (x: unknown, low: number, high: number) =>
    typeof x === "number" && x >= low && x <= high;
  const shares = Object.entries(v.mix);
  return (
    between(v.difficulty, 1, 10) &&
    shares.every(([kind, x]) => KINDS.includes(kind as KindOfWork) && between(x, 0, 1)) &&
    between(sum(shares.map(([, x]) => x as number)), 0.95, 1.05)
  );
}

/** The most birds a flock takes in. */
export const FLOCK_SIZE = 8;
/** Profiles this close count as similar. */
export const NEAR = 0.4;
/** With fewer than this many flying, everyone goes together. */
export const FEW = 3;
/** This many points of difficulty matter as much as having no kind of work in common. */
const DIFFICULTY_SPAN = 6;
/** How much closer a flock with one bird flying counts, so company comes to it first. */
const LONE_PULL = 0.25;

/** 0 for the same work. Having no kind in common adds 1, and each point of difficulty adds a sixth. */
export function distance(a: WorkProfile, b: WorkProfile): number {
  const kinds = sum(KINDS.map((k) => Math.abs((a.mix[k] ?? 0) - (b.mix[k] ?? 0)))) / 2;
  return kinds + Math.abs(a.difficulty - b.difficulty) / DIFFICULTY_SPAN;
}
export function average(list: readonly WorkProfile[]): WorkProfile {
  const mix: WorkProfile["mix"] = {};
  for (const k of KINDS) mix[k] = sum(list.map((p) => p.mix[k] ?? 0)) / list.length;
  return { mix, difficulty: sum(list.map((p) => p.difficulty)) / list.length };
}

export interface OpenFlock {
  id: number;
  /** Everyone others can see in it tonight, landed ones too. */
  birds: readonly { work: WorkProfile; flying: boolean }[];
}
/**
 * The flock a student joins, or null to start a new one. It's asked once a night, in order:
 * 1. Only flocks with room and someone still flying are open. With none, start one.
 * 2. Join the closest open flock if it's similar. One with a single bird flying counts as closer
 *    than it is, so it fills up first.
 * 3. Nothing is similar. Join the closest anyway while few are flying, or while some bird flies
 *    alone, so there's never a second lone flock while the first has room.
 * 4. Otherwise start a new flock. Its first bird sees everyone in Flock until someone joins it
 *    (see readFlock on the server), so nobody has an empty sky while others are flying.
 */
export function chooseFlock(work: WorkProfile, flocks: readonly OpenFlock[]): number | null {
  const flying = (f: OpenFlock) => f.birds.filter((b) => b.flying).length;
  const open = flocks
    .filter((f) => f.birds.length < FLOCK_SIZE && flying(f) > 0)
    .map((f) => ({
      id: f.id,
      lone: flying(f) === 1,
      away: distance(work, average(f.birds.map((b) => b.work))) - (flying(f) === 1 ? LONE_PULL : 0),
    }))
    .sort((a, b) => a.away - b.away || a.id - b.id);
  const closest = open[0];
  if (!closest) return null;
  if (closest.away <= NEAR) return closest.id;
  const few = sum(flocks.map(flying)) < FEW;
  return few || open.some((f) => f.lone) ? closest.id : null;
}

/** What a flock has in common with one of its birds. Both parts are left out when they aren't so. */
export interface Common {
  /** More than half of the flock's work, and of this student's. */
  kind?: Exclude<KindOfWork, "other">;
  /** The others' work is within a point of this student's difficulty. */
  asHard?: true;
}
/**
 * Undefined when the student isn't similar to the rest, or when fewer than three are in the flock:
 * with two, it would describe one other person.
 */
export function inCommon(you: WorkProfile, others: readonly WorkProfile[]): Common | undefined {
  if (others.length < 2) return undefined;
  const rest = average(others);
  if (distance(you, rest) > NEAR) return undefined;
  const all = average([you, ...others]);
  const kind = KINDS.find((k) => (all.mix[k] ?? 0) > 0.5 && (you.mix[k] ?? 0) > 0.5);
  return {
    ...(kind && kind !== "other" ? { kind } : {}),
    ...(Math.abs(you.difficulty - rest.difficulty) <= 1 ? { asHard: true } : {}),
  };
}
