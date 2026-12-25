// What's due next, in the few words Home has room for.
import type { Assignment, TestDate } from "../core/records/index.ts";
import { clock, localValue } from "./time.ts";

const DAY = 86_400_000;

/** A school day as a student says it: today, tomorrow, Thursday, or Jan 5. */
export function dayName(date: string, now: Date): string {
  const at = Date.parse(`${date}T12:00:00Z`);
  const away = Math.round((at - Date.parse(`${localValue(now).slice(0, 10)}T12:00:00Z`)) / DAY);
  if (away === 0) return "today";
  if (away === 1) return "tomorrow";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    ...(away > 1 && away < 7
      ? { weekday: "long" as const }
      : { month: "short" as const, day: "numeric" as const }),
  }).format(new Date(at));
}

export interface Due {
  title: string;
  note: string;
  /** Late work, then the work for the next day that has any. */
  rows: { work: Assignment; when: string }[];
}

/** `work` is what's still open, soonest first. */
export function dueNext(work: Assignment[], tests: TestDate[], now: Date): Due {
  const day = (a: Assignment) => localValue(new Date(a.dueAt)).slice(0, 10);
  const late = work.filter((a) => Date.parse(a.dueAt) < now.getTime());
  const ahead = work.filter((a) => !late.includes(a));
  const next = ahead.filter((a) => day(a) === day(ahead[0]!));
  const after = ahead.slice(next.length);
  const name = (a: Assignment) => dayName(day(a), now);
  const on = (when: string) => (/^to/.test(when) ? when : `on ${when}`);
  const test = tests
    .filter((t) => t.confirmed || !t.guess)
    .map((t) => ({ ...t, when: dayName(t.date, now) }))
    .find((t) => t.when === "today" || t.when === "tomorrow");
  const more = after.length
    ? `${after.length} more ${after.every((a) => day(a) === day(after[0]!)) ? on(name(after[0]!)) : "after that"}`
    : "";
  return {
    title: next.length
      ? `${next.length} due ${name(next[0]!)}`
      : late.length
        ? `${late.length} late`
        : "Nothing due",
    note: [
      next.length && late.length ? `${late.length} late` : "",
      test ? `${test.course} ${test.kind ?? "test"} ${test.when}` : more,
    ]
      .filter(Boolean)
      .join(" · "),
    rows: [
      ...late.map((a) => ({ work: a, when: "Late" })),
      ...next.map((a) => ({ work: a, when: clock(a.dueAt) })),
    ],
  };
}
