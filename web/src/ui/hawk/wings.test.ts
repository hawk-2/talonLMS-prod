import { expect, test } from "bun:test";
import { SHAPE } from "./shape.ts";
import { softBeat } from "./wings.ts";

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
