import type { State } from "../records/index.ts";

/** One finished assignment with both of its times. */
export interface TimedWork {
  title: string;
  /** The time the student settled on when they confirmed their plan. */
  estimated: number;
  worked: number;
}
export interface Evening {
  /** Such as 2026-12-20. */
  day: string;
  work: TimedWork[];
}
export interface Accuracy {
  /** Oldest first. */
  evenings: Evening[];
  /** How far off an assignment was on average, in minutes either way. */
  off: number;
  /** The newest evenings against the ones before them. Absent until both have enough work. */
  change?: { evenings: number; recent: number; before: number };
}

const hour = 3_600_000;
/** Work after midnight still belongs to the evening before it. */
const DAY_STARTS = 4;
const SHOWN_EVENINGS = 7;
const RECENT_EVENINGS = 3;
/** Fewer assignments than this could be luck. */
const ENOUGH_WORK = 3;

const minutesOff = (evenings: Evening[]) => {
  const work = evenings.flatMap((e) => e.work);
  return work.reduce((sum, w) => sum + Math.abs(w.worked - w.estimated), 0) / work.length;
};
const enough = (evenings: Evening[]) => evenings.flatMap((e) => e.work).length >= ENOUGH_WORK;

/** How close a student's estimates came to the time their work took. Null until there's enough to say. */
export function estimateAccuracy(
  state: Pick<State, "assignments" | "estimates" | "finishedWork" | "flights">,
  zone: string,
): Accuracy | null {
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const byDay = new Map<string, TimedWork[]>();
  for (const done of state.finishedWork) {
    const estimated = state.estimates.find(
      (e) => e.assignmentId === done.assignmentId,
    )?.finalMinutes;
    const title = (done.assignment ?? state.assignments.find((a) => a.id === done.assignmentId))
      ?.title;
    if (!done.reportedMinutes || !estimated || !title) continue;
    // Only the last evening's minutes are kept, so work spread over several can't be compared.
    const flights = state.flights.filter(
      (f) => f.confirmedAt && f.blocks.some((b) => b.assignmentId === done.assignmentId),
    );
    if (flights.length > 1) continue;
    const day = local.format(Date.parse(done.doneAt) - DAY_STARTS * hour);
    byDay.set(day, [...(byDay.get(day) ?? []), { title, estimated, worked: done.reportedMinutes }]);
  }
  const evenings = [...byDay]
    .map(([day, work]) => ({ day, work }))
    .toSorted((a, b) => a.day.localeCompare(b.day))
    .slice(-SHOWN_EVENINGS);
  if (evenings.length < 2 || !enough(evenings)) return null;
  const recent = evenings.slice(-RECENT_EVENINGS);
  const before = evenings.slice(0, -RECENT_EVENINGS);
  return {
    evenings,
    off: minutesOff(evenings),
    ...(enough(recent) && enough(before)
      ? {
          change: {
            evenings: recent.length,
            recent: minutesOff(recent),
            before: minutesOff(before),
          },
        }
      : {}),
  };
}
