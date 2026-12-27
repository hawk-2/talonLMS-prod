import { expect, test } from "bun:test";
import { Body, POINTS, readModel } from "./body.ts";
import { SHAPE } from "./shape.ts";
import { gliding, resting } from "./wings.ts";

const file = await Bun.file(
  new URL("../../../public/hawk/hawk.mesh", import.meta.url),
).arrayBuffer();
const model = readModel(file);
const LEFT = SHAPE.body + SHAPE.wing;
const FEET = LEFT + SHAPE.wing;
const posed = (shape: number[]) => {
  const body = new Body(model);
  body.pose(shape);
  return body;
};

test("the file is the size shape.ts says, and every triangle has its points", () => {
  expect(file.byteLength).toBe(SHAPE.bytes);
  expect(Math.max(...model.triangles)).toBeLessThan(POINTS);
});

test("the body and wings are one closed surface, facing out", () => {
  const { body, wing } = SHAPE.triangles;
  const flying = model.triangles.subarray(0, (body + wing * 2) * 3);
  const edges = new Set<string>();
  for (let t = 0; t < flying.length; t += 3)
    for (let k = 0; k < 3; k++) edges.add(`${flying[t + k]} ${flying[t + ((k + 1) % 3)]}`);
  // Each edge is used once in each direction.
  expect(edges.size).toBe(flying.length);
  for (const edge of edges) expect(edges.has(edge.split(" ").reverse().join(" "))).toBe(true);
  let volume = 0;
  const p = model.rest;
  for (let t = 0; t < flying.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => flying[t + k]! * 3) as [number, number, number];
    volume +=
      p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) +
      p[a + 1]! * (p[b + 2]! * p[c]! - p[b]! * p[c + 2]!) +
      p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
  }
  expect(volume).toBeGreaterThan(0);
});

test("folded wings lie along the body and mirror each other", () => {
  const { at } = posed(resting());
  for (let i = 0; i < SHAPE.wing; i++) {
    const [right, left] = [(SHAPE.body + i) * 3, (LEFT + i) * 3];
    expect(at[left]!).toBeCloseTo(-at[right]!, 6);
    expect(Math.abs(at[right]!)).toBeLessThan(0.25);
  }
});

test("every moment of the flight and the landing is a real place", () => {
  for (const shape of [gliding(), resting(), [...SHAPE.bend]]) {
    const body = posed(shape);
    expect(body.at.every(Number.isFinite)).toBe(true);
    expect(body.normals.every(Number.isFinite)).toBe(true);
  }
});

test("a hawk on its perch stands on level feet", () => {
  const { at, stand } = posed(resting());
  // The whole hawk leans, and its feet are turned back by as much.
  const [, my, mz] = SHAPE.middle as [number, number, number];
  const heights = [0, 1].map((n) => {
    let low = Infinity;
    for (let i = 0; i < SHAPE.feet; i++) {
      if (model.leg[i] !== n) continue;
      const [y, z] = [at[(FEET + i) * 3 + 1]! - my, at[(FEET + i) * 3 + 2]! - mz];
      low = Math.min(low, y * Math.sin(stand) + z * Math.cos(stand));
    }
    return low;
  });
  expect(Math.abs(heights[0]! - heights[1]!)).toBeLessThan(0.01);
});

test("the wing's feathers are laid out from the body to its tip", () => {
  expect(SHAPE.reach).toHaveLength(41);
  for (const length of SHAPE.reach) expect(length).toBeGreaterThan(0.3);
  expect(SHAPE.chord).toHaveLength(34);
  for (let i = 0; i < SHAPE.chord.length; i += 2)
    expect(SHAPE.chord[i]!).toBeGreaterThan(SHAPE.chord[i + 1]!);
});
