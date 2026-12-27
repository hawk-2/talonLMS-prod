import { isTrip } from "../calendar-feed/places.ts";
import type { FixedEvent, State } from "../records/index.ts";

/** One hour of the day, such as 19 for 7 to 8 PM, added up over every finished Flight. 24 is midnight. */
export interface Hour {
  hour: number;
  worked: number;
  /** Minutes in breaks the student didn't plan. */
  away: number;
  /** The part of the hour's block time that was spent working, from 0 to 1. */
  focus: number;
}
/** Neighboring hours that went about equally well. `to` is where the last one ends. */
export interface Stretch {
  from: number;
  to: number;
  focus: number;
}
export type Tip =
  | { kind: "after-event"; event: string; course?: string }
  | { kind: "move-class"; course: string; to: Stretch };
export interface Patterns {
  evenings: number;
  hours: Hour[];
  best: Stretch | null;
  worst: Stretch | null;
  tips: Tip[];
}

const minute = 60_000;
/** An hour needs this much block time, on this many evenings, before it says anything. */
const ENOUGH_MINUTES = 40;
const ENOUGH_EVENINGS = 2;
/** Smaller gaps than this could be luck. */
const CLEAR_GAP = 0.1;
/** Work this soon after an event counts as right after it. */
const SOON = 60 * minute;
/** Work after midnight still belongs to the evening before it. */
const DAY_STARTS = 4;

interface Slice {
  day: string;
  hour: number;
  away: boolean;
  course?: string;
  events: string[];
}
class Tally {
  worked = 0;
  away = 0;
  days = new Set<string>();
  add(s: Slice) {
    if (s.away) this.away++;
    else this.worked++;
    this.days.add(s.day);
  }
  get focus() {
    return this.worked / (this.worked + this.away);
  }
  get enough() {
    return this.worked + this.away >= ENOUGH_MINUTES && this.days.size >= ENOUGH_EVENINGS;
  }
}
const tally = <K>(slices: Slice[], key: (s: Slice) => K | undefined): Map<K, Tally> => {
  const out = new Map<K, Tally>();
  for (const s of slices) {
    const k = key(s);
    if (k === undefined) continue;
    if (!out.has(k)) out.set(k, new Tally());
    out.get(k)!.add(s);
  }
  return out;
};

/** Every minute the student had a block going, up to now, with whether they had wandered off. */
function slices(state: State, zone: string, now: number): Slice[] {
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  });
  const out: Slice[] = [];
  for (const flight of state.flights) {
    if (!flight.confirmedAt) continue;
    const breaks = flight.breaks.map((b) => {
      const start = Date.parse(b.start);
      const end = b.actualEnd ? Date.parse(b.actualEnd) : start + b.plannedMinutes * minute;
      return { start, end, planned: b.plannedMinutes > 0 };
    });
    for (const block of flight.blocks) {
      // An unconfirmed block may never have been worked on.
      if (block.kind !== "homework" || block.state !== "done") continue;
      const start = Date.parse(block.start);
      const end = Math.min(now, Date.parse(block.end));
      const course = (
        state.assignments.find((a) => a.id === block.assignmentId) ??
        state.finishedWork.find((w) => w.assignmentId === block.assignmentId)?.assignment
      )?.course;
      const events = before(state.fixedEvents, start);
      for (let t = start; t < end; t += minute) {
        const pause = breaks.find((b) => b.start <= t && t < b.end);
        if (pause?.planned) continue;
        const p = Object.fromEntries(
          local.formatToParts(t - DAY_STARTS * 60 * minute).map((x) => [x.type, x.value]),
        );
        out.push({
          day: `${p.year}-${p.month}-${p.day}`,
          hour: Number(p.hour) + DAY_STARTS,
          away: !!pause,
          course,
          events,
        });
      }
    }
  }
  return out;
}
const before = (events: FixedEvent[], start: number) => [
  ...new Set(
    events
      .filter((e) => {
        const wait = start - Date.parse(e.end);
        return wait >= 0 && wait <= SOON && !isTrip(e);
      })
      .map((e) => e.title.trim()),
  ),
];

/** The hour that stands out, grown over neighbors that went about as well. */
function stretch(hours: Hour[], target: number): Stretch {
  const near = (h: number) => {
    const found = hours.find((x) => x.hour === h);
    return !!found && Math.abs(found.focus - target) <= CLEAR_GAP / 2;
  };
  let from = hours.find((h) => h.focus === target)!.hour;
  let to = from + 1;
  while (near(from - 1)) from--;
  while (near(to)) to++;
  const inside = hours.filter((h) => h.hour >= from && h.hour < to);
  const worked = inside.reduce((n, h) => n + h.worked, 0);
  return { from, to, focus: worked / inside.reduce((n, h) => n + h.worked + h.away, 0) };
}

function tips(all: Slice[], best: Stretch | null): Tip[] {
  const out: Tip[] = [];
  const names = [...new Set(all.flatMap((s) => s.events))];
  const hard = names
    .map((event) => {
      const mine = new Tally();
      const rest = new Tally();
      for (const s of all) (s.events.includes(event) ? mine : rest).add(s);
      return { event, mine, gap: rest.enough && mine.enough ? rest.focus - mine.focus : 0 };
    })
    .filter((e) => e.gap >= CLEAR_GAP)
    .toSorted((a, b) => b.gap - a.gap)[0];
  if (hard) {
    // Name a class only when most of the time lost there was in that class.
    const lost = tally(
      all.filter((s) => s.away && s.events.includes(hard.event)),
      (s) => s.course,
    );
    const course = [...lost].find(([, t]) => t.away > hard.mine.away / 2)?.[0];
    out.push({ kind: "after-event", event: hard.event, ...(course ? { course } : {}) });
  }
  if (best) {
    const outside = all.filter((s) => s.hour < best.from || s.hour >= best.to);
    const move = [...tally(outside, (s) => s.course)]
      .filter(([, t]) => t.enough && best.focus - t.focus >= CLEAR_GAP)
      .toSorted((a, b) => b[1].away - a[1].away)[0];
    if (move) out.push({ kind: "move-class", course: move[0], to: best });
  }
  return out;
}

/** What a student's own evenings say about when they work well. It never compares students. */
export function findPatterns(state: State, zone: string, now: Date): Patterns {
  const all = slices(state, zone, now.getTime());
  const hours = [...tally(all, (s) => s.hour)]
    .filter(([, t]) => t.enough)
    .map(([hour, t]) => ({ hour, worked: t.worked, away: t.away, focus: t.focus }))
    .toSorted((a, b) => a.hour - b.hour);
  const focus = hours.map((h) => h.focus);
  const high = Math.max(...focus);
  const low = Math.min(...focus);
  const clear = hours.length > 1 && high - low >= CLEAR_GAP;
  const best = clear ? stretch(hours, high) : null;
  return {
    evenings: new Set(all.map((s) => s.day)).size,
    hours,
    best,
    worst: clear ? stretch(hours, low) : null,
    tips: tips(all, best),
  };
}
