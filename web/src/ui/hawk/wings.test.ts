import { expect, test } from "bun:test";
import { SHAPE } from "./shape.ts";
import { resting, wings } from "./wings.ts";

test("the flight loops without a jump", () => {
  const all = SHAPE.flight;
  const step = (i: number) =>
    Math.hypot(...all[(i + 1) % all.length]!.map((v, k) => v - all[i]![k]!));
  const steps = all.map((_, i) => step(i));
  // The step back to the start is no larger than the others.
  expect(steps.at(-1)!).toBeLessThan(Math.max(...steps.slice(0, -1)));
});

const [FOLD, STAND, PIN] = [6, 7, 12].map((k) => SHAPE.shapes + k) as [number, number, number];

test("a hawk flies, lands, rests and takes off without a jump", () => {
  let last: number[] | undefined;
  const run = (from: number, to: number) => {
    let shape: number[] = [];
    for (let t = from; t <= to; t += 16) {
      shape = wings.at(t);
      const { x, y } = wings.sway();
      expect([...shape, x, y].every(Number.isFinite)).toBe(true);
      // Nothing snaps: no number moves by much from one frame to the next.
      shape.forEach((v, k) => expect(Math.abs(v - (last?.[k] ?? v))).toBeLessThan(0.2));
      last = shape;
    }
    return shape;
  };
  const flying = run(0, 3000);
  expect(flying[FOLD] ?? 0).toBe(0);
  wings.land(4300, 3000);
  expect(run(3000, 4300)[PIN]).toBeGreaterThan(0.99);
  const landed = run(4300, 8000);
  expect(landed[FOLD]).toBe(1);
  expect(landed[STAND]).toBeCloseTo(resting()[STAND]!, 1);
  // It never sits quite still.
  expect(wings.at(8016)).not.toEqual(landed);
  wings.fly(8016);
  const away = run(8016, 9000);
  expect(away[FOLD] ?? 0).toBe(0);
  expect(away[PIN] ?? 0).toBe(0);
});

test("a hawk that's landing carries on when it's told to land by later", () => {
  wings.land(12000, 10000);
  wings.landBy(12500);
  wings.at(11990);
  expect(wings.at(12000)[PIN]).toBe(1);
});
