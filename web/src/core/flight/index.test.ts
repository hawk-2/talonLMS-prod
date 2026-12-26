import { describe, expect, test } from "bun:test";
import type { Block, Flight } from "../records/index.ts";
import {
  act,
  checkPlan,
  confirm,
  createFlightState,
  currentBreak,
  minutesWorked,
  settle,
  timeLeft,
} from "./index.ts";
import type { Action, FlightState, Result } from "./index.ts";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 20, 16, minutes)).toISOString();
const clock = (minutes: number) => ({ now: () => new Date(at(minutes)) });
const block = (id: string, start: number, end: number, locked = false): Block => ({
  id,
  kind: "homework",
  assignmentId: id,
  start: at(start),
  end: at(end),
  locked,
  state: "planned",
});
const flight = (blocks: Block[]): Flight => ({
  roundId: "flight",
  stopTime: at(240),
  blocks,
  breaks: [],
});

describe("Flight", () => {
  test("moving an ended block preserves its work and snapshot and finds free time", () => {
    const initial = createFlightState(
      flight([block("a", 0, 20), block("b", 20, 40), block("lock", 50, 70, true)]),
      [{ id: "fixed", title: "Dinner", start: at(40), end: at(50) }],
      [],
      [],
      clock(0),
    );
    const confirmed = confirm(initial, clock(0)).state;
    const before = act(confirmed, { type: "tick" }, clock(25)).state;
    const result = act(before, { type: "move", blockId: "a", start: at(25) }, clock(25));
    expect(result.state.flight.blocks.find((b) => b.id === "a")?.state).toBe("moved");
    expect(result.state.flight.blocks.find((b) => b.movedFrom === "a")).toMatchObject({
      start: at(70),
      end: at(90),
      state: "planned",
    });
    expect(minutesWorked(result.state, "a")).toBe(20);
    expect(result.state.flight.confirmedPlan).toEqual(confirmed.flight.confirmedPlan);
    expect(result.state.flight.blocks.find((b) => b.id === "lock")?.start).toBe(at(50));
    expect(
      checkPlan(result.state.flight, [], [], result.state.fixedEvents).filter(
        (p) => p.kind === "overlap" || p.kind === "fixed-event",
      ),
    ).toEqual([]);
    expect(result.undo).toEqual(before);
  });
  test("a block can start early, and later blocks keep their times", () => {
    const f = flight([block("a", 30, 50), block("b", 50, 70)]);
    const dinner = [{ id: "fixed", title: "Dinner", start: at(0), end: at(25) }];
    const initial = confirm(createFlightState(f, dinner, [], [], clock(0)), clock(0)).state;
    const { state } = act(initial, { type: "start", blockId: "a" }, clock(10));
    expect(state.flight.blocks.map((b) => [b.id, b.start, b.end, b.state])).toEqual([
      ["a", at(10), at(30), "running"],
      ["b", at(50), at(70), "planned"],
    ]);
    const later = act(state, { type: "tick" }, clock(20)).state;
    expect(minutesWorked(later, "a")).toBe(10);
    expect(() => act(later, { type: "start", blockId: "b" }, clock(20))).toThrow("Finish");
  });
  test("a device whose clock runs behind can still change the Flight", () => {
    const f = flight([block("a", 30, 50)]);
    const phone = confirm(createFlightState(f, [], [], [], clock(10)), clock(10)).state;
    const { state } = act(phone, { type: "start", blockId: "a" }, clock(9));
    expect(state.flight.blocks[0]).toMatchObject({ start: at(10), end: at(30), state: "running" });
    expect(state.accountedAt).toBe(at(10));
    const late = act(state, { type: "done", blockId: "a" }, clock(20)).state;
    expect(minutesWorked(late, "a")).toBe(10);
  });
  test("work started early pauses for the next fixed event", () => {
    const practice = [{ id: "fixed", title: "Practice", start: at(20), end: at(40) }];
    const f = flight([block("a", 50, 80)]);
    const initial = createFlightState(f, practice, [], [], clock(0));
    const { state } = act(initial, { type: "start", blockId: "a" }, clock(10));
    expect(state.flight.blocks.map((b) => [b.start, b.end, b.state])).toEqual([
      [at(10), at(20), "running"],
      [at(40), at(60), "planned"],
    ]);
  });
  test("changing the next block moves other work around it, but not fixed events", () => {
    const dinner = [{ id: "fixed", title: "Dinner", start: at(100), end: at(120) }];
    const f = flight([block("a", 30, 50), block("b", 50, 70)]);
    const initial = createFlightState(f, dinner, [], [], clock(0));
    const { state } = act(
      initial,
      { type: "adjust", blockId: "a", start: at(35), minutes: 30 },
      clock(0),
    );
    expect(state.flight.blocks.map((b) => [b.id, b.start, b.end])).toEqual([
      ["a", at(35), at(65)],
      ["b", at(65), at(85)],
    ]);
    const onto = (start: number, minutes: number) => () =>
      act(initial, { type: "adjust", blockId: "a", start: at(start), minutes }, clock(0));
    expect(onto(90, 30)).toThrow("Dinner");
    expect(onto(230, 30)).toThrow("end of your Flight");
  });
  test("moving an ended block reports time that cannot fit", () => {
    const f = { ...flight([block("a", 0, 20), block("lock", 20, 45, true)]), stopTime: at(50) };
    const result = act(
      createFlightState(f, [], [], [], clock(0)),
      { type: "move", blockId: "a", start: at(20) },
      clock(20),
    );
    expect(result.state.deferred.reduce((sum, d) => sum + d.minutes, 0)).toBe(15);
    expect(result.state.flight.blocks.find((b) => b.movedFrom === "a")?.start).toBe(at(45));
    expect(checkPlan(result.state.flight, [], [], []).filter((p) => p.kind === "overlap")).toEqual(
      [],
    );
  });
  test("confirmation warns about deadlines and short estimates, but rejects overlaps", () => {
    const f = flight([block("a", 0, 30)]);
    const assignment = {
      id: "a",
      title: "A",
      course: "C",
      type: "work",
      dueAt: at(20),
      instructions: "",
      schoolStatus: "",
      source: "own" as const,
    };
    const state = createFlightState(
      f,
      [],
      [assignment],
      [{ assignmentId: "a", guessMinutes: 45, guessSetAt: at(0), finalMinutes: 45 }],
      clock(0),
    );
    const result = confirm(state, clock(0));
    expect(result.confirmed).toBe(true);
    expect(result.problems.map((p) => p.kind)).toEqual(["deadline", "underplanned"]);
    result.state.flight.blocks[0]!.start = at(10);
    expect(result.state.flight.confirmedPlan!.blocks[0]!.start).toBe(at(0));
    expect(
      confirm(
        createFlightState(flight([block("a", 0, 30), block("b", 20, 40)]), [], [], [], clock(0)),
        clock(0),
      ).confirmed,
    ).toBe(false);
  });
  test("sleeping through a boundary accounts work and never marks done", () => {
    const state = createFlightState(
      flight([block("a", 0, 30), block("b", 40, 60)]),
      [],
      [],
      [],
      clock(0),
    );
    const result = act(state, { type: "tick" }, clock(50)).state;
    expect(result.flight.blocks.map((b) => b.state)).toEqual(["unconfirmed", "running"]);
    expect(minutesWorked(result, "a")).toBe(40);
    expect(minutesWorked(result, "b")).toBe(10);
  });
  test("a report keeps only the planned time of a block nobody marked done", () => {
    const state = createFlightState(
      flight([block("a", 0, 5), block("b", 90, 120)]),
      [],
      [],
      [],
      clock(0),
    );
    const late = act(state, { type: "tick" }, clock(60)).state;
    expect(minutesWorked(settle(late), "a")).toBe(5);
    expect(minutesWorked(late, "a")).toBe(60);
    // Saying it's done keeps the time it ran over.
    const done = act(late, { type: "done", blockId: "a" }, clock(60)).state;
    expect(minutesWorked(settle(done), "a")).toBe(60);
  });
  test("a block marked done after the Flight is over keeps only the time up to its end", () => {
    const state = createFlightState(
      flight([block("a", 0, 20), block("b", 20, 50)]),
      [],
      [],
      [],
      clock(0),
    );
    const early = act(state, { type: "tick" }, clock(30)).state;
    const morning = act(early, { type: "tick" }, clock(600)).state;
    expect(minutesWorked(morning, "b")).toBe(220);
    const done = act(morning, { type: "done", blockId: "b" }, clock(600)).state;
    expect(minutesWorked(done, "b")).toBe(30);
    expect(done.intervals.filter((i) => i.blockId === "b").at(-1)!.end).toBe(at(50));
    expect(minutesWorked(done, "a")).toBe(20);
  });
  test("go back reattributes time and keeps the later block's full duration", () => {
    const state = createFlightState(
      flight([block("a", 0, 30), block("b", 30, 60)]),
      [],
      [],
      [],
      clock(0),
    );
    const result = act(state, { type: "go-back", blockId: "a", minutes: 10 }, clock(35));
    expect(minutesWorked(result.state, "a")).toBe(35);
    expect(minutesWorked(result.state, "b")).toBe(0);
    expect(result.state.flight.blocks.find((b) => b.id === "b")!.start).toBe(at(45));
    expect(result.undo).toEqual(state);
  });
  test("an observed break removes its minutes and shifts later work", () => {
    const state = createFlightState(
      flight([block("a", 0, 30), block("b", 30, 60)]),
      [],
      [],
      [],
      clock(0),
    );
    const result = act(
      state,
      { type: "break", id: "rest", start: at(5), minutes: 10, kind: "unplanned" },
      clock(20),
    );
    expect(minutesWorked(result.state, "a")).toBe(10);
    expect(result.state.flight.blocks[1]!.start).toBe(at(40));
    expect(result.state.breaks[0]!.kind).toBe("unplanned");
    expect(result.undo).toEqual(state);
  });
  test("a break can begin immediately and does not count as work", () => {
    const state = createFlightState(
      flight([block("a", 0, 30), block("b", 30, 60)]),
      [],
      [],
      [],
      clock(0),
    );
    const paused = act(
      state,
      { type: "break", id: "rest", start: at(10), minutes: 10, kind: "unplanned" },
      clock(10),
    ).state;
    const resumed = act(paused, { type: "tick" }, clock(20)).state;
    expect(minutesWorked(resumed, "a")).toBe(10);
    expect(resumed.flight.blocks[1]!.start).toBe(at(40));
  });
  test("time spent on other work counts for that work, and no block moves", () => {
    const initial = createFlightState(
      flight([block("a", 0, 40), block("b", 40, 60)]),
      [],
      [],
      [],
      clock(0),
    );
    const before = act(initial, { type: "tick" }, clock(12)).state;
    const credit = { type: "credit", from: "a", to: "b", start: at(5), minutes: 10 } as const;
    const { state, changes } = act(before, credit, clock(20));
    expect([minutesWorked(state, "a"), minutesWorked(state, "b")]).toEqual([10, 10]);
    expect(changes).toContainEqual({ kind: "credited", blockId: "b", minutes: 10, detail: "a" });
    expect(state.flight.blocks.map((b) => [b.start, b.end])).toEqual([
      [at(0), at(40)],
      [at(40), at(60)],
    ]);
    // The same visit can't be counted twice.
    const again = act(state, credit, clock(20)).state;
    expect(minutesWorked(again, "b")).toBe(10);
    // Readjusting afterwards gives the first block its minutes back.
    const longer = act(state, { type: "more", blockId: "a", minutes: 10 }, clock(20)).state;
    expect(longer.flight.blocks[0]!.end).toBe(at(50));
    expect(longer.flight.blocks[1]!.start).toBe(at(50));
  });
  test("extensions continue after fixed events and locked blocks", () => {
    const state = createFlightState(
      flight([block("a", 0, 20), block("b", 20, 40), block("lock", 60, 80, true)]),
      [{ id: "dinner", title: "Dinner", start: at(45), end: at(55) }],
      [],
      [],
      clock(0),
    );
    const result = act(state, { type: "more", blockId: "a", minutes: 40 }, clock(20));
    expect(result.state.deferred).toEqual([]);
    expect(result.state.flight.blocks.find((b) => b.movedFrom === "a")?.end).toBeDefined();
    expect(
      checkPlan(result.state.flight, [], [], result.state.fixedEvents).filter(
        (p) => p.kind === "overlap" || p.kind === "fixed-event",
      ),
    ).toEqual([]);
    expect(result.state.flight.blocks.find((b) => b.id === "lock")!.start).toBe(at(60));
  });
  test("extension minutes that cannot fit are reported", () => {
    const f = { ...flight([block("a", 0, 20)]), stopTime: at(50) };
    const state = createFlightState(
      f,
      [{ id: "fixed", title: "Event", start: at(30), end: at(50) }],
      [],
      [],
      clock(0),
    );
    const result = act(state, { type: "more", blockId: "a", minutes: 20 }, clock(20));
    expect(result.state.flight.blocks[0]!.end).toBe(at(30));
    expect(result.state.deferred.reduce((sum, entry) => sum + entry.minutes, 0)).toBe(10);
    expect(result.changes.find((change) => change.kind === "deferred")?.minutes).toBe(10);
  });
  test("fragmented time is used before a remainder is deferred", () => {
    const review: Block = {
      ...block("review", 10, 20),
      kind: "review",
      assignmentId: undefined,
      topic: "Chemistry",
    };
    const f = {
      ...flight([block("a", 0, 10), review, block("lock", 50, 60, true)]),
      stopTime: at(70),
    };
    const state = createFlightState(
      f,
      [{ id: "fixed", title: "Event", start: at(30), end: at(40) }],
      [],
      [],
      clock(0),
    );
    const result = act(state, { type: "resize-review", blockId: "review", minutes: 50 }, clock(0));
    const pieces = result.state.flight.blocks.filter(
      (b) => b.id === "review" || b.movedFrom === "review",
    );
    expect(
      pieces.reduce((sum, b) => sum + (Date.parse(b.end) - Date.parse(b.start)) / 60000, 0),
    ).toBe(40);
    expect(result.state.deferred.find((d) => d.block.id === "review")?.minutes).toBe(10);
    expect(
      checkPlan(result.state.flight, [], [], result.state.fixedEvents).filter(
        (p) => p.kind === "overlap" || p.kind === "fixed-event",
      ),
    ).toEqual([]);
  });
  describe("ending a break early", () => {
    const rest = (minutes: number): Action => ({
      type: "break",
      id: "rest",
      start: at(10),
      minutes,
      kind: "unplanned",
    });
    const evening = () =>
      act(
        createFlightState(
          flight([block("a", 0, 30), block("b", 30, 60), block("late", 100, 130)]),
          [{ id: "dinner", title: "Dinner", start: at(70), end: at(80) }],
          [],
          [],
          clock(0),
        ),
        { type: "tick" },
        clock(10),
      ).state;
    test("gives the same evening as a break that was always that short", () => {
      for (const [planned, used] of [
        [30, 5],
        [90, 5],
        [200, 12],
      ] as const) {
        const start = evening();
        let paused = act(start, rest(planned), clock(10)).state;
        for (let now = 11; now < 10 + used; now += 3)
          paused = act(paused, { type: "tick" }, clock(now)).state;
        const back = act(paused, { type: "end-break" }, clock(10 + used)).state;
        const short = act(start, rest(used), clock(10)).state;
        expect(back).toEqual(act(short, { type: "tick" }, clock(10 + used)).state);
        expect(timeLeft(back, "a", clock(10 + used))).toBe(20);
        expect(back.flight.breaks[0]!.actualEnd).toBe(at(10 + used));
        expect(back.beforeBreak).toBeUndefined();
      }
    });
    test("never puts a later block before the time the student gave it", () => {
      const paused = act(evening(), rest(90), clock(10)).state;
      const back = act(paused, { type: "end-break" }, clock(15)).state;
      const starts = Object.fromEntries(back.flight.blocks.map((b) => [b.id, b.start]));
      expect(starts).toMatchObject({ b: at(35), late: at(100) });
      expect(checkPlan(back.flight, [], [], back.fixedEvents)).toEqual([]);
    });
    test("leaves later blocks alone when the plan changed during the break", () => {
      let state = act(evening(), rest(30), clock(10)).state;
      state = act(state, { type: "move", blockId: "late", start: at(120) }, clock(12)).state;
      const planned = state.flight.blocks.filter((b) => b.state === "planned");
      state = act(state, { type: "end-break" }, clock(15)).state;
      expect(state.flight.blocks.filter((b) => b.state === "planned")).toEqual(planned);
      expect(timeLeft(state, "a", clock(15))).toBe(20);
      expect(state.breaks[0]!.end).toBe(at(15));
      expect(state.flight.breaks[0]!.actualEnd).toBe(at(15));
    });
    test("a break ended the moment it began never happened", () => {
      const start = evening();
      const paused = act(start, rest(30), clock(10)).state;
      expect(act(paused, { type: "end-break" }, clock(10)).state).toEqual(start);
    });
    test("lets the next block start when the interrupted one is already done", () => {
      let state = act(evening(), rest(30), clock(10)).state;
      state = act(state, { type: "done", blockId: "a" }, clock(12)).state;
      const start = { type: "start", blockId: "b" } as const;
      expect(() => act(state, start, clock(15))).toThrow("break isn't over");
      state = act(state, { type: "end-break" }, clock(15)).state;
      state = act(state, start, clock(15)).state;
      expect(state.flight.blocks.find((b) => b.id === "b")!.state).toBe("running");
    });
    test("needs a break to end", () => {
      expect(() => act(evening(), { type: "end-break" }, clock(12))).toThrow("not on a break");
    });
  });
  test("a past break removes work from every crossed block and preserves the remainder", () => {
    const state = createFlightState(
      flight([block("a", 0, 30), block("b", 30, 60), block("c", 60, 90)]),
      [],
      [],
      [],
      clock(0),
    );
    const result = act(
      state,
      { type: "break", id: "late", start: at(20), minutes: 25, kind: "unplanned" },
      clock(50),
    );
    expect(minutesWorked(result.state, "a")).toBe(20);
    expect(minutesWorked(result.state, "b")).toBe(5);
    const restored = result.state.flight.blocks.find((b) => b.movedFrom === "a")!;
    expect((Date.parse(restored.end) - Date.parse(restored.start)) / 60000).toBe(10);
    expect(result.state.flight.blocks.find((b) => b.id === "b")!.end).toBe(at(75));
    expect(result.state.flight.blocks.find((b) => b.id === "c")!.start).toBe(at(85));
    expect(result.undo).toEqual(state);
  });
  test("a break reported after its block ended can reopen the remaining work", () => {
    const state = createFlightState(flight([block("a", 0, 30)]), [], [], [], clock(0));
    const result = act(
      state,
      { type: "break", id: "late", start: at(20), minutes: 15, kind: "unplanned" },
      clock(40),
    );
    expect(minutesWorked(result.state, "a")).toBe(25);
    expect(result.state.flight.blocks[0]!.start).toBe(at(40));
    expect(result.state.flight.blocks[0]!.end).toBe(at(45));
  });
  test("going back during a locked block leaves it in place and schedules the extra work", () => {
    const state = createFlightState(
      flight([block("a", 0, 20), block("lock", 20, 40, true)]),
      [],
      [],
      [],
      clock(0),
    );
    const result = act(state, { type: "go-back", blockId: "a", minutes: 10 }, clock(25));
    const continuation = result.state.flight.blocks.find((b) => b.movedFrom === "a")!;
    expect(continuation.start).toBe(at(40));
    expect(continuation.end).toBe(at(50));
    expect(result.state.flight.blocks.find((b) => b.id === "lock")?.start).toBe(at(20));
    expect(minutesWorked(result.state, "a")).toBe(25);
  });
  test("a break discovered after completion reports the affected minutes", () => {
    const original = createFlightState(flight([block("a", 0, 30)]), [], [], [], clock(0));
    const done = act(original, { type: "done", blockId: "a" }, clock(30)).state;
    const result = act(
      done,
      { type: "break", id: "late", start: at(20), minutes: 5, kind: "unplanned" },
      clock(35),
    );
    expect(result.state.flight.blocks[0]!.state).toBe("done");
    expect(minutesWorked(result.state, "a")).toBe(25);
    const restored = result.state.flight.blocks.find((b) => b.movedFrom === "a")!;
    expect((Date.parse(restored.end) - Date.parse(restored.start)) / 60000).toBe(5);
  });
  test("mixed action sequences preserve scheduling invariants", () => {
    const coverage = new Set<string>();
    const total = (s: FlightState) =>
      s.flight.blocks.reduce((n, b) => n + (Date.parse(b.end) - Date.parse(b.start)) / 60000, 0) +
      s.deferred.reduce((n, d) => n + d.minutes, 0);
    for (let seed = 1; seed <= 24; seed++) {
      let random = seed;
      const next = (max: number) => {
        random = (random * 1664525 + 1013904223) >>> 0;
        return random % max;
      };
      let now = 0;
      const initial = () =>
        createFlightState(
          flight([
            block("a", 0, 2),
            block("b", 2, 40),
            block("c", 40, 60),
            block("lock", 65, 80, true),
            block("d", 110, 130),
          ]),
          [{ id: "fixed", title: "Event", start: at(90), end: at(110) }],
          [],
          [],
          clock(0),
        );
      let state = initial();
      let previous: FlightState | undefined;
      for (let step = 0; step < 300; step++) {
        try {
          const kind = next(11);
          if (kind === 1 || kind === 5) now += 1;
          const advanced = act(state, { type: "tick" }, clock(now));
          state = advanced.state;
          const running = state.flight.blocks.find((b) => b.state === "running" && !b.locked);
          const planned = state.flight.blocks.filter((b) => b.state === "planned" && !b.locked);
          const prior =
            running &&
            state.flight.blocks
              .filter(
                (b) =>
                  b.state === "unconfirmed" &&
                  !b.locked &&
                  Date.parse(b.end) <= Date.parse(running.start),
              )
              .sort((a, b) => Date.parse(b.end) - Date.parse(a.end))[0];
          let action: Action | undefined;
          let result: Result | undefined;
          if (kind === 0) {
            result = confirm(state, clock(now));
            coverage.add("confirm");
          } else if (kind === 1) {
            action = { type: "tick" };
            coverage.add("start");
          } else if (kind === 2 && running) {
            action = { type: "done", blockId: running.id };
            coverage.add("done");
          } else if (kind === 3 && running) {
            action = { type: "more", blockId: running.id, minutes: 1 + next(25) };
            coverage.add("more");
          } else if ((kind === 4 || kind === 9) && planned.length) {
            action = {
              type: "move",
              blockId: planned[next(planned.length)]!.id,
              start: at(now + next(160)),
            };
            coverage.add(kind === 4 ? "move" : "typed move");
          } else if (kind === 5 && currentBreak(state, Date.parse(at(now)))) {
            action = { type: "end-break" };
            coverage.add("end break");
          } else if (kind === 5) {
            action = { type: "tick" };
            coverage.add("no answer");
          } else if (kind === 6 && prior && running) {
            action = { type: "go-back", blockId: prior.id, minutes: 1 + next(15) };
            coverage.add("go back");
          } else if ((kind === 7 || kind === 8) && running) {
            const start =
              kind === 7
                ? now
                : Math.max((Date.parse(running.start) - Date.parse(at(0))) / 60000, now - 3);
            const end = kind === 7 ? start + 3 : now;
            if (
              end > start &&
              !state.breaks.some(
                (b) =>
                  Date.parse(b.start) < Date.parse(at(end)) &&
                  Date.parse(b.end) > Date.parse(at(start)),
              )
            ) {
              action = {
                type: "break",
                id: `${seed}-${step}`,
                start: at(start),
                minutes: end - start,
                kind: "unplanned",
              };
              coverage.add(kind === 7 ? "break" : "readjust");
            }
          } else if (kind === 10 && previous) {
            state = previous;
            previous = undefined;
            coverage.add("undo");
          }
          if (action) result = act(state, action, clock(now));
          if (result) {
            const before = total(state),
              after = total(result.state);
            if (after < before - 1e-8) {
              const reported = result.changes
                .filter((c) => ["resumed", "removed", "resized", "break-ended"].includes(c.kind))
                .reduce((sum, c) => sum + (c.minutes ?? 0), 0);
              if (reported + 1e-8 < before - after)
                throw new Error(
                  JSON.stringify({
                    action,
                    before,
                    after,
                    reported,
                    changes: result.changes,
                    blocks: state.flight.blocks,
                    intervals: state.intervals,
                    breaks: state.breaks,
                  }),
                );
            }
            previous = result.undo;
            state = result.state;
          }
          expect(
            checkPlan(state.flight, [], [], state.fixedEvents).filter(
              (p) => p.kind === "overlap" || p.kind === "fixed-event",
            ),
          ).toEqual([]);
          expect(state.flight.blocks.find((b) => b.id === "lock")!.start).toBe(at(65));
          expect(state.flight.blocks.find((b) => b.id === "lock")!.end).toBe(at(80));
          expect(state.fixedEvents[0]!.start).toBe(at(90));
          expect(state.fixedEvents[0]!.end).toBe(at(110));
        } catch (error) {
          throw new Error(`seed ${seed}, step ${step}, clock ${now}: ${String(error)}`, {
            cause: error,
          });
        }
      }
    }
    expect([...coverage].sort()).toEqual(
      [
        "break",
        "confirm",
        "done",
        "end break",
        "go back",
        "more",
        "move",
        "no answer",
        "readjust",
        "start",
        "typed move",
        "undo",
      ].sort(),
    );
  });
});
