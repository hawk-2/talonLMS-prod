import { expect, test } from "bun:test";
import { PLUMAGE } from "./painter.ts";
import { SHAPE } from "./shape.ts";

const mesh = await Bun.file(
  new URL("../../../public/hawk/hawk.mesh", import.meta.url),
).arrayBuffer();
const file = new DataView(mesh);
const START = SHAPE.shapes * 23 * 9 * 4;

/** The middle and both edges of the feathers on the body, along their length. */
function plumage(): number[][] {
  const points: number[][] = [];
  for (let i = 0; i < SHAPE.feathers; i++) {
    const at = START + i * 40;
    const [bone, kind] = [file.getUint8(at + 24) / 8, file.getUint8(at + 27)];
    // Not the tail, the head, the wings or the legs.
    if (kind === 2 || bone > 1.5) continue;
    const [root, bend, tip, side] = [0, 6, 12, 18].map((from) =>
      [0, 2, 4].map((k) => (file.getInt16(at + from + k, true) / 32767) * 2),
    );
    for (let v = 0; v <= 1; v += 0.125)
      for (const u of [-0.6, 0, 0.6])
        points.push(
          root!.map(
            (r, k) =>
              r * (1 - v) ** 2 + bend![k]! * 2 * v * (1 - v) + tip![k]! * v * v + side![k]! * u,
          ),
        );
  }
  return points;
}

test("the folded wing's outline follows the body in the mesh", () => {
  const points = plumage();
  const at = (c: readonly number[], y: number) => c.reduce((sum, v, i) => sum + v * y ** i, 0);
  for (let y = -0.05; y < 0.4; y += 0.05) {
    const near = points.filter((p) => Math.abs(p[1]! - y) < 0.025);
    const most = (values: number[]) =>
      values.sort((a, b) => a - b)[Math.floor(values.length * 0.98)]!;
    const wide = most(near.map((p) => Math.abs(p[0]!)));
    const top = most(near.map((p) => p[2]!));
    expect(Math.abs(at(PLUMAGE.wide, y) - wide)).toBeLessThan(0.01);
    expect(Math.abs(at(PLUMAGE.middle, y) + at(PLUMAGE.high, y) - top)).toBeLessThan(0.01);
  }
});
