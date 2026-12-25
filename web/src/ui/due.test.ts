import { expect, test } from "bun:test";
import type { Assignment } from "../core/records/index.ts";
import { dayName, dueNext } from "./due.ts";

const now = new Date("2026-12-20T15:00:00-05:00");
const work = (id: string, dueAt: string): Assignment => ({
  id,
  title: id,
  course: "History",
  type: "Homework",
  dueAt: `${dueAt}:00-05:00`,
  instructions: "",
  schoolStatus: "open",
  source: "school",
});
const exam = { course: "Chemistry", sentence: "", where: "", confirmed: false };

test("days are named the way a student says them", () => {
  expect(dayName("2026-12-20", now)).toBe("today");
  expect(dayName("2026-12-21", now)).toBe("tomorrow");
  expect(dayName("2026-12-24", now)).toBe("Thursday");
  expect(dayName("2026-12-27", now)).toBe("Dec 27");
  // Late in the evening it's still the same day in New York.
  expect(dayName("2026-12-21", new Date("2026-12-20T23:30:00-05:00"))).toBe("tomorrow");
});

test("the next day with work leads, and the rest is a count", () => {
  const due = dueNext(
    [work("a", "2026-12-21T09:00"), work("b", "2026-12-21T13:00"), work("c", "2026-12-22T09:00")],
    [],
    now,
  );
  expect(due.title).toBe("2 due tomorrow");
  expect(due.note).toBe("1 more on Tuesday");
  expect(due.rows.map((r) => [r.work.id, r.when])).toEqual([
    ["a", "9:00 AM"],
    ["b", "1:00 PM"],
  ]);
});

test("work due over several later days isn't pinned to one of them", () => {
  const due = dueNext(
    [work("a", "2026-12-20T23:59"), work("b", "2026-12-21T09:00"), work("c", "2026-12-22T09:00")],
    [],
    now,
  );
  expect([due.title, due.note]).toEqual(["1 due today", "2 more after that"]);
});

test("late work comes first and is never called due", () => {
  const late = work("late", "2026-12-19T09:00");
  const due = dueNext([late, work("a", "2026-12-21T09:00")], [], now);
  expect([due.title, due.note]).toEqual(["1 due tomorrow", "1 late"]);
  expect(due.rows.map((r) => r.when)).toEqual(["Late", "9:00 AM"]);
  expect(dueNext([late], [], now).title).toBe("1 late");
});

test("a test shows the day before it, unless its date is a guess", () => {
  const tomorrow = { ...exam, date: "2026-12-21" };
  expect(dueNext([], [tomorrow], now)).toMatchObject({
    title: "Nothing due",
    note: "Chemistry test tomorrow",
  });
  expect(dueNext([], [{ ...tomorrow, guess: true }], now).note).toBe("");
  expect(dueNext([], [{ ...exam, date: "2026-12-24" }], now).note).toBe("");
});
