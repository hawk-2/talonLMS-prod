import { expect, test } from "bun:test";
import { Body, POINTS, readModel } from "./body.ts";
import { SHAPE } from "./shape.ts";
import { gliding, resting, wings } from "./wings.ts";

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

type Point = [number, number, number];
const less = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** Whether the line from `p` to `q` goes through a triangle. */
function through(p: Point, q: Point, [a, b, c]: Point[]): boolean {
  const [way, one, two] = [less(q, p), less(b!, a!), less(c!, a!)];
  const h = cross(way, two);
  const size = dot(one, h);
  if (Math.abs(size) < 1e-12) return false;
  const s = less(p, a!);
  const k = cross(s, one);
  const [u, v, t] = [dot(s, h) / size, dot(way, k) / size, dot(two, k) / size];
  const [low, high] = [1e-4, 1 - 1e-4];
  return u > low && v > low && u + v < high && t > low && t < high;
}
/** How many pairs of triangles go through each other. The thighs come out of the belly, so those don't count. */
function clipped(at: Float32Array): number {
  const { triangles } = model;
  const { body, wing } = SHAPE.triangles;
  const count = triangles.length / 3;
  const leg = (t: number) => t >= body + wing * 2;
  const corners = Array.from({ length: count }, (_, t) =>
    [0, 1, 2].map((k) => {
      const i = triangles[t * 3 + k]! * 3;
      return [at[i]!, at[i + 1]!, at[i + 2]!] as Point;
    }),
  );
  const ends = corners.map((points) =>
    [0, 1, 2].map((c) => {
      const all = points.map((p) => p[c]!);
      return [Math.min(...all), Math.max(...all)] as const;
    }),
  );
  // Only triangles that share a small cube of space can touch.
  const cubes = new Map<number, number[]>();
  ends.forEach((box, t) => {
    const [x, y, z] = box.map(([a, b]) => [Math.floor(a / 0.03), Math.floor(b / 0.03)] as const);
    for (let i = x![0]; i <= x![1]; i++)
      for (let j = y![0]; j <= y![1]; j++)
        for (let k = z![0]; k <= z![1]; k++) {
          const key = ((i + 200) * 400 + j + 200) * 400 + k + 200;
          const cube = cubes.get(key);
          if (cube) cube.push(t);
          else cubes.set(key, [t]);
        }
  });
  const found = new Set<number>();
  for (const cube of cubes.values())
    for (const t of cube)
      for (const u of cube) {
        if (u <= t || (leg(u) && t < body)) continue;
        const [one, two] = [ends[t]!, ends[u]!];
        if (one.some(([low, high], c) => low > two[c]![1] || two[c]![0] > high)) continue;
        const own = triangles.subarray(t * 3, t * 3 + 3);
        if (triangles.subarray(u * 3, u * 3 + 3).some((i) => own.includes(i))) continue;
        const [a, b] = [corners[t]!, corners[u]!];
        for (let k = 0; k < 3; k++)
          if (through(a[k]!, a[(k + 1) % 3]!, b) || through(b[k]!, b[(k + 1) % 3]!, a))
            found.add(t * count + u);
      }
  return found.size;
}

test("the hawk never goes through itself, flying, landing, on its perch or taking off", () => {
  const body = new Body(model);
  const bad: string[] = [];
  const look = (name: string, shape: number[]) => {
    body.pose(shape);
    const pairs = clipped(body.at);
    if (pairs) bad.push(`${name}: ${pairs}`);
  };
  SHAPE.flight.forEach((shape, i) => i % 3 === 0 && look(`flight ${i}`, [...shape]));
  wings.fly(20000);
  for (let t = 20000; t < 28000; t += 40) wings.at(t);
  const land = 30000;
  wings.land(land, 28000);
  for (let t = 28000; t < land + 14000; t += 20) {
    const shape = wings.at(t);
    const since = t - land;
    // The landing closely, then its glances and its shrug.
    if (since > -700 && since % (since < 700 ? 60 : 700) === 0) look(`landing ${since}`, shape);
    if (since > 9000 && since < 9900 && since % 100 === 0) look(`shrug ${since}`, shape);
  }
  wings.fly(land + 14000);
  for (let t = 0; t < 420; t += 30) look(`take-off ${t}`, wings.at(land + 14000 + t));
  expect(bad).toEqual([]);
}, 30000);
