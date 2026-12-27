import { gripOf } from "./foot.ts";
import { SHAPE } from "./shape.ts";

type Vec = readonly [number, number, number];

const { body: BODY, seam: SEAM, wing: WING, feet: FEET, triangles: SIZES } = SHAPE;
/** The points in the file that fly: the body, then the right wing. The left wing is worked out from the right. */
const STORED = BODY + WING;
const LEFT = STORED;
const FIRST_FOOT = STORED + WING;
export const POINTS = FIRST_FOOT + FEET;
/** The shapes that make up the flight. The one after them bends a foot into the logo. */
const FLIGHT = SHAPE.shapes - 1;
/** How many of the shapes are stored in two bytes. The rest are small enough for one. */
const BIG = 3;

/** What the head turns on, what the tail turns on, the middle of what a breath fills, and the hips. */
const NECK = [0, 0.4, 0.37] as const;
const RUMP = [0, -0.2, 0.3] as const;
const CHEST = [0, 0.2, 0.39] as const;
const HIP = [0.235, 0.27] as const;
/** A wing folds around this line, which runs down the middle of the hawk. */
const SHOULDER = 0.33;
/** How much further back a perched hawk's legs are. */
const LEGS_BACK = 0.09;

const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Model {
  /** Every point of the hawk as it was modeled, with its wings held out. */
  rest: Float32Array;
  triangles: Uint16Array;
  /** How far each point faces up on that model, which the colors go by. */
  up: Int8Array;
  /** For each point, whether it's leg, wing or sole. */
  kind: Uint8Array;
  leg: Uint8Array;
  /** What each shape of the flight adds to the body and the right wing. */
  moves: Float32Array;
  /** The right wing, folded. */
  folded: Float32Array;
  /** What bends the feet into the logo. */
  logo: Float32Array;
}

/** Reads hawk.mesh. */
export function readModel(file: ArrayBuffer): Model {
  let at = 0;
  const next = (bytes: number) => (at += bytes) - bytes;
  const words = (n: number) => new Int16Array(file, next(n * 2), n);
  const order = (n: number) => new Uint16Array(file, next(n * 6), n * 3);
  // Places are parts of 2.
  const places = (n: number) => Float32Array.from(words(n * 3), (v) => (v / 32767) * 2);
  const [own, folded, big, feet, logo] = [
    places(STORED),
    places(WING),
    words(STORED * 3 * BIG),
    places(FEET),
    places(FEET),
  ];
  const [body, wing, foot] = [order(SIZES.body), order(SIZES.wing), order(SIZES.feet)];
  const small = new Int8Array(file, next(STORED * 3 * (FLIGHT - BIG)), STORED * 3 * (FLIGHT - BIG));
  const [tone, sole, leg] = [
    new Int8Array(file, next(STORED), STORED),
    new Uint8Array(file, next(FEET), FEET),
    new Uint8Array(file, next(FEET), FEET),
  ];

  const moves = new Float32Array(STORED * 3 * FLIGHT);
  big.forEach((v, i) => (moves[i] = v / 32767));
  small.forEach((v, i) => (moves[big.length + i] = v / 127));

  const rest = new Float32Array(POINTS * 3);
  rest.set(own);
  mirrorWing(rest);
  leg.forEach((n, i) => {
    // The thighs are wider at the top, where they come out of the belly.
    const side = n ? -1 : 1;
    const wide = 1 + 2.6 * ease(0.165, 0.25, feet[i * 3 + 2]!);
    feet[i * 3] = 0.0755 * side + (feet[i * 3]! - 0.0755 * side) * wide;
    feet[i * 3 + 1] = 0.2405 + (feet[i * 3 + 1]! - 0.2405) * wide;
  });
  rest.set(feet, FIRST_FOOT * 3);

  const up = new Int8Array(POINTS).fill(-127);
  up.set(tone);
  up.set(tone.subarray(BODY), LEFT);
  const kind = new Uint8Array(POINTS * 3);
  for (let i = BODY; i < FIRST_FOOT; i++) kind[i * 3 + 1] = 255;
  for (let i = 0; i < FEET; i++) {
    kind[(FIRST_FOOT + i) * 3] = 255;
    kind[(FIRST_FOOT + i) * 3 + 2] = sole[i]!;
  }

  // The left wing joins the body at the points across from the right wing's, and winds the other way.
  const across = (i: number) => (i < SEAM ? i + SEAM : i + WING);
  const triangles = new Uint16Array(body.length + wing.length * 2 + foot.length);
  triangles.set(body);
  triangles.set(wing, body.length);
  for (let t = 0; t < wing.length; t += 3)
    triangles.set(
      [across(wing[t]!), across(wing[t + 2]!), across(wing[t + 1]!)],
      body.length + wing.length + t,
    );
  triangles.set(
    foot.map((i) => i + FIRST_FOOT),
    body.length + wing.length * 2,
  );
  return { rest, triangles, up, kind, leg, moves, folded, logo };
}

function mirrorWing(at: Float32Array) {
  for (let i = BODY * 3, j = LEFT * 3; i < STORED * 3; i += 3, j += 3) {
    at[j] = -at[i]!;
    at[j + 1] = at[i + 1]!;
    at[j + 2] = at[i + 2]!;
  }
}

function normalsOf(at: Float32Array, triangles: Uint16Array, out: Float32Array) {
  out.fill(0);
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t]! * 3;
    const b = triangles[t + 1]! * 3;
    const c = triangles[t + 2]! * 3;
    const ux = at[b]! - at[a]!;
    const uy = at[b + 1]! - at[a + 1]!;
    const uz = at[b + 2]! - at[a + 2]!;
    const vx = at[c]! - at[a]!;
    const vy = at[c + 1]! - at[a + 1]!;
    const vz = at[c + 2]! - at[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    out[a]! += nx;
    out[a + 1]! += ny;
    out[a + 2]! += nz;
    out[b]! += nx;
    out[b + 1]! += ny;
    out[b + 2]! += nz;
    out[c]! += nx;
    out[c + 1]! += ny;
    out[c + 2]! += nz;
  }
}

/** Where every point of the hawk is at one moment. */
export class Body {
  readonly at = new Float32Array(POINTS * 3);
  readonly normals = new Float32Array(POINTS * 3);
  /** Which points of the feet are talon, once it's on a perch. */
  readonly talon = new Uint8Array(POINTS);
  /** How far the wings are folded, how upright it is, how far its feet have changed for the perch. */
  fold = 0;
  stand = 0;
  grip = 0;
  /** How far the camera has come to where it sees a landing from, and how firmly the feet hold their place. */
  view = 0;
  pin = 0;
  /** Between its feet, where they meet the perch. */
  toes: Vec = [0, 0, 0];

  /** For each point of the body: how far it's the flank, the rump, the tail's width, the tail and the head. */
  private parts = new Float32Array(BODY * 5);
  /** The folded wing around the shoulder line: how far out each point is, and at what angle. */
  private around = new Float32Array(WING * 2);
  /** How far each point of the feet swings with its leg. The rest of the thigh stays with the belly. */
  private swing = new Float32Array(FEET);
  private toe: ReturnType<typeof gripOf>;
  private ground: number[] = [];

  constructor(readonly model: Model) {
    const { rest, folded, leg } = model;
    for (let i = 0; i < BODY; i++) {
      const [x, y, z] = [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!];
      const out = Math.abs(x);
      const low = ease(0.46, 0.38, z);
      this.parts.set(
        [
          0.05 * ease(-0.26, -0.12, y) * ease(0.46, 0.38, y) * ease(0.05, 0.1, out) * low,
          Math.sign(x) *
            0.012 *
            ease(0.1, -0.05, y) *
            ease(-0.27, -0.14, y) *
            ease(0.475, 0.42, z) *
            ease(0.03, 0.1, out),
          0.65 * ease(-0.12, -0.5, y),
          ease(-0.15, -0.6, y),
          ease(0.27, 0.6, y),
        ],
        i * 5,
      );
    }
    for (let i = 0; i < WING; i++) {
      const [x, y] = [folded[i * 3]!, folded[i * 3 + 1]! - SHOULDER];
      this.around[i * 2] = Math.hypot(x, y);
      this.around[i * 2 + 1] = Math.atan2(y, x);
    }
    const feet = rest.subarray(FIRST_FOOT * 3);
    const own = model.triangles.subarray((SIZES.body + SIZES.wing * 2) * 3);
    this.toe = gripOf(
      feet,
      leg,
      own.map((i) => i - FIRST_FOOT),
    );
    for (let i = 0; i < FEET; i++) {
      const z = feet[i * 3 + 2]!;
      this.swing[i] = ease(0.255, 0.2, z);
      this.talon[FIRST_FOOT + i] = this.toe.talon[i * 2]!;
      if (z < 0.09) this.ground.push(FIRST_FOOT + i);
    }
  }

  /** Puts every point in its place. `shape` is from wings.ts, which has the order. */
  pose(shape: readonly number[]) {
    const [
      lift = 0,
      sway = 0,
      fan = 0,
      trail = 0,
      apart = 0,
      swing = 0,
      fold = 0,
      stand = 0,
      look = 0,
      nod = 0,
      breath = 0,
      view = 0,
      pin = 0,
    ] = shape.slice(SHAPE.shapes);
    this.fold = fold;
    this.stand = stand;
    this.view = view;
    this.pin = pin;
    this.grip = Math.min(1, view * 1.25);

    const { at } = this;
    const { rest, moves } = this.model;
    const count = STORED * 3;
    for (let i = 0; i < count; i++) at[i] = rest[i]!;
    for (let k = 0; k < FLIGHT; k++) {
      const share = shape[k]!;
      const from = k * count;
      if (share) for (let i = 0; i < count; i++) at[i]! += moves[from + i]! * share;
    }
    if (fold) this.foldWing(fold);
    if (fold || lift || sway || fan || look || nod) this.moveBody(lift, sway, fan, look, nod);
    if (breath)
      for (let i = 0; i < count; i++) at[i]! += (at[i]! - CHEST[(i % 3) as 0 | 1 | 2]) * breath;
    mirrorWing(at);
    this.moveLegs(shape, trail, apart, swing);
    normalsOf(at, this.model.triangles, this.normals);
  }

  /** Closes the right wing onto the side of the body, around the shoulder. */
  private foldWing(fold: number) {
    const { at, around } = this;
    const { folded } = this.model;
    const [turn, close, sink] = [ease(0, 1, fold), ease(0, 0.8, fold), ease(0.05, 1, fold)];
    for (let i = 0; i < WING; i++) {
      const p = (BODY + i) * 3;
      if (fold < 1) {
        const [x, y] = [at[p]!, at[p + 1]! - SHOULDER];
        const [far, angle] = [Math.hypot(x, y), Math.atan2(y, x)];
        const r = far + (around[i * 2]! - far) * close;
        const a = angle + (around[i * 2 + 1]! - angle) * turn;
        at[p] = r * Math.cos(a);
        at[p + 1] = SHOULDER + r * Math.sin(a);
        at[p + 2]! += (folded[i * 3 + 2]! - at[p + 2]!) * sink;
      } else for (let c = 0; c < 3; c++) at[p + c] = folded[i * 3 + c]!;
    }
  }

  /** The sides draw in under folded wings, the tail closes and lifts, and the head turns. */
  private moveBody(lift: number, sway: number, fan: number, look: number, nod: number) {
    const { at, parts, fold } = this;
    for (let i = 0; i < BODY; i++) {
      const p = i * 3;
      const flank = parts[i * 5]!;
      const rump = parts[i * 5 + 1]!;
      const spread = parts[i * 5 + 2]!;
      const tail = parts[i * 5 + 3]!;
      const head = parts[i * 5 + 4]!;
      let x = (at[p]! * (1 - flank * fold) - rump * fold) * (1 + spread * fan);
      let y = at[p + 1]!;
      let z = at[p + 2]!;
      if (tail) {
        const [c, s] = [Math.cos(lift * tail), -Math.sin(lift * tail)];
        const [dy, dz] = [y - RUMP[1], z - RUMP[2]];
        y = RUMP[1] + dy * c - dz * s;
        z = RUMP[2] + dy * s + dz * c;
        x -= (y - RUMP[1]) * Math.sin(sway * tail);
      }
      if (head) {
        // The neck bends all the way along, so the head turns without a crease.
        const [c, s] = [Math.cos(nod * head), Math.sin(nod * head)];
        const [dy, dz] = [y - NECK[1], z - NECK[2]];
        const along = dy * c - dz * s;
        z = NECK[2] + dy * s + dz * c;
        const [c2, s2] = [Math.cos(look * head), Math.sin(look * head)];
        y = NECK[1] + x * s2 + along * c2;
        x = x * c2 - along * s2;
      }
      at[p] = x;
      at[p + 1] = y;
      at[p + 2] = z;
    }
  }

  private moveLegs(shape: readonly number[], trail: number, apart: number, sway: number) {
    const { at, grip } = this;
    const { rest, logo, leg } = this.model;
    const bend = shape[FLIGHT]!;
    let rise = 0;
    for (let k = 0; k < FLIGHT; k++) rise += SHAPE.hips[k]! * shape[k]!;
    const back = LEGS_BACK * grip;
    const hip = HIP[0] - back;
    for (let i = 0; i < FEET; i++) {
      const p = (FIRST_FOOT + i) * 3;
      const j = i * 3;
      const t = this.swing[i]!;
      const x = rest[p]! + logo[j]! * bend + this.toe.shift[j]! * grip;
      const y = rest[p + 1]! + logo[j + 1]! * bend + this.toe.shift[j + 1]! * grip - back * t - hip;
      const z = rest[p + 2]! + logo[j + 2]! * bend + this.toe.shift[j + 2]! * grip - HIP[1];
      const angle = (trail + (leg[i] ? -apart : apart)) * t;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      at[p] = x + z * Math.sin(sway * t);
      at[p + 1] = hip + y * c + z * s;
      at[p + 2] = HIP[1] - y * s + z * c + rise;
    }
    const sum = [0, 0, 0];
    for (const i of this.ground) for (let c = 0; c < 3; c++) sum[c]! += at[i * 3 + c]!;
    this.toes = sum.map((v) => v / this.ground.length) as unknown as Vec;
  }
}
