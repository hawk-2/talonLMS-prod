import { Body, readModel, type Model } from "./body.ts";
import type { Look } from "./looks.ts";
import { SHAPE } from "./shape.ts";

type Vec = readonly [number, number, number];
/** Three rows of a rotation. */
type Turn = readonly [Vec, Vec, Vec];

/**
 * Back, wings, their ends, belly, underside, its ends, outline, bill and tail. The feet stay gold: they're
 * the logo.
 */
const COLORS: Record<Look, string> = {
  redtail: "9a6a45 7d5235 4a2e20 f6e6c8 dcb98c 6e4630 2b1a13 fff3dc b5502f",
  snow: "f4f5f8 dfe2ea 8f97ad ffffff eef0f5 a9b1c4 3d455c ffe2a8 c9cfdd",
  slate: "7b9abb 5f80a5 2f4465 e6eef6 b9cbdd 4c6a8f 18233a f3f7fb 3f5c85",
  midnight: "5a69b8 434f9c 262e68 b9c1ea 8d98d8 38438a 151a40 e6e9fb d49a48",
  golden: "e0a03c c98325 7a4717 fdeab8 efc777 a8681e 3a2211 fff6da 9a5220",
  lagoon: "3fafa9 289692 135c5a d6f2ec 93d3cb 1f7874 0c3233 f0fbf8 dd7650",
  violet: "8c57d0 6a2bb3 461a7c c8b2ef b592e6 5f24a2 361a5f e6daf9 6a2bb3",
  rose: "d56a78 c04a5a 73263f ffe3dd f0aaa6 9a384b 3a142a fff0ec 8a2c4a",
};
const linear = (hex: string) => {
  const v = parseInt(hex, 16) / 255;
  return v > 0.04 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92;
};
const palettes = new Map<Look, Float32Array>();
function palette(look: Look): Float32Array {
  let found = palettes.get(look);
  if (!found) {
    found = new Float32Array(COLORS[look].match(/[\da-f]{2}/g)!.map(linear));
    palettes.set(look, found);
  }
  return found;
}

/** The outline is this thick on the model, and never thinner than this on the screen, in CSS pixels. */
const LINE = 0.008;
const THINNEST = 0.8;

const VERTEX = `#version 300 es
precision highp float;
uniform mat3 camera; uniform vec3 target; uniform float away; uniform mat3 tilt; uniform vec3 middle;
uniform vec4 lens; uniform float line;
in vec3 at; in vec3 normal; in vec3 rest; in float up; in vec3 kind; in float claw;
out vec3 spot; out float facing; out vec3 part; out float talon;
void main() {
  spot = rest; facing = up; part = kind; talon = claw;
  // The outline is the hawk again, a little larger, with only its far side showing. It's finer on the
  // feet, and gone where the thigh meets the belly.
  vec3 p = at + normal / max(length(normal), 1e-9) * line * mix(1.0, 0.4 * smoothstep(0.23, 0.19, rest.z), kind.x);
  vec3 seen = camera * (tilt * (p - middle) + middle - target);
  float depth = away - seen.z;
  // lens: focal length across and down, then the hawk's place, all as parts of the canvas.
  gl_Position = vec4(seen.xy * lens.xy + lens.zw * depth, depth - 2.0 * max(0.02, away - 2.6), depth);
}`;

/** Flat colors with no light on them. Where a point is on the model decides its color. */
const FRAGMENT = `#version 300 es
precision highp float;
uniform float reach[41]; uniform vec2 chord[17];
in vec3 spot; in float facing; in vec3 part; in float talon;
uniform vec3 colors[9]; uniform float line; uniform float fold; uniform float grip; uniform float shade;
uniform float shown; uniform float gold; uniform vec4 card; uniform float behind; uniform float corner;
out vec4 paint;
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * t * (t * (6.0 * t - 15.0) + 10.0); }
float cut(float at, float x) { float soft = max(fwidth(x), 1e-4) * 0.75; return smoothstep(at - soft, at + soft, x); }
const vec3 GOLD = vec3(0.888, 0.509, 0.147);
float any_(float a, float b) { return fract(sin(a * 12.9898 + b * 78.233) * 43758.5453); }

/** Where a point is on the feather that shows there. */
struct Feather {
  /** How far inside the feather's edge it is, on the model. Below 0 there's sky. */
  float inside;
  /** How far along it is, from 0 to 1, and how far across, from -1 to 1. */
  float along; float across;
  /** How wide it is, and a number of its own. */
  float wide; float self;
  /** 0 for a small feather, 1 for a long one of the wing, 2 for one of the tail. */
  float kind;
};

// A wing's long feathers hang straight back from the arm and fan out around the wrist. Rows of smaller ones
// lie over their roots.
Feather onWing(vec2 p) {
  p.x = abs(p.x);
  float n, far, wide;
  vec2 wrist = p - vec2(0.95, 0.50);
  if (wrist.x < 0.0) {
    n = max(0.0, (p.x - 0.10) / 0.085);
    far = 0.41 + 0.09 * p.x / 0.95 - p.y;
    wide = 0.0425;
  } else {
    n = 10.0 + clamp((degrees(atan(wrist.y, wrist.x)) + 90.0) / 8.2, 0.0, 9.999);
    far = length(wrist);
    wide = max(0.012, far * 0.0716);
  }
  int at = int(n * 2.0);
  float whole = mix(reach[at], reach[at + 1], fract(n * 2.0)), t = far / whole;
  for (int row = 0; row < 4; row++) {
    float end = row == 0 ? 0.11 : row == 1 ? 0.21 : row == 2 ? 0.33 : 0.50;
    float many = row == 3 ? 1.0 : 2.0, m = n * many + 0.5 * float(row & 1);
    float u = fract(m) * 2.0 - 1.0, left = end - 0.045 * u * u - t;
    if (left > 0.0) return Feather(min(left * whole, (1.0 - abs(u)) * wide / many + 0.35 * left * whole), 1.0 - left / 0.13, u, wide / many, any_(floor(m), float(row)), 0.0);
  }
  float u = fract(n) * 2.0 - 1.0, hand = smoothstep(10.0, 13.0, n);
  // The feathers at the wingtip narrow halfway along, which is what opens the gaps between them. A closing
  // wing slides them together.
  float open = 1.0 - smoothstep(0.0, 0.5, fold), half_ = 1.0 - open * (0.42 * hand + 0.05) * smoothstep(mix(0.86, 0.60, hand), mix(1.0, 0.82, hand), t);
  float side = (n > 19.0 && u > 0.0) || (n < 1.0 && u < 0.0) ? 1.0 : (half_ - abs(u)) * wide;
  float tip = (mix(1.2, 0.975 - mix(0.05, 0.13, hand) * pow(abs(u) / half_, 2.4), open) - t) * whole;
  // The feather next to the body ends at the wing's own edge.
  if (n < 1.0) tip = 1.0;
  // The front feather curves down to its tip.
  if (n > 19.0) {
    float past = max(0.0, far - 0.25);
    side = min(side, 0.08 - past * past - far * sin(atan(wrist.y, wrist.x) + 0.1396) + 1.0 - open);
    tip = 1.0;
  }
  return Feather(min(side, tip), t, u, wide, any_(floor(n), 9.0), 1.0);
}
// Where a point is on the wing: from the body to the tip, then from the front edge to the back.
vec2 across(vec2 p) {
  float s = clamp((abs(p.x) - 0.137) / 1.611, 0.0, 0.9999) * 16.0;
  vec2 edges = mix(chord[int(s)], chord[int(s) + 1], fract(s));
  return vec2(s / 16.0, clamp((edges.x - p.y) / max(edges.x - edges.y, 1e-3), 0.0, 0.9999));
}
// On a folded wing the long feathers lie side by side down to its tip, under rows of small ones.
Feather onFolded(vec2 p) {
  for (int row = 0; row < 6; row++) {
    float end = 0.07 + 0.062 * float(row) + 0.004 * float(row * row), many = row > 3 ? 5.0 : 7.0;
    float m = p.y * many + 0.5 * float(row & 1), u = fract(m) * 2.0 - 1.0, left = end - 0.04 * u * u - p.x;
    if (left > 0.0) return Feather(min(left * 0.8, (1.0 - abs(u)) * 0.1 / many + 0.3 * left), 1.0 - left / 0.1, u, 0.1 / many, any_(floor(m), float(row) + 20.0), 0.0);
  }
  float n = p.y * 8.0, u = fract(n) * 2.0 - 1.0;
  return Feather((1.0 - abs(u)) * 0.0125, p.x, u, 0.0125, any_(floor(n), 30.0), 1.0);
}
// The tail is twelve long feathers in a fan. Rows of small ones cover the body, each lying over the next.
Feather onBody(vec3 p) {
  float k = -17.0 * p.y - 30.0 * max(0.0, p.y - 0.3) * max(0.0, p.y - 0.3), row = floor(k), v = k - row;
  float around = atan(p.x, p.z - 0.36) / 6.28318 * 16.0;
  float u = fract(around + 0.5 * mod(row - 1.0, 2.0)) * 2.0 - 1.0;
  float over = 0.62 * (1.0 - u * u) - v, size = 1.0 / 17.0;
  if (over > 0.0) row -= 1.0;
  else u = fract(around + 0.5 * mod(row, 2.0)) * 2.0 - 1.0;
  if (row < 6.0) {
    float cell = floor(around + 0.5 * mod(row, 2.0)), wide = max(0.012, length(vec2(p.x, p.z - 0.36)) * 0.196);
    float edge = over > 0.0 ? over : 1.0 + 0.62 * (1.0 - u * u) - v;
    return Feather(edge * size * 0.8, 1.0 - clamp(edge, 0.0, 1.0), u, wide, any_(mod(cell, 16.0), row), 0.0);
  }
  vec2 q = vec2(p.x, -0.10 - p.y);
  float far = length(q), n = clamp(atan(q.x, max(q.y, 1e-3)) / 0.0815 + 6.0, 0.0, 11.999), wide = far * 0.0408;
  float side = fract(n) * 2.0 - 1.0, t = far / 0.735, half_ = 1.0 - 0.16 * smoothstep(0.80, 1.0, t);
  // The outermost feathers end at the tail's own edge.
  float gap = (n < 1.0 && side < 0.0) || (n > 11.0 && side > 0.0) ? 1.0 : (half_ - abs(side)) * wide;
  return Feather(min(gap, (0.97 - 0.07 * pow(abs(side), 2.4) - t) * 0.735), t, side, wide, any_(floor(n), 5.0), 2.0);
}
// An eye sits on each side of the head, just behind the bill, in a dark ring. The brow runs over it and down
// toward the bill, and hides the top of it. That slope is what makes a hawk look stern.
const vec3 EYE = vec3(0.076, 0.640, 0.443), AHEAD = vec3(-0.314, 0.949, 0.0), OVER = vec3(-0.237, -0.079, 0.968);
vec3 withEye(vec3 c, vec3 p, vec3 ink, vec3 pale) {
  vec3 from = vec3(abs(p.x), p.yz) - EYE;
  vec2 q = vec2(dot(from, AHEAD), dot(from, OVER));
  float r = length(q), above = q.y - (0.0145 - 0.34 * q.x - 4.0 * q.x * q.x);
  float brow = 0.0062 * sqrt(clamp((q.x + 0.044) / 0.03, 0.0, 1.0) * clamp((0.054 - q.x) / 0.03, 0.0, 1.0));
  // Paler feathers over the brow.
  c = mix(c, pale, 0.32 * (1.0 - smoothstep(0.0, 0.004, abs(above - 0.0125) - 0.7 * brow)) * step(r, 0.08));
  c = mix(ink, c, cut(0.0275, r));
  vec3 eye = mix(vec3(0.007), vec3(1.0, 0.560, 0.045), cut(0.0108, r));
  eye = mix(vec3(1.0), eye, cut(0.0042, length(q - vec2(0.0065, 0.0045))));
  c = mix(eye, c, max(cut(0.0212, r), cut(0.0, above)));
  return mix(ink, c, max(cut(brow, abs(above - 0.003)), step(brow, 1e-5)));
}
void main() {
  vec3 mantle = colors[0], wing = colors[1], end = colors[2], belly = colors[3], pale = colors[4], ends = colors[5], ink = colors[6], bill = colors[7], tail = colors[8];
  vec3 c = ink;
  vec3 toRight = dFdx(spot), up_ = dFdy(spot);
  vec2 place = across(spot.xy), slip = 0.2 * vec2(dFdx(place.y), dFdy(place.y));
  bool plain = part.x > 0.5 || spot.y > 0.70;
  // The layout changes from the body outward as the wing closes.
  bool folded = part.y > 0.5 && fold > 0.45 + 0.4 * place.x;
  Feather f = Feather(1.0, 0.0, 0.0, 1.0, 0.5, 0.0);
  if (!plain) {
    if (folded) f = onFolded(place);
    else if (part.y > 0.5) f = onWing(spot.xy);
    else f = onBody(spot);
  }
  if (f.inside < 0.0) discard;
  // Through a gap between two feathers the inside of the wing shows, which is the feather's edge.
  if (line == 0.0 && !gl_FrontFacing && !plain) c = mix(end, ink, 0.55);
  if (line == 0.0 && (gl_FrontFacing || plain)) {
    float out_ = abs(spot.x), y = spot.y, far = sm(0.45, 1.8, out_);
    // A closing wing's underside takes the color of its top.
    float under = (1.0 - sm(-0.95, 0.15, facing)) * (1.0 - part.y * smoothstep(0.0, 0.6, fold)) * (1.0 - sm(0.21, 0.53, y));
    float rear = smoothstep(-0.29, -0.43, y) * (1.0 - part.y);
    c = mix(mix(mix(wing, end, far), tail, rear), mix(mix(pale, ends, far), tail, 0.35 * rear), under);
    c = mix(c, mix(mantle, belly, under), (1.0 - sm(0.08, 0.24, out_)) * sm(-0.37, -0.17, y) * 0.55);
    if (!plain) {
      // Lines are never thinner than the screen can show. They fade where feathers are only a few pixels wide.
      vec2 way = vec2(1.0, 0.0);
      if (part.y > 0.5 && abs(spot.x) > 0.95) way = normalize(vec2(0.50 - spot.y, spot.x - 0.95 * sign(spot.x)));
      if (f.kind == 2.0) way = normalize(vec2(-0.10 - spot.y, -spot.x));
      float pixel = max(2e-4, folded ? length(slip) : f.kind == 0.0 ? 0.6 * length(abs(toRight) + abs(up_)) : length(vec2(dot(toRight.xy, way), dot(up_.xy, way)))), seen = 1.0 - smoothstep(0.12, 0.45, pixel / f.wide);
      vec3 dark = f.kind == 2.0 ? mix(tail, ink, 0.6) : mix(mix(wing, end, 0.8), mix(ends, pale, 0.25), under);
      vec3 light = mix(mantle, belly, under);
      // Neighbors are different shades, so each one stands out.
      float shade_ = floor(f.self * 3.0) - 1.0;
      c = mix(c, shade_ < 0.0 ? dark : light, abs(shade_) * (f.kind == 0.0 ? 0.28 : 0.20) * mix(0.5, 1.0, seen));
      if (f.kind == 0.0) c = mix(c, light, 0.42 * seen * smoothstep(0.55, 0.95, f.along));
      if (f.kind == 1.0) {
        // Bars across the long feathers, and a dark end.
        float bars = cut(0.60, f.along) * (1.0 - cut(0.645, f.along)) + cut(0.72, f.along) * (1.0 - cut(0.765, f.along));
        c = mix(c, dark, max(0.35 * bars, 0.65 * cut(0.85, f.along)));
      }
      if (f.kind == 2.0) {
        c = mix(c, min(tail * 1.35 + 0.03, vec3(1.0)), 0.45 * step(0.5, fract(floor(f.self * 97.0) * 0.5)) * (1.0 - under));
        c = mix(c, dark, cut(0.835, f.along) * (1.0 - cut(0.895, f.along)));
        c = mix(c, mix(belly, tail, 0.2), cut(0.93, f.along));
      }
      // The shaft of a long feather, then the edge of every feather.
      float shaft = f.kind == 0.0 ? 0.0 : 1.0 - smoothstep(0.0, pixel, abs(f.across) * f.wide - 0.0012);
      c = mix(c, dark, 0.55 * shaft * seen);
      float stroke = max(f.kind == 0.0 ? 0.0022 : 0.0032, 0.4 * pixel);
      float edge = 1.0 - smoothstep(stroke - 0.5 * pixel, stroke + 0.5 * pixel, f.inside);
      c = mix(c, mix(dark, ink, f.kind == 0.0 ? 0.35 : 0.7), edge * seen * (f.kind == 0.0 ? 0.75 : 1.0));
    }
    // The side away from the sun.
    c = mix(c, ink, 0.38 * shade * (1.0 - sm(-0.5, -0.05, spot.x)));
    if (part.x + part.y < 0.5) c = withEye(c, spot, ink, mix(mantle, belly, 0.6));
    c = mix(c, bill, cut(0.71, y));
    c = mix(c, GOLD, part.x * (1.0 - cut(0.1695, spot.z)));
    c = mix(c, ink, cut(0.5, talon * grip));
  }
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031, c));
  // The sole starts as the flat gold logo, which has no outline.
  float leg = step(0.5, part.x), flat_ = line == 0.0 ? gold * leg * step(part.z, 0.5) : 0.0;
  c = mix(c, vec3(0.949, 0.741, 0.42), flat_);
  float alpha = mix(shown * (line == 0.0 ? 1.0 : 1.0 - gold * leg), 1.0, flat_);
  if (behind > 0.0) {
    // The hawk flies behind the card.
    vec2 q = abs(gl_FragCoord.xy - card.xy) - card.zw + corner;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
    alpha *= 1.0 - behind * clamp(0.5 - d, 0.0, 1.0);
  }
  paint = vec4(c * alpha, alpha);
}`;

let model: Promise<Model> | undefined;
function loadModel(): Promise<Model> {
  model ??= (async () => {
    const load = async (cache: RequestCache) => {
      const reply = await fetch("/hawk/hawk.mesh", { cache });
      if (!reply.ok) throw new Error("The hawk didn't load.");
      return reply.arrayBuffer();
    };
    let file = await load("default");
    // The browser may have kept the hawk from before an update.
    if (file.byteLength !== SHAPE.bytes) file = await load("reload");
    if (file.byteLength !== SHAPE.bytes) throw new Error("The hawk didn't load.");
    return readModel(file);
  })();
  model.catch(() => (model = undefined));
  return model;
}

export interface Shot {
  look: Look;
  /** How much of each shape to use, from wings.ts. */
  shape: readonly number[];
  /** Where the hawk is on the canvas, and how large, in CSS pixels. 160 is its size in a phone header. */
  x: number;
  y: number;
  size: number;
  /** How much closer the camera is than usual. A hawk that lands keeps this the whole way in. */
  near?: number;
  /** The camera's distance, angle and target. Left out, it's behind the hawk, where it stays. */
  far?: number;
  turn?: Turn;
  target?: Vec;
  /** How far along the camera's move is, from 0 to 1. */
  moved?: number;
  /** How far the camera has come round to dead behind a flying hawk, where its two sides look alike. */
  straight?: number;
  /** The hawk's nose up, in radians. */
  pitch?: number;
  /** How solid the hawk is, and how much of its sole is still the flat gold logo. */
  shown?: number;
  gold?: number;
  /** A card over the hawk, and how solid it is. */
  card?: DOMRect;
  behind?: number;
}

const [W, X] = SHAPE.behind;
const STRAIGHT = [W!, X!, 0, 0].map((v) => v / Math.hypot(W!, X!));
const HOME: Vec = SHAPE.home as unknown as Vec;
type Quat = readonly number[];
/** A camera's angle between two others, `t` of the way. Its rows are right, up and back. */
export function turnBetween(a: Quat, b: Quat, t: number): Turn {
  let dot = a.reduce((sum, v, i) => sum + v * b[i]!, 0);
  const sign = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * sign);
  const angle = Math.acos(dot);
  const s = Math.sin(angle);
  const [p, q] = s < 1e-4 ? [1 - t, t] : [Math.sin((1 - t) * angle) / s, Math.sin(t * angle) / s];
  const [w, x, y, z] = a.map((v, i) => v * p + b[i]! * q * sign) as [
    number,
    number,
    number,
    number,
  ];
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}
/**
 * A hawk that lands is drawn this much larger, in the air and on its perch alike, so it never grows as
 * it comes down.
 */
export const NEAR = 1.6;
/** A hawk on its perch is seen from lower down and more to its right. */
const PERCH: Quat = [0.696239, 0.61733, 0.242997, 0.274058];
/** Where its feet are held, in parts of its size right of and below the middle of its box. The tail needs the room. */
const FEET = { x: 0.1, y: 0.21 };

/** How far above the hawk's place on the canvas a point of its model shows, while it's in the air. */
export function above(shot: Shot, [px, py, pz]: Vec): number {
  const [tx, ty, tz] = shot.target ?? HOME;
  const [, my, mz] = SHAPE.middle as unknown as Vec;
  const [sin, cos] = [Math.sin(shot.pitch ?? 0), Math.cos(shot.pitch ?? 0)];
  const [ry, rz] = [py - my, pz - mz];
  const at = [px - tx, my + ry * cos - rz * sin - ty, mz + ry * sin + rz * cos - tz];
  const [, up, back] = (shot.turn ?? turnBetween(SHAPE.behind, SHAPE.behind, 0)).map((row) =>
    row.reduce((sum, v, i) => sum + v * at[i]!, 0),
  );
  const focal = (SHAPE.focal * shot.size * (shot.near ?? 1)) / 160;
  return (up! * focal) / ((shot.far ?? SHAPE.far) - back!);
}

const UNIFORMS =
  "reach chord camera target away tilt middle lens line fold grip shade colors shown gold card behind corner";

/** Draws the hawk's 3D model on a canvas, at any size. */
export class Painter {
  private body: Body;
  private program!: WebGLProgram;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private layout!: WebGLVertexArrayObject;
  /** The points and which way each faces, which change every frame. */
  private moving: WebGLBuffer[] = [];

  private constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
    model: Model,
  ) {
    this.body = new Body(model);
    this.setUp();
    // iOS drops the graphics of a page in the background. This puts them back.
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.setUp());
  }
  /** Fails where the browser has no WebGL 2. */
  static async on(canvas: HTMLCanvasElement): Promise<Painter> {
    const loaded = await loadModel();
    const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("This browser can't draw the hawk.");
    return new Painter(canvas, gl, loaded);
  }

  private setUp() {
    const { gl, body } = this;
    const { rest, up, kind, triangles } = body.model;
    const program = (this.program = gl.createProgram()!);
    [VERTEX, FRAGMENT].forEach((code, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`The hawk can't be drawn: ${gl.getProgramInfoLog(program)}`);
    for (const name of UNIFORMS.split(" "))
      this.uniforms[name] = gl.getUniformLocation(program, name);
    gl.useProgram(program);
    gl.uniform3fv(this.uniforms.middle!, SHAPE.middle);
    gl.uniform1fv(this.uniforms.reach!, SHAPE.reach);
    gl.uniform2fv(this.uniforms.chord!, SHAPE.chord);

    this.layout = gl.createVertexArray()!;
    gl.bindVertexArray(this.layout);
    const give = (
      name: string,
      size: number,
      type: number,
      data: ArrayBufferView,
      use: number = gl.STATIC_DRAW,
    ) => {
      const made = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, made);
      gl.bufferData(gl.ARRAY_BUFFER, data, use);
      const spot = gl.getAttribLocation(program, name);
      if (spot >= 0) {
        gl.enableVertexAttribArray(spot);
        gl.vertexAttribPointer(spot, size, type, type !== gl.FLOAT, 0, 0);
      }
      return made;
    };
    this.moving = [
      give("at", 3, gl.FLOAT, body.at, gl.DYNAMIC_DRAW),
      give("normal", 3, gl.FLOAT, body.normals, gl.DYNAMIC_DRAW),
    ];
    give("rest", 3, gl.FLOAT, rest);
    give("up", 1, gl.BYTE, up);
    give("kind", 3, gl.UNSIGNED_BYTE, kind);
    give("claw", 1, gl.UNSIGNED_BYTE, body.talon);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.cullFace(gl.FRONT);
    gl.clearColor(0, 0, 0, 0);
  }

  draw(shot: Shot) {
    const { gl, canvas } = this;
    if (gl.isContextLost()) return;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    // Sharp on a phone or a laptop. A huge screen stops at five million pixels to stay smooth, and a
    // phone at three.
    const most = innerWidth < 900 ? 3e6 : 5e6;
    const sharp = Math.min(devicePixelRatio, 3, Math.max(1, Math.sqrt(most / (w * h))));
    const [across, down] = [Math.round(w * sharp), Math.round(h * sharp)];
    if (canvas.width !== across || canvas.height !== down) {
      canvas.width = across;
      canvas.height = down;
    }
    gl.viewport(0, 0, across, down);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { body } = this;
    body.pose(shot.shape);
    [body.at, body.normals].forEach((data, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.moving[i]!);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    });

    const { view, pin } = body;
    const scale = (shot.size / 160) * (shot.near ?? 1);
    const focal = SHAPE.focal * scale;
    const straight = shot.straight ?? 0;
    const turn =
      shot.turn ??
      (straight
        ? turnBetween(SHAPE.behind, STRAIGHT, straight)
        : turnBetween(SHAPE.behind, PERCH, view));
    const far = shot.far ?? SHAPE.far;
    const target = shot.target ?? HOME;
    const lean = (shot.pitch ?? 0) + body.stand;
    const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
    // Its body sits a little left of the middle of its wings.
    let x = shot.x - 5.1 * scale * (shot.moved ?? 1) * (1 - straight);
    let y = shot.y;
    if (pin) {
      // Its feet hold the perch, however the rest of it moves.
      const [px, py, pz] = body.toes;
      const [mx, my, mz] = SHAPE.middle;
      const [ry, rz] = [py - my!, pz - mz!];
      const at = [
        px - target[0],
        my! + ry * cos - rz * sin - target[1],
        mz! + ry * sin + rz * cos - target[2],
      ];
      const [right, up, back] = turn.map((row) => row.reduce((sum, v, i) => sum + v * at[i]!, 0));
      const near = focal / (far - back!);
      x += (shot.x + FEET.x * shot.size - x - right! * near) * pin;
      y += (shot.y + FEET.y * shot.size - y + up! * near) * pin;
    }
    const { card, behind = 0 } = shot;
    const u = this.uniforms;
    gl.useProgram(this.program);
    gl.uniform4f(u.lens!, (2 * focal) / w, (2 * focal) / h, (2 * x) / w - 1, 1 - (2 * y) / h);
    gl.uniformMatrix3fv(
      u.camera!,
      false,
      [0, 1, 2].flatMap((c) => turn.map((row) => row[c]!)),
    );
    gl.uniform3fv(u.target!, target);
    gl.uniform1f(u.away!, far);
    gl.uniformMatrix3fv(u.tilt!, false, [1, 0, 0, 0, cos, sin, 0, -sin, cos]);
    gl.uniform1f(u.fold!, body.fold);
    gl.uniform1f(u.grip!, body.grip);
    // From dead behind its two sides look alike.
    gl.uniform1f(u.shade!, 1 - straight);
    gl.uniform3fv(u.colors!, palette(shot.look));
    gl.uniform1f(u.shown!, shot.shown ?? 1);
    gl.uniform1f(u.gold!, shot.gold ?? 0);
    gl.uniform1f(u.behind!, card ? behind : 0);
    if (card) {
      gl.uniform4f(
        u.card!,
        (card.x + card.width / 2) * sharp,
        (h - card.y - card.height / 2) * sharp,
        (card.width / 2) * sharp,
        (card.height / 2) * sharp,
      );
      gl.uniform1f(u.corner!, 22 * sharp);
    }
    gl.bindVertexArray(this.layout);
    const count = body.model.triangles.length;
    for (const line of [0, Math.max(LINE, (THINNEST * far) / focal)]) {
      gl.uniform1f(u.line!, line);
      if (line) gl.enable(gl.CULL_FACE);
      else gl.disable(gl.CULL_FACE);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
  /** Browsers allow only a few of these at once. */
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
