// The part of the report Talon AI writes. The model gets the numbers on the page and nothing else,
// and what it writes is dropped if it holds a number, a time or a claim that wasn't in them.
import type { KindOfWork } from "../estimates/kinds.ts";
import type { WrittenReport } from "../records/index.ts";

/** Neighboring hours. 24 is midnight, and `focus` is the percent of the time spent on task. */
export interface HoursFact {
  from: number;
  to: number;
  focus: number;
}
export interface WorkFact {
  title: string;
  course: string;
  kind: KindOfWork;
  planned: number;
  /** Null when no working time was recorded. */
  worked: number | null;
  finished: boolean;
  /** Breaks the student didn't plan, taken during this work. */
  breaks: number;
  breakMinutes: number;
  /** The percent each part moved this work's own score. Finished work with time recorded only. */
  moved?: { focus: number; pace: number; quiz: number };
}
export interface NextFact {
  title: string;
  course: string;
  /** Talon's estimate, or the student's own. */
  minutes?: number;
  /** On the student's clock, as "2026-12-22T08:00". */
  due: string;
  late: boolean;
  /** The hardest of the work that's due, when Talon has rated more than one. */
  hardest: boolean;
}
export interface ReportFacts {
  work: WorkFact[];
  otherBreaks: { count: number; minutes: number };
  rating: number | null;
  recent?: { flights: number; averageRating: number; lastRating: number };
  quiz: { topic: string; correct: number; total: number }[];
  hours?: { evenings: number; best: HoursFact; worst: HoursFact };
  tips: ({ kind: "after-event"; course?: string } | { kind: "move-class"; course: string })[];
  next: NextFact[];
}
export type Written = Pick<WrittenReport, "summary" | "worked" | "today">;
export type ReportAsker = (facts: ReportFacts) => Promise<Written | null>;

export const TITLE_LIMIT = 120;
export const COURSE_LIMIT = 60;
export const SUMMARY_LIMIT = 320;
export const LINE_LIMIT = 200;

/** Text on one line without control characters or brackets, cut to `limit`. */
export const tidy = (text: string, limit: number) =>
  text
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit)
    .trim();

const half = (hour: number) => (hour % 24 < 12 ? "AM" : "PM");
const short = (hour: number) => `${hour % 12 || 12}`;
/** Such as "7 to 9 PM" or "11 AM to 1 PM". */
export const hoursText = ({ from, to }: Pick<HoursFact, "from" | "to">) =>
  `${short(from)}${half(from) === half(to) ? "" : ` ${half(from)}`} to ${short(to)} ${half(to)}`;

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const weekday = (due: string) =>
  WEEKDAYS[new Date(`${due.slice(0, 10)}T12:00:00Z`).getUTCDay()]!;
export const minuteOfDay = (due: string) =>
  Number(due.slice(11, 13)) * 60 + Number(due.slice(14, 16));
/** Such as "Tuesday 8 AM". The date stays out, so the model has no spare number to use. */
export function dueText(due: string): string {
  const at = minuteOfDay(due);
  const minutes = at % 60 ? `:${String(at % 60).padStart(2, "0")}` : "";
  return `${weekday(due)} ${short(Math.floor(at / 60))}${minutes} ${half(at / 60)}`;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
/** Every value, and the sum and difference of any two. */
const pairs = (values: number[]) =>
  values.flatMap((a, i) => [
    a,
    ...values.slice(i + 1).flatMap((b) => [a + b, Math.round(Math.abs(a - b) * 10) / 10]),
  ]);

/** Totals the model is given, so it has no reason to add anything up. */
export function totals(facts: ReportFacts) {
  const { work, otherBreaks } = facts;
  return {
    planned: sum(work.map((w) => w.planned)),
    worked: sum(work.map((w) => w.worked ?? 0)),
    assignments: work.length,
    finished: work.filter((w) => w.finished).length,
    breaks: sum(work.map((w) => w.breaks)) + otherBreaks.count,
    breakMinutes: sum(work.map((w) => w.breakMinutes)) + otherBreaks.minutes,
  };
}

/** The numbers a text may hold, by what they count. Times are minutes past midnight. */
export interface Allowed {
  minutes: Set<number>;
  counts: Set<number>;
  percents: Set<number>;
  times: Set<number>;
}
const ownMinutes = (w: WorkFact) => [
  w.planned,
  w.worked ?? 0,
  Math.abs(w.planned - (w.worked ?? 0)),
  w.breakMinutes,
];
/** The numbers the text may hold, by what they count. */
function allowed(facts: ReportFacts): Allowed {
  const all = totals(facts);
  const { work, quiz, recent, rating, hours, next } = facts;
  const estimates = next.flatMap((n) => n.minutes ?? []);
  const right = sum(quiz.map((q) => q.correct));
  const asked = sum(quiz.map((q) => q.total));
  const ratings = [
    ...(rating === null ? [] : [rating]),
    ...(recent ? [recent.averageRating, recent.lastRating] : []),
  ];
  const clock = (hour: number) => (hour % 24) * 60;
  return {
    minutes: new Set([
      ...work.flatMap(ownMinutes),
      ...pairs(work.map((w) => w.planned)),
      ...pairs(work.map((w) => w.worked ?? 0)),
      ...pairs([all.planned, all.worked]),
      ...pairs(estimates),
      sum(estimates),
      all.breakMinutes,
      facts.otherBreaks.minutes,
    ]),
    counts: new Set([
      ...work.map((w) => w.breaks),
      all.assignments,
      all.finished,
      all.assignments - all.finished,
      all.breaks,
      facts.otherBreaks.count,
      ...quiz.flatMap((q) => [q.correct, q.total, q.total - q.correct]),
      right,
      asked,
      asked - right,
      ...pairs(ratings),
      ...(recent ? [recent.flights] : []),
      ...(hours ? [hours.evenings] : []),
      next.length,
      next.filter((n) => n.late).length,
    ]),
    percents: new Set([
      ...(hours ? pairs([hours.best.focus, hours.worst.focus]) : []),
      ...work.flatMap((w) => (w.moved ? Object.values(w.moved).map(Math.abs) : [])),
    ]),
    times: new Set([
      ...(hours ? [hours.best, hours.worst].flatMap((h) => [clock(h.from), clock(h.to)]) : []),
      ...next.map((n) => minuteOfDay(n.due)),
    ]),
  };
}

const ONES =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
/** Spelled numbers as digits. "One" stays a word unless it counts something. */
const withDigits = (text: string) =>
  text
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(
      new RegExp(`\\b(${TENS.join("|")})(?:[- ](${ONES.slice(1, 10).join("|")}))?\\b`, "gi"),
      (_, tens: string, one?: string) =>
        String(
          (TENS.indexOf(tens.toLowerCase()) + 2) * 10 + (one ? ONES.indexOf(one.toLowerCase()) : 0),
        ),
    )
    .replace(new RegExp(`\\b(zero|${ONES.slice(2).join("|")})\\b`, "gi"), (word) =>
      String(ONES.indexOf(word.toLowerCase())),
    )
    .replace(/\b(?:one|an?)(?=[- ](?:hour|minute|percent)\b)/gi, "1")
    .replace(/\bone(?=[- ](?:break|assignment|question|flight|evening|of)\b)/gi, "1")
    .replace(/\bnoon\b/gi, "12 PM")
    .replace(/\bmidnight\b/gi, "12 AM");

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const mentions = (text: string, name: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, "giu");
/** Text without the names it was given, so a number in "Chapter 12 reading" isn't a claim. */
export function dropNames(text: string, names: string[]): string {
  return [...new Set(names.filter((name) => /\p{L}/u.test(name)))]
    .toSorted((a, b) => b.length - a.length)
    .reduce((left, name) => left.replace(mentions(left, name), "\u00a7"), text);
}
const withoutNames = (text: string, facts: ReportFacts) =>
  dropNames(text, [
    ...facts.work.flatMap((w) => [w.title, w.course]),
    ...facts.next.flatMap((n) => [n.title, n.course]),
    ...facts.quiz.map((q) => q.topic),
    ...facts.tips.flatMap((t) => t.course ?? []),
  ]);

const TIME = "(\\d{1,2})(?::([0-5]\\d))?";
const HALF = "([ap])\\.?m\\b\\.?";
const RANGE = `${TIME}\\s*(?:${HALF})?\\s*(?:to|until|and|-)\\s*${TIME}\\s*${HALF}`;
const BEST_WORDS =
  /\b(?:best|worst|peak|sharpest|(?:least|most) (?:efficient|focused|productive)) (?:hours?|times?|stretch)\b|\b(?:focus|work|concentrate)(?:ed|s)? (?:best|better|worst)\b/i;

/** A time as minutes past midnight, or -1 when a clock never shows it. */
const timeOf = (hour: string, minutes = "0", part: string) => {
  const h = Number(hour);
  return h < 1 || h > 12
    ? -1
    : ((h % 12) + (part.toLowerCase() === "p" ? 12 : 0)) * 60 + Number(minutes);
};
const rangeOf = (text: string): [number, number] => {
  const [, h1, m1, p1, h2, m2, p2] = new RegExp(RANGE, "i").exec(text)!;
  return [timeOf(h1!, m1, p1 ?? p2!), timeOf(h2!, m2, p2!)];
};

/** Whether every number and time in a text with its names taken out was given. */
export function numbersHold(plain: string, may: Allowed): boolean {
  let good = true;
  const check = (ok: boolean) => {
    good &&= ok;
    return " ";
  };
  const rest = withDigits(plain)
    .replace(new RegExp(RANGE, "gi"), (range) =>
      check(rangeOf(range).every((time) => may.times.has(time))),
    )
    .replace(new RegExp(`${TIME}\\s*${HALF}`, "gi"), (_, h, m, p) =>
      check(may.times.has(timeOf(h, m, p))),
    )
    .replace(
      /(\d+(?:\.\d+)?)[- ]hours?\b(?:,? (?:and )?(\d+)[- ]min(?:ute)?s?\b)?/gi,
      (_, h: string, m = "0") => check(may.minutes.has(Number(h) * 60 + Number(m))),
    )
    .replace(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/gi, (_, n: string) =>
      check(may.percents.has(Number(n))),
    )
    .replace(
      /(\d+(?:\.\d+)?)[- ](?:(?:more|fewer|less|extra|planned|unplanned|recorded) )?min(?:ute)?s?\b/gi,
      (_, n: string) => check(may.minutes.has(Number(n))),
    );
  for (const [n] of rest.matchAll(/\d+(?:[.:]\d+)*/g))
    check(may.minutes.has(Number(n)) || may.counts.has(Number(n)));
  // Fractions and multiples are numbers too, and none of them are given.
  return good && !/\b(?:half|twice|double|triple|dozen|an? (?:third|quarter))\b/i.test(rest);
}

/** The assignments a sentence names. */
function titlesIn(sentence: string, facts: ReportFacts): string[] {
  const named = [...new Set([...facts.work, ...facts.next].map((w) => w.title))]
    .toSorted((a, b) => b.length - a.length)
    .filter((title) => mentions(sentence, title).test(sentence));
  // A title inside a longer one that's also there isn't a second assignment.
  return named.filter((t) => !named.some((n) => n !== t && n.includes(t)));
}

const TO_PLAN = /\b(?:to|on|as|within|matched|exactly) (?:the |its |your )?plan(?:ned)?\b/i;
/** Work that ran over, wasn't finished or has no time can't be said to have gone to plan. */
function falselyToPlan(sentence: string, facts: ReportFacts): boolean {
  const plain = withoutNames(sentence, facts);
  if (!TO_PLAN.test(plain) || /\bnot\b|n't\b/i.test(plain)) return false;
  const titles = titlesIn(sentence, facts);
  const about = facts.work.filter((w) => titles.includes(w.title));
  return (
    about.length > 0 && !about.some((w) => w.finished && w.worked !== null && w.worked <= w.planned)
  );
}

/** Minutes in a sentence about one assignment have to be that assignment's, or a total. */
function minutesFit(sentence: string, facts: ReportFacts, may: Allowed): Allowed {
  const titles = titlesIn(sentence, facts);
  if (titles.length !== 1) return may;
  const all = totals(facts);
  return {
    ...may,
    minutes: new Set([
      ...facts.work.filter((w) => w.title === titles[0]).flatMap(ownMinutes),
      ...facts.next.filter((n) => n.title === titles[0]).flatMap((n) => n.minutes ?? []),
      ...pairs([all.planned, all.worked]),
      all.breakMinutes,
    ]),
  };
}

export const PRAISE =
  /\b(?:well done|congrat\w*|proud|keep it up|impressive|(?:great|good|nice|excellent|amazing|awesome|fantastic|solid|strong) (?:job|work|effort|start|focus))\b/i;
export const HEALTH =
  /\b(?:stress\w*|anxi\w*|tired\w*|fatigue\w*|exhaust\w*|sleep\w*|burn(?:ed|t)?[- ]?out|depress\w*|lazy|laziness|motivat\w*|overwhelm\w*|adhd|mental\w*|emotion\w*|mood|feel\w*)\b/i;
export const GUESS =
  /\b(?:probably|perhaps|likely|maybe|might have|may have|must have|seems?|seemed)\b/i;
/** The page says which day the advice is for, since it can be read the morning after. */
const DAY =
  /\b(?:today|tonight|tomorrow|yesterday|last night|this (?:morning|afternoon|evening))\b/i;

/** Dashes used as connectors become commas. The rest of the text is kept or refused whole. */
export const line = (v: unknown) =>
  typeof v === "string"
    ? v
        .trim()
        .replace(/(\d)\s*[\u2013\u2014]\s*(?=\d)/g, "$1 to ")
        .replace(/\s*[\u2013\u2014]\s*/g, ", ")
        .replace(/[\u00a0\u202f]/g, " ")
        .replace(/\u2019/g, "'")
    : "";
export const FORMATTED = /[\n\r\t*_#`<>[\]{}|\\~!]|https?:|www\./i;

/** What's wrong with one piece of text, or nothing. */
function problem(text: string, facts: ReportFacts, may: Allowed): string | undefined {
  if (FORMATTED.test(text)) return "format";
  const plain = withoutNames(text, facts);
  // A label copied from the data, such as onTask.
  if (/\b[a-z]+[A-Z]\w*/.test(plain)) return "label";
  if (PRAISE.test(plain) || HEALTH.test(plain) || GUESS.test(plain)) return "wording";
  if (DAY.test(plain)) return "day";
  const due = new Set(facts.next.map((n) => weekday(n.due).toLowerCase()));
  for (const [day] of plain.matchAll(new RegExp(`\\b(?:${WEEKDAYS.join("|")})`, "gi")))
    if (!due.has(day.toLowerCase())) return "day";
  if (BEST_WORDS.test(plain)) {
    if (!facts.hours) return "hours";
    // "Your best hours were 5 to 6 PM" has to name the best ones.
    for (const [word, hours] of [
      ["best", facts.hours.best],
      ["(?:worst|least efficient)", facts.hours.worst],
    ] as const) {
      const said = new RegExp(`\\b${word} hours?\\b[^\\d.;]{0,16}(${RANGE})`, "i").exec(plain)?.[1];
      if (said && `${rangeOf(said)}` !== `${rangeOf(hoursText(hours))}`) return "hours";
    }
  }
  for (const sentence of text.split(/(?<=[.?])\s+(?=\p{Lu})/u)) {
    if (!numbersHold(withoutNames(sentence, facts), minutesFit(sentence, facts, may)))
      return "numbers";
    if (falselyToPlan(sentence, facts)) return "plan";
  }
  return undefined;
}

/** The model's text checked against what it was given, or the reason it can't be shown. */
export function checkWritten(
  value: unknown,
  facts: ReportFacts,
): { written: Written } | { refused: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return { refused: "shape" };
  const { summary, worked, today } = value as Record<string, unknown>;
  const [about, good] = [line(summary), line(worked)];
  if (!about || !good || !Array.isArray(today) || today.length < 2 || today.length > 3)
    return { refused: "shape" };
  const steps = today.map(line);
  if (steps.some((s) => !s)) return { refused: "shape" };
  if (about.length > SUMMARY_LIMIT || [good, ...steps].some((s) => s.length > LINE_LIMIT))
    return { refused: "length" };
  const may = allowed(facts);
  for (const text of [about, good, ...steps]) {
    const refused = problem(text, facts, may);
    if (refused) return { refused };
  }
  // Advice without a number of the student's own could be for anyone.
  if (steps.some((s) => !/\d/.test(withDigits(withoutNames(s, facts)))))
    return { refused: "advice" };
  return { written: { summary: about, worked: good, today: steps } };
}

/** A writer reached over HTTP. Null means there's nothing to show, whatever the reason. */
export function httpReportAsker(send: typeof fetch, url: string): ReportAsker {
  return async (facts) => {
    try {
      const response = await send(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(facts),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) return null;
      const reply = (await response.json()) as { report?: unknown } | null;
      const checked = checkWritten(reply?.report, facts);
      return "written" in checked ? checked.written : null;
    } catch {
      return null;
    }
  };
}
