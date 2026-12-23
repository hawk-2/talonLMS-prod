import { expect, test } from "bun:test";
import { emptyState, type State } from "../records/index.ts";
import { findPatterns } from "./index.ts";

const zone = "America/New_York";
const now = new Date("2026-12-22T12:00:00-05:00");
const at = (day: number, time: string) => `2026-12-${day}T${time}:00-05:00`;
const course = (id: string, name: string) => ({
  id,
  title: `${name} homework`,
  course: name,
  type: "Homework",
  dueAt: at(23, "08:00"),
  instructions: "",
  schoolStatus: "To do",
  source: "own" as const,
});

/** Three evenings: swim, a wandering hour of Calculus, then a steady hour of History. */
function evenings(days = [14, 15, 16], away = 24): State {
  return {
    ...emptyState(),
    assignments: [course("c", "Calculus"), course("h", "History")],
    fixedEvents: days.map((d) => ({
      id: `swim-${d}`,
      title: "Swim practice",
      start: at(d, "15:00"),
      end: at(d, "16:45"),
    })),
    flights: days.map((d) => ({
      roundId: `night-${d}`,
      stopTime: at(d, "22:00"),
      confirmedAt: at(d, "15:00"),
      blocks: [
        ["c", "17:00", "18:00"],
        ["h", "19:00", "20:00"],
      ].map(([id, start, end]) => ({
        id: `${id}-${d}`,
        kind: "homework" as const,
        assignmentId: id!,
        start: at(d, start!),
        end: at(d, end!),
        locked: false,
        state: "done" as const,
      })),
      breaks: [
        {
          id: `b-${d}`,
          start: at(d, "17:10"),
          plannedMinutes: 0,
          actualEnd: at(d, `17:${10 + away}`),
        },
      ],
    })),
  };
}

test("finds the best and least efficient hours from the student's own evenings", () => {
  const p = findPatterns(evenings(), zone, now);
  expect(p.evenings).toBe(3);
  expect(p.best).toEqual({ from: 19, to: 20, focus: 1 });
  expect(p.worst).toEqual({ from: 17, to: 18, focus: 0.6 });
});

test("suggests against a class right after the event it went badly after", () => {
  expect(findPatterns(evenings(), zone, now).tips).toEqual([
    { kind: "after-event", event: "Swim practice", course: "Calculus" },
    { kind: "move-class", course: "Calculus", to: { from: 19, to: 20, focus: 1 } },
  ]);
});

test("keeps work after midnight with the evening before it", () => {
  const late = evenings();
  for (const [i, f] of late.flights.entries()) {
    const h = f.blocks[1]!;
    h.start = `2026-12-${15 + i}T00:00:00-05:00`;
    h.end = `2026-12-${15 + i}T01:00:00-05:00`;
  }
  const p = findPatterns(late, zone, now);
  expect(p.evenings).toBe(3);
  expect(p.best).toEqual({ from: 24, to: 25, focus: 1 });
  expect(p.hours.map((h) => h.hour)).toEqual([17, 24]);
});

test("says nothing after one evening, or when the hours went about the same", () => {
  const one = findPatterns(evenings([14]), zone, now);
  expect([one.hours, one.best, one.worst, one.tips]).toEqual([[], null, null, []]);
  const even = findPatterns(evenings([14, 15, 16], 3), zone, now);
  expect(even.hours).toHaveLength(2);
  expect([even.best, even.worst, even.tips]).toEqual([null, null, []]);
});

test("leaves out planned breaks, unfinished blocks and time still to come", () => {
  const planned = evenings();
  for (const f of planned.flights) f.breaks[0]!.plannedMinutes = 24;
  expect(findPatterns(planned, zone, now).worst).toBeNull();
  const open = evenings();
  for (const f of open.flights) for (const b of f.blocks) b.state = "unconfirmed";
  expect(findPatterns(open, zone, now).evenings).toBe(0);
  expect(findPatterns(evenings([23, 24]), zone, now).evenings).toBe(0);
  expect(findPatterns(emptyState(), zone, now).hours).toEqual([]);
});
