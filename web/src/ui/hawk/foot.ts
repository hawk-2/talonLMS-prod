/** Where the ankle is on the gliding hawk's right foot, and each toe's angle, length, and length with its talon out. */
const ANKLE = [0.076, 0.245] as const;
const TOES = [
  [1.35, 0.151, 0.168],
  [0.695, 0.136, 0.15],
  [2.1, 0.112, 0.13],
  [-1.8, 0.055, 0.1],
] as const;
/** The perch, and where along a toe its talon starts. */
const FLOOR = 0.066;
const TALON = 0.72;
/** Only what's below this is foot. Above it is leg. */
const TOP = 0.125;

const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * In the air a foot has the logo's plain shape. On a perch its toes are thinner and rounder and end in
 * talons. This gives how far each point moves for that, and which points are talon. `triangles` joins the points.
 */
export function gripOf(at: Float32Array, leg: Uint8Array, triangles: Uint16Array) {
  const shift = new Float32Array(at.length);
  /** How much of a toe each point is: 0 at the ankle, and 1 from a third of the way along. */
  const toe = new Float32Array(leg.length);
  const talon = new Uint8Array(leg.length * 2);
  for (const n of [0, 1]) {
    const side = n ? -1 : 1;
    // Each toe's points: how far along it they are, how far across, and how high.
    const toes = TOES.map(() => [] as { i: number; t: number; across: number; z: number }[]);
    leg.forEach((l, i) => {
      const z = at[i * 3 + 2]!;
      if (l !== n) return;
      if (z > TOP) {
        // The shin slims, and the thigh above it stays as wide as it was.
        const slim = 0.25 * ease(TOP, 0.15, z) * (1 - ease(0.15, 0.19, z));
        shift[i * 3] = (ANKLE[0] * side - at[i * 3]!) * slim;
        shift[i * 3 + 1] = (0.241 - at[i * 3 + 1]!) * slim;
        return;
      }
      const [x, y] = [at[i * 3]! * side - ANKLE[0], at[i * 3 + 1]! - ANKLE[1]];
      const along = TOES.map(([a]) => x * Math.cos(a) + y * Math.sin(a));
      const k = along.indexOf(Math.max(...along));
      const [a, long] = TOES[k]!;
      toes[k]!.push({ i, t: along[k]! / long, across: y * Math.cos(a) - x * Math.sin(a), z });
    });
    toes.forEach((points, k) => {
      const [a, , long] = TOES[k]!;
      for (const { i, t, across, z } of points) {
        const share = ease(0.1, 0.36, t);
        if (!share) continue;
        toe[i] = share;
        // Which way out from the middle of the old toe this point is. It stays that way on the new one.
        const near = points.filter((p) => Math.abs(p.t - t) < 0.09);
        const span = (of: (p: (typeof near)[0]) => number) => {
          const all = near.map(of);
          const [low, high] = [Math.min(...all), Math.max(...all)];
          return [(low + high) / 2, Math.max(0.002, (high - low) / 2)] as const;
        };
        const [mid, wide] = span((p) => p.across);
        const [level, high] = span((p) => p.z);
        const around = Math.atan2((z - level) / high, (across - mid) / wide);
        const s = Math.max(0, (Math.min(1, t * 1.05) - TALON) / (1 - TALON));
        const r = s
          ? 0.0068 * (1 - s) ** 0.85 + 0.0003
          : 0.0125 - 0.0045 * t + 0.0011 * Math.cos(t * 26);
        // A toe arches a little between its pads. A talon curves up, over and down to a point.
        const middle = s
          ? FLOOR + 0.0095 + 0.009 * Math.sin(Math.PI * s) - 0.009 * s * s
          : FLOOR + r + 0.006 * Math.sin((Math.PI * t) / TALON);
        const [along, over] = [Math.min(1, t) * long, r * Math.cos(around)];
        const goal = [
          (ANKLE[0] + along * Math.cos(a) - over * Math.sin(a)) * side,
          ANKLE[1] + along * Math.sin(a) + over * Math.cos(a),
          middle + r * Math.sin(around),
        ];
        goal.forEach((v, c) => (shift[i * 3 + c] = (v - at[i * 3 + c]!) * share));
        talon[i * 2] = s > 0 ? 255 : 0;
      }
    });
  }
  untangle(at, shift, toe, triangles);
  return { shift, talon };
}

/** Thin toes squeeze their points together until some cross. Each one moves toward its neighbors, which sorts them out. */
function untangle(
  at: Float32Array,
  shift: Float32Array,
  toe: Float32Array,
  triangles: Uint16Array,
) {
  const near = Array.from(toe, () => new Set<number>());
  triangles.forEach((i, k) => {
    const first = k - (k % 3);
    for (let j = first; j < first + 3; j++) if (j !== k) near[i]!.add(triangles[j]!);
  });
  for (let round = 0; round < 4; round++) {
    const from = shift.slice();
    toe.forEach((share, i) => {
      if (!share) return;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (const j of near[i]!) sum += at[j * 3 + c]! + from[j * 3 + c]!;
        const here = at[i * 3 + c]! + from[i * 3 + c]!;
        shift[i * 3 + c]! += (sum / near[i]!.size - here) * 0.6 * share;
      }
    });
  }
}
