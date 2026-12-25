// Talon AI's look at a plan before it's confirmed: one thing that works and up to two risks. The
// student makes every change, so a reply that says where to move a block is dropped.
import type { BurnoutRisk } from "../burnout/index.ts";
import {
  COURSE_LIMIT,
  FORMATTED,
  GUESS,
  HEALTH,
  PRAISE,
  TITLE_LIMIT,
  WEEKDAYS,
  dropNames,
  line,
  mentions,
  minuteOfDay,
  numbersHold,
  tidy,
  weekday,
  type Allowed,
} from "../written-report/index.ts";

export interface PlanBlock {
  id: string;
  title: string;
  course: string;
  /** Minutes past the midnight before the evening, so 1500 is 1 AM the next day. */
  start: number;
  end: number;
  /** On the student's clock, as "2026-12-22T08:00". Missing for a review. */
  due?: string;
  /** Missing when Talon only has a rough estimate. */
  level?: Level;
}
export type Level = "easy" | "medium" | "hard";
export const LEVELS: readonly Level[] = ["easy", "medium", "hard"];
export type Warning = BurnoutRisk["kind"];
export const WARNINGS: readonly Warning[] = [
  "long-stretch",
  "hard-run",
  "heavy-evening",
  "late-night",
];
export interface PlanFacts {
  /** The date the evening starts on, as "2026-12-21". */
  day: string;
  /** In order. */
  blocks: PlanBlock[];
  /** Calendar events, without their names. */
  events: { start: number; end: number }[];
  /** What the page already warns about. */
  warnings: Warning[];
}
export interface PlanPoint {
  /** The blocks it's about. */
  blocks: string[];
  text: string;
}
export interface PlanCheck {
  works: PlanPoint;
  risks: PlanPoint[];
}
export type PlanChecker = (facts: PlanFacts) => Promise<PlanCheck | null>;

export const MOST_BLOCKS = 20;
export const MOST_EVENTS = 20;
export const POINT_LIMIT = 180;

/** Minutes of rest before each block, back to the last block or event. Null before the first. */
export function gaps({ blocks, events }: PlanFacts): (number | null)[] {
  return blocks.map((block) => {
    const ends = [...blocks, ...events]
      .filter((x) => x !== block && x.start < block.start)
      .map((x) => x.end);
    return ends.length ? Math.max(0, block.start - Math.max(...ends)) : null;
  });
}
export const totalMinutes = ({ blocks }: PlanFacts) =>
  blocks.reduce((n, b) => n + b.end - b.start, 0);

/** What a sentence about these blocks may count. */
function allowed(facts: PlanFacts, about: PlanBlock[]): Allowed {
  const rests = gaps(facts);
  const spans = [...about, ...facts.events];
  const near = facts.blocks.flatMap((b, i) =>
    about.includes(b) || about.includes(facts.blocks[i - 1]!) ? (rests[i] ?? []) : [],
  );
  const lengths = about.map((b) => b.end - b.start);
  return {
    minutes: new Set([
      ...lengths,
      lengths.reduce((a, b) => a + b, 0),
      totalMinutes(facts),
      ...facts.events.map((e) => e.end - e.start),
      ...near,
    ]),
    counts: new Set([about.length, facts.blocks.length]),
    percents: new Set(),
    times: new Set([
      ...spans.flatMap((x) => [x.start % 1440, x.end % 1440]),
      ...about.flatMap((b) => (b.due ? [minuteOfDay(b.due)] : [])),
    ]),
  };
}

const dayAfter = (day: string) =>
  new Date(Date.parse(`${day}T00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The student decides where a block goes. */
const ORDERS =
  /\b(?:mov(?:e|ing)|swap\w*|shift(?:ing)?|switch\w*|reschedul\w*|rearrang\w*|put|place|instead|should|try)\b/i;

function readPoint(value: unknown, facts: PlanFacts): PlanPoint | string {
  if (typeof value !== "object" || value === null) return "shape";
  const { blocks: ids, text: said } = value as Record<string, unknown>;
  const text = line(said);
  if (!Array.isArray(ids) || !ids.length || ids.length > 3 || !text) return "shape";
  const about = facts.blocks.filter((b) => ids.includes(b.id));
  if (about.length !== new Set(ids).size) return "blocks";
  if (text.length > POINT_LIMIT) return "length";
  if (FORMATTED.test(text)) return "format";
  // Two blocks of one assignment share a title.
  const own = new Set(about.map((b) => b.title));
  const others = facts.blocks.map((b) => b.title).filter((t) => !own.has(t));
  const rest = dropNames(text, [...own]);
  if (others.some((t) => mentions(rest, t).test(rest))) return "blocks";
  const plain = dropNames(text, [...own, ...about.map((b) => b.course)]);
  if (ORDERS.test(plain)) return "orders";
  if (PRAISE.test(plain) || HEALTH.test(plain) || GUESS.test(plain)) return "wording";
  const dates = about.flatMap((b) => (b.due ? [b.due.slice(0, 10)] : []));
  const due = new Set([facts.day, ...dates].map((date) => weekday(date).toLowerCase()));
  if (/\btomorrow\b/i.test(plain) && !dates.includes(dayAfter(facts.day))) return "numbers";
  for (const [day] of plain.matchAll(new RegExp(`\\b(?:${WEEKDAYS.join("|")})`, "gi")))
    if (!due.has(day.toLowerCase())) return "numbers";
  if (!numbersHold(plain, allowed(facts, about))) return "numbers";
  return { blocks: about.map((b) => b.id), text };
}

/** The model's reply checked against the plan it was given, or the reason it can't be shown. */
export function checkReply(
  value: unknown,
  facts: PlanFacts,
): { check: PlanCheck } | { refused: string } {
  if (typeof value !== "object" || value === null) return { refused: "shape" };
  const { works, risks } = value as Record<string, unknown>;
  if (!Array.isArray(risks) || risks.length > 2) return { refused: "shape" };
  const good = readPoint(works, facts);
  if (typeof good === "string") return { refused: good };
  const found: PlanPoint[] = [];
  for (const risk of risks) {
    const point = readPoint(risk, facts);
    if (typeof point === "string") return { refused: point };
    found.push(point);
  }
  return { check: { works: good, risks: found } };
}

export const blockTitle = (text: string) => tidy(text, TITLE_LIMIT) || "Untitled work";
export const blockCourse = (text: string) => tidy(text, COURSE_LIMIT) || "No class";

/** A checker reached over HTTP. Null means there's nothing to show, whatever the reason. */
export function httpPlanChecker(send: typeof fetch, url: string): PlanChecker {
  return async (facts) => {
    try {
      const response = await send(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(facts),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) return null;
      const reply = (await response.json()) as { check?: unknown } | null;
      const read = checkReply(reply?.check, facts);
      return "check" in read ? read.check : null;
    } catch {
      return null;
    }
  };
}
