import { describe, expect, test } from "bun:test";
import { burnoutRisks } from "../burnout/index.ts";
import type { Assignment, Block, FixedEvent } from "../records/index.ts";
import { act, checkPlan, createFlightState, minutesWorked, type FlightState } from "./index.ts";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 20, 16, minutes)).toISOString();
const clock = (minutes: number) => ({ now: () => new Date(at(minutes)) });
const block = (id: string, start: number, end: number, extra: Partial<Block> = {}): Block => ({
  id,
  kind: "homework",
  assignmentId: id,
  start: at(start),
  end: at(end),
  locked: false,
  state: "planned",
  ...extra,
});
const event = (start: number, end: number): FixedEvent => ({
  id: `event-${start}`,
  title: "Practice",
  start: at(start),
  end: at(end),
});
const due = (id: string, minutes: number) => ({ id, dueAt: at(minutes) }) as Assignment;

/** An evening under way: `now` minutes in, with everything up to then accounted for. */
function evening(
  blocks: Block[],
  now: number,
  {
    events = [],
    work = [],
    stop = 480,
  }: { events?: FixedEvent[]; work?: Assignment[]; stop?: number } = {},
): FlightState {
  const flight = { roundId: "f", stopTime: at(stop), blocks, breaks: [] };
  return act(createFlightState(flight, events, work, [], clock(0)), { type: "tick" }, clock(now))
    .state;
}
const minutes = (time: string) => (Date.parse(time) - Date.parse(at(0))) / 60_000;
const times = (state: FlightState) =>
  Object.fromEntries(state.flight.blocks.map((b) => [b.id, [minutes(b.start), minutes(b.end)]]));
const longest = (state: FlightState) =>
  burnoutRisks(state.flight.blocks, [], [], () => 20).filter((r) => r.kind === "long-stretch");

describe("arranging the rest of the evening", () => {
  test("adds a break where more time would make a stretch too long", () => {
    const start = evening([block("a", 0, 40), block("b", 40, 80), block("c", 80, 110)], 10);
    const more = { type: "more", blockId: "a", minutes: 15 } as const;
    expect(times(act(start, more, clock(10)).state)).toEqual({
      a: [10, 55],
      b: [55, 95],
      c: [95, 125],
    });
    const { state } = act(start, more, clock(10), true);
    expect(longest(state)).toEqual([]);
    // One break is enough, and it's 10 minutes.
    expect(times(state).c![1]).toBe(135);
  });

  test("a stretch counts the work already done tonight", () => {
    const start = evening([block("a", 0, 60), block("b", 60, 90), block("c", 90, 110)], 65);
    const { state } = act(start, { type: "more", blockId: "b", minutes: 5 }, clock(65), true);
    expect(times(state).c).toEqual([105, 125]);
  });

  test("leaves a short evening exactly as the simpler rules do", () => {
    const start = evening([block("a", 0, 20), block("b", 20, 50), block("c", 120, 150)], 5);
    for (const action of [
      { type: "more", blockId: "a", minutes: 10 },
      { type: "break", id: "x", start: at(5), minutes: 10, kind: "unplanned" },
    ] as const)
      expect(times(act(start, action, clock(5), true).state)).toEqual(
        times(act(start, action, clock(5)).state),
      );
  });

  test("a shorter block fills the time before practice when the next one no longer fits", () => {
    const start = evening([block("a", 0, 30), block("b", 30, 90), block("c", 150, 180)], 5, {
      events: [event(90, 150)],
    });
    const { state } = act(start, { type: "more", blockId: "a", minutes: 20 }, clock(5), true);
    expect(times(state)).toMatchObject({ c: [50, 80], b: [150, 210] });

    const both = evening([block("a", 0, 30), block("b", 30, 80), block("c", 80, 90)], 5, {
      events: [event(90, 150)],
    });
    const swapped = act(both, { type: "more", blockId: "a", minutes: 20 }, clock(5), true).state;
    expect(times(swapped)).toMatchObject({ c: [50, 60], b: [150, 200] });
  });

  test("work that was on time stays on time, even without a break", () => {
    const start = evening([block("a", 0, 60), block("b", 60, 90), block("c", 90, 120)], 5, {
      work: [due("c", 130)],
    });
    const { state } = act(start, { type: "more", blockId: "a", minutes: 10 }, clock(5), true);
    expect(times(state).c![1]).toBeLessThanOrEqual(130);
    expect(state.deferred).toEqual([]);
  });

  test("moving a block later gives its old time to the work it pushed out", () => {
    const start = evening([block("a", 0, 20), block("b", 30, 75), block("c", 75, 120)], 5);
    const { state } = act(
      start,
      { type: "adjust", blockId: "b", start: at(75), minutes: 45 },
      clock(5),
      true,
    );
    expect(times(state)).toMatchObject({ b: [75, 120], c: [30, 75] });
  });

  test("time the student left free stays free", () => {
    const start = evening([block("a", 0, 20), block("b", 30, 60), block("c", 180, 210)], 5);
    const { state } = act(
      start,
      { type: "adjust", blockId: "b", start: at(240), minutes: 30 },
      clock(5),
      true,
    );
    expect(times(state).c).toEqual([180, 210]);
    const onto = act(
      start,
      { type: "adjust", blockId: "b", start: at(170), minutes: 30 },
      clock(5),
      true,
    );
    expect(times(onto.state).c![0]).toBeGreaterThanOrEqual(30);
    expect([30, 200]).toContain(times(onto.state).c![0]!);
  });

  test("the rest of a block that's already late doesn't wait behind everything else", () => {
    const start = evening([block("a", 0, 30), block("b", 90, 120), block("c", 150, 180)], 5, {
      events: [event(30, 90)],
      work: [due("a", 60)],
    });
    const { state } = act(start, { type: "more", blockId: "a", minutes: 20 }, clock(5), true);
    expect(times(state)).toMatchObject({ "a~1": [90, 110], b: [110, 140], c: [150, 180] });
  });

  test("what can't fit whole is still split and reported by the simpler rules", () => {
    const start = evening([block("a", 0, 60), block("b", 60, 120)], 5, { stop: 130 });
    const action = { type: "more", blockId: "a", minutes: 30 } as const;
    expect(act(start, action, clock(5), true).state).toEqual(act(start, action, clock(5)).state);
  });

  test("ending a break early arranges the evening the same way again", () => {
    const start = evening([block("a", 0, 60), block("b", 60, 120)], 10);
    const pause = {
      type: "break",
      id: "x",
      start: at(10),
      minutes: 30,
      kind: "unplanned",
    } as const;
    const paused = act(start, pause, clock(10), true).state;
    const early = act(paused, { type: "end-break" }, clock(12)).state;
    const short = act(start, { ...pause, minutes: 2 }, clock(10), true).state;
    expect(times(early)).toEqual(times(short));
    expect(times(early).b).toEqual([72, 132]);
  });

  test("ten blocks take well under a second", () => {
    const blocks = Array.from({ length: 10 }, (_, i) => block(`b${i}`, i * 40, i * 40 + 35));
    const start = evening(blocks, 5, { stop: 900, events: [event(400, 460)] });
    const began = performance.now();
    act(start, { type: "more", blockId: "b0", minutes: 25 }, clock(5), true);
    expect(performance.now() - began).toBeLessThan(1000);
  });

  test("no evening loses minutes, overlaps, or gets later work than the simpler rules give", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let arranged = 0;
    for (let round = 0; round < 400; round++) {
      const blocks: Block[] = [];
      const events: FixedEvent[] = [];
      let t = 0;
      for (let i = 0; i < 3 + random(4); i++) {
        const length = 10 + random(12) * 5;
        blocks.push(block(`b${i}`, t, t + length, { locked: i > 0 && random(8) === 0 }));
        t += length + random(3) * 10;
        if (random(4) === 0) {
          events.push(event(t, t + 45));
          t += 45;
        }
      }
      const work = blocks.filter(() => random(3) === 0).map((b) => due(b.id, minutes(b.end) + 30));
      const start = evening(blocks, 5, { events, work, stop: t + random(3) * 60 });
      const pick = blocks[1 + random(blocks.length - 1)]!;
      const action = (
        [
          { type: "more", blockId: "b0", minutes: 5 + random(40) },
          { type: "break", id: "x", start: at(5), minutes: 5 + random(30), kind: "unplanned" },
          { type: "adjust", blockId: pick.id, start: at(random(t)), minutes: 20 },
        ] as const
      )[random(3)]!;
      let plain: FlightState, state: FlightState;
      try {
        plain = act(start, action, clock(5)).state;
      } catch {
        expect(() => act(start, action, clock(5), true)).toThrow();
        continue;
      }
      state = act(start, action, clock(5), true).state;
      const total = (s: FlightState) =>
        s.flight.blocks.reduce((n, b) => n + minutes(b.end) - minutes(b.start), 0) +
        s.deferred.reduce((n, d) => n + d.minutes, 0);
      expect(total(state)).toBeCloseTo(total(plain), 6);
      const missed = (s: FlightState) => s.deferred.reduce((n, d) => n + d.minutes, 0);
      expect(missed(state)).toBeLessThanOrEqual(missed(plain) + 1e-6);
      expect(minutesWorked(state, "b0")).toBe(minutesWorked(plain, "b0"));
      const locked = (s: FlightState) => s.flight.blocks.filter((b) => b.locked);
      expect(locked(state)).toEqual(locked(plain));
      const clashes = (s: FlightState) =>
        checkPlan(s.flight, [], [], s.fixedEvents).filter((p) => p.kind !== "underplanned").length;
      expect(clashes(state)).toBeLessThanOrEqual(clashes(plain));
      const late = (s: FlightState) =>
        s.flight.blocks.reduce((n, b) => {
          const by = work.find((a) => a.id === b.assignmentId)?.dueAt;
          return b.state === "planned" && b.id !== pick.id && by
            ? n + Math.max(0, minutes(b.end) - minutes(by))
            : n;
        }, 0);
      expect(late(state)).toBeLessThanOrEqual(late(plain) + 1e-6);
      if (JSON.stringify(times(state)) !== JSON.stringify(times(plain))) arranged++;
    }
    expect(arranged).toBeGreaterThan(50);
  });
});
