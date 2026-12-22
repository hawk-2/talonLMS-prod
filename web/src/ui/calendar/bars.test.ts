import { expect, test } from "bun:test";
import { barHeight, positionAt, positionOf, stopsUpTo } from "./bars.ts";

test("only lengths that fit get a bar", () => {
  expect(stopsUpTo(240)).toHaveLength(20);
  expect(stopsUpTo(80).at(-1)).toBe(75);
  expect(stopsUpTo(0)).toEqual([5]);
});
test("a length between two bars sits between them", () => {
  const stops = stopsUpTo(240);
  expect(positionOf(20, stops)).toBe(3);
  expect(positionOf(65, stops)).toBeCloseTo(11 + 1 / 3);
  expect(positionOf(300, stops)).toBe(19);
});
test("a pointer picks the bar under it and stays inside the row", () => {
  expect(Math.round(positionAt(55, 0, 200, 20))).toBe(5);
  expect(positionAt(-50, 0, 200, 20)).toBe(0);
  expect(positionAt(900, 0, 200, 20)).toBe(19);
});
test("the nearest bar is the tallest", () => {
  expect(barHeight(4, 4)).toBe(1);
  expect(barHeight(5, 4)).toBeGreaterThan(barHeight(6, 4));
});
