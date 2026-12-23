import { expect, test } from "bun:test";
import { SHAPE } from "./shape.ts";
import { resting, softBeat, wings } from "./wings.ts";

const beat = Array.from({ length: 61 }, (_, i) => softBeat(i / 60).slice(SHAPE.shapes));
const NAMES = ["tips", "lift", "sway", "fan", "trail", "apart", "swing"];

test("the air moves the wingtips, tail and legs through a beat", () => {
  for (const name of ["tips", "lift", "trail"]) {
    const all = beat.map((air) => air[NAMES.indexOf(name)]!);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.2);
  }
});

test("a beat ends where it began, and never jumps on the way", () => {
  NAMES.forEach((_, k) => {
    expect(beat[60]![k]!).toBeCloseTo(beat[0]![k]!, 5);
    for (let i = 1; i < beat.length; i++)
      expect(Math.abs(beat[i]![k]! - beat[i - 1]![k]!)).toBeLessThan(0.08);
  });
});

const [FOLD, STAND, PIN] = [7, 8, 13].map((k) => SHAPE.shapes + k) as [number, number, number];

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
