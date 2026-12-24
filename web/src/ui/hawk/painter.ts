import { gripOf } from "./foot.ts";
import type { Look } from "./looks.ts";
import { SHAPE } from "./shape.ts";

type Vec = readonly [number, number, number];
/** Three rows of a rotation. */
type Turn = readonly [Vec, Vec, Vec];

/** Back, dark markings, underside, tail, feet, feather edges, tips. The feet stay gold: they're the logo. */
const COLORS: Record<Look, string> = {
  redtail: "7d583e 34231b f8eedc 9a4227 f2bd6b d3a878 231a16",
  snow: "dcdce0 6c7288 ffffff aab3cc f2bd6b f7f7fa 363d56",
  slate: "617fa3 2a3a57 dfe7f0 33496f f2bd6b 9fb6cd 1a2540",
  midnight: "4b58a4 222960 a6afe0 dd9e48 f2bd6b 8590d2 22285a",
  golden: "c98325 613811 fbe3a8 80401a f2bd6b f0bd5c 331e10",
  lagoon: "289692 11484f cdece6 dd7650 f2bd6b 74c9bd 0f323b",
  violet: "7f60b8 392663 e6daf7 c8588c f2bd6b b39adf 271b48",
  rose: "c4505f 612238 ffdfda 742040 f2bd6b ee9896 3a142a",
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

/** The parts that carry the feathers: tail, body, head, the right wing from its root, the left, the legs. */
const BONES = 25;
const LEG = BONES - 2;
const WING = 3;
const BODY = 1;
const HEAD = 2;
/** What the head turns on, and the middle of what a breath fills. */
const NECK = [0, 0.45, 0.44] as const;
const CHEST = [0, 0.2, 0.39] as const;

/** How much further back a perched hawk's legs are. */
const LEGS_BACK = 0.09;

const PLACE = `#version 300 es
precision highp float;
uniform mat3 camera; uniform vec3 target; uniform float away; uniform mat3 tilt; uniform vec3 middle;
uniform vec4 lens; uniform vec4 bones[${BONES * 3}]; uniform float fold; uniform float grip;
out vec3 facing; out vec3 toward;
float ease(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// How far a part has moved, between two neighbors.
mat3x4 moved(float bone) {
  int i = int(bone) * 3, j = min(i + 3, ${BONES * 3 - 3});
  float t = fract(bone);
  return mat3x4(mix(bones[i], bones[j], t), mix(bones[i + 1], bones[j + 1], t), mix(bones[i + 2], bones[j + 2], t));
}
// A point and a direction, carried by the parts around them. Across the shoulder the body hands over to the
// wing by place alone, so feathers that lie on each other move together and never cut through.
void carry(float bone, inout vec3 p, inout vec3 n) {
  // A turn of the head is shared out along the whole neck, so its feathers don't bunch up or pull apart.
  float neck = 1.0 + ease(0.33, 0.56, p.y);
  mat3x4 m = moved(bone < 1.0 || bone > 2.0 ? bone : neck);
  if (bone < ${LEG}.0) {
    float out_ = abs(p.x), wing = ease(0.03, 0.21, out_) * ease(0.35, 0.43, p.z + max(0.0, out_ - 0.12)) * (1.0 - fold);
    if (bone > 2.0) {
      if (wing < 1.0) m = moved(p.y < 0.3 ? 1.0 - ease(0.0, -0.2, p.y) : neck) * (1.0 - wing) + m * wing;
    } else {
      wing *= clamp(min(bone * 6.0, 2.0 - bone), 0.0, 1.0);
      if (wing > 0.0) m = m * (1.0 - wing) + moved((p.x > 0.0 ? ${WING}.0 : ${WING + 10}.0) + max(0.0, out_ - 0.13) / 0.13) * wing;
    }
  } else {
    // The top of the thigh stays with the belly, and the rest swings with the leg.
    float leg = ease(0.35, 0.24, p.z);
    m = moved(1.0) * (1.0 - leg) + m * leg;
  }
  p = vec4(p, 1.0) * m;
  n = vec4(n, 0.0) * m;
}
void show(vec3 p, vec3 n) {
  vec3 world = tilt * (p - middle) + middle;
  vec3 seen = camera * (world - target);
  float depth = away - seen.z;
  // lens: focal length across and down, then the hawk's place, all as parts of the canvas.
  gl_Position = vec4(seen.xy * lens.xy + lens.zw * depth, depth - 2.0 * max(0.02, away - 2.6), depth);
  facing = tilt * n;
  toward = (target + vec3(camera[0].z, camera[1].z, camera[2].z) * away) - world;
}`;

/**
 * The outside of the body's plumage, measured from hawk.mesh: how wide and how high it is and where its
 * middle is, each as a cubic along y. Past the ends it stays the same, which lays the wingtips on the tail.
 */
export const PLUMAGE = {
  from: -0.25,
  to: 0.44,
  wide: [0.1168, 0.2513, 0.1242, -1.4369],
  high: [0.1117, 0.2775, -0.3189, -0.761],
  middle: [0.3885, -0.0035, -0.0046, 0.4882],
} as const;
const cubic = (c: readonly number[]) => `dot(vec4(${c.map((v) => v.toFixed(4)).join(", ")}), y_)`;

/** Where a wing's feathers go as it folds: along the side of the body, pointing at the tail. */
const FOLD = `
// How folded this part of the wing is. The arm closes first and the hand slides in under it.
float folded(float out_) { return ease(0.0, 1.0, fold * 1.35 - 0.35 * ease(0.2, 1.1, out_)); }
// A place on the folded wing: along the body, and around it from the back down. Its front edge goes under
// the breast feathers and its top edge under the ones on the back.
vec3 wrap(float y, float around, float lift, float sign_, out vec3 away_) {
  float t = clamp(y, ${PLUMAGE.from}, ${PLUMAGE.to});
  vec4 y_ = vec4(1.0, t, t * t, t * t * t);
  float wide = ${cubic(PLUMAGE.wide)}, high = ${cubic(PLUMAGE.high)}, mid = ${cubic(PLUMAGE.middle)};
  vec2 d = vec2(sin(around), cos(around));
  away_ = normalize(vec3(sign_ * d.x / wide, 0.0, d.y / high));
  float front = 0.235 + 0.14 * clamp((around - 0.5) / 1.1, 0.0, 1.0) - 0.25 * pow(max(0.0, around - 1.1), 2.0);
  float open = ease(front, front - 0.17, y) * max(ease(0.35, 0.75, around), ease(0.02, -0.08, y));
  return vec3(sign_ * d.x * wide, y, mid + d.y * high - 0.022 * ease(-0.18, -0.42, y)) + away_ * mix(-0.016, lift, open);
}`;

/** The body under the feathers, the bill, the eyes and the feet. */
const SOLID_VERTEX = `${PLACE}${FOLD}
in vec3 at; in vec3 normal; in float bone; in float matter; in vec2 tint; in float sole;
out vec3 mark; out vec2 shade; out float bottom; flat out int part;
void main() {
  vec3 p = at, n = normal;
  if (matter < 4.5) {
    p *= 2.0 * 32767.0 / 32768.0;
    vec3 flat_ = p;
    carry(bone / 8.0, p, n);
    if (fold > 0.0 && bone > 23.5 && bone < ${LEG * 8}.0) {
      // The arm tucks inside the body ahead of its feathers, so it never shows between them.
      vec3 in_ = vec3(sign(flat_.x) * min(abs(flat_.x), 0.05), clamp(flat_.y, 0.0, 0.3), 0.39), none = n;
      in_ = vec4(in_, 1.0) * moved(1.0);
      p = mix(p, in_, ease(0.0, 0.62, fold));
    }
  }
  mark = at; shade = matter > 4.5 ? tint * grip : tint; bottom = sole; part = int(matter + 0.5);
  show(p, n);
}`;

/** One card of a grid becomes one curved feather. */
const FEATHER_VERTEX = `${PLACE}${FOLD}
in vec2 grid;
in vec3 root; in vec3 bend; in vec3 tip; in vec3 side;
in vec4 held; in vec4 look; in vec4 tint; in vec4 extra;
uniform vec4 air;
out vec2 spot; out float reach; out vec4 tone; out vec4 stain; out vec4 trim; flat out int kind; flat out float hand; flat out float wide;
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float width(int shape, float v) {
  float round_ = sqrt(max(0.0, 1.0 - pow(max(0.0, (v - 0.70) / 0.30), 2.0)));
  if (shape == 0) return (0.55 + 0.45 * sm(0.0, 0.5, v)) * round_;
  if (shape == 1) return (0.80 + 0.20 * sm(0.0, 0.45, v)) * sqrt(max(0.0, 1.0 - pow(max(0.0, (v - 0.86) / 0.14), 2.2)));
  // The long feathers at the wingtip narrow halfway, which is what opens the gaps between them.
  if (shape == 2) return (0.75 + 0.25 * sm(0.0, 0.25, v)) * mix(1.0, 0.56, sm(0.40, 0.60, v)) * sqrt(max(0.0, 1.0 - pow(max(0.0, (v - 0.74) / 0.26), 2.4)));
  if (shape == 3) return (0.34 + 0.66 * sm(0.0, 0.85, v)) * sqrt(max(0.0, 1.0 - pow(max(0.0, (v - 0.93) / 0.07), 2.6)));
  return (0.50 + 0.50 * sm(0.0, 0.35, v)) * pow(max(0.0, 1.0 - pow(max(0.0, (v - 0.40) / 0.60), 1.7)), 0.8);
}
void main() {
  int shape = int(held.z + 0.5);
  float u = grid.x, e = shape == 0 ? 0.70 : shape == 1 ? 0.86 : shape == 2 ? 0.74 : shape == 3 ? 0.93 : 0.40;
  // The rows crowd together at the tip, so it's round.
  float v = grid.y < 1.0 ? grid.y * e : e + (1.0 - e) * sin((grid.y - 1.0) * 1.5708), w = width(shape, v);
  vec3 a = root * 2.0, b = bend * 2.0, c = tip * 2.0, s = side * 2.0;
  vec3 p = mix(mix(a, b, v), mix(b, c, v), v), along = mix(b - a, c - b, v);
  vec3 up = normalize(cross(s, along));
  float half_ = length(s), curl = shape == 0 || shape == 4 ? 0.30 : 0.16;
  p += s * u * w - up * (shape == 0 || shape == 4 ? curl : 0.03) * half_ * u * u * w;
  vec3 n = normalize(up + s / half_ * 2.0 * curl * u);
  reach = length(c - a);
  float loose = look.z;
  if (int(held.w + 0.5) == 2) {
    // The tail spreads, sways and lifts from its root.
    float t = v * v * (1.5 - 0.5 * v), line = mix(mix(a.x, b.x, v), mix(b.x, c.x, v), v);
    p.x = a.x + (line - a.x) * (1.0 + 1.3 * air.w) + s.x * u * w;
    // Closed, its outer feathers reach nearly as far as the middle ones.
    p.y += 1.5 * (abs(a.x) - 0.005) * min(0.0, air.w) * v;
    // They all lie on one arch, each a little under the next one in, so they can't cut through each other.
    float span = 0.052 + 0.2 * v, arch = (0.015 + 0.02 * v) / (span * span) - 1.2 * min(0.0, air.w) * v;
    p.z = 0.392 - 0.016 * v - arch * p.x * p.x - 0.15 * abs(a.x) - (a.x > 0.0 ? 0.0007 : 0.0);
    n = normalize(vec3(2.0 * arch * p.x + sign(s.x) * 0.22 * u, 0.0, 1.0));
    p.x += (p.y - a.y) * -sin(air.z * t);
    p.z -= (p.y - a.y) * sin(air.y * t);
  } else {
    float push = air.x * loose * v * v;
    p += vec3(0.0, 0.0, 1.0) * push * reach * 0.75 - normalize(c - a) * push * push * reach * 0.3;
    n = normalize(n - normalize(c - a) * push * 1.2);
  }
  stain = tint; trim = extra;
  if (held.x > ${LEG * 8 - 1}.0) {
    // The thigh comes out from under the belly's feathers, and matches them.
    vec2 hip = vec2(a.x > 0.0 ? 0.075 : -0.075, 0.24);
    p.xy = hip + (p.xy - hip) * (1.0 - 0.6 * ease(0.25, 0.34, p.z));
    stain = vec4(0.0, 0.74, 0.55, 0.0); trim.x = 0.12;
  }
  float bone = mix(held.x, held.y, v) / 8.0;
  if (fold > 0.0 && shape == 0 && int(held.w + 0.5) == 3 && held.x < 8.5 && held.x > 7.5) {
    // The last feathers of the back stand up over a spread wing. They lie down on a folded one.
    float down = fold * v * ease(0.07, 0.01, a.y);
    p.z -= 0.045 * v * down;
    n = normalize(n - vec3(0.0, 0.5 * down, 0.0));
  }
  carry(bone, p, n);
  float packed = 0.0;
  if (fold > 0.0 && held.x > 23.5 && held.x < ${LEG * 8}.0) {
    float out_ = abs(a.x), side_ = a.x < 0.0 ? -1.0 : 1.0;
    float chord = max(0.0, 0.36 + 0.18 * min(out_, 0.72) - 0.16 * max(0.0, out_ - 0.72) - a.y);
    float hand_ = ease(0.70, 1.06, out_), arm = min(out_ / 0.72, 1.0);
    bool long_ = int(held.w + 0.5) == 1;
    // The arm's feathers stack from the wing's lower edge up to the back. The hand's lie under them.
    float around = mix(long_ ? 0.66 : 0.50, 1.62, pow(arm, 0.8)) - 0.42 * hand_ - chord * (long_ ? 0.0 : 0.9);
    float start_ = 0.375 - 0.14 * (1.0 - arm) - (long_ ? 0.05 + 0.10 * hand_ : min(chord, 0.12 + 0.55 * chord));
    // The wrist is round.
    start_ -= 0.25 * pow(max(0.0, around - 1.1), 2.0);
    float lift = long_ ? 0.008 - 0.002 * arm - 0.003 * hand_ : mix(0.009, 0.005, arm) + 0.004 * (1.0 - min(chord / 0.2, 1.0)) + 0.12 * (1.0 - fold) * ease(0.85, 0.65, fold);
    float length_ = reach * (long_ ? 0.96 : 0.95);
    float y = start_ - length_ * v, close_ = mix(around, 0.52 + 0.06 * hand_, long_ ? 0.55 * v * v : 0.0);
    // Each feather curves around the body. None crosses the middle of the back or dips into the tail.
    float bent = clamp(close_ - side_ * u * w * half_ / mix(0.075, 0.155, ease(-0.25, 0.20, y)), 0.10, mix(1.25, 2.6, ease(-0.25, -0.05, y)));
    vec3 off; vec3 q = wrap(y, bent, lift + (long_ ? 0.004 : 0.008) * v + 0.0015 * u * w - 0.04 * half_ * u * u * w, side_, off);
    vec3 across = normalize(cross(vec3(0.0, -1.0, 0.0), off));
    vec3 m = normalize(off + across * 0.44 * u);
    // The ones on the wing's underside end up inside, where nothing shows.
    if (up.z < 0.0) q = vec3(side_ * 0.04, clamp(start_, 0.0, 0.3), 0.39);
    mat3x4 body = moved(1.0);
    q = vec4(q, 1.0) * body; m = vec4(m, 0.0) * body;
    // The long feathers get there first, so the small ones close over them.
    float f = max(folded(out_), ease(0.50, long_ ? 0.85 : 0.88, fold));
    packed = f;
    // Near the end, what's left to go closes in on the body first, so no small feather is left standing off it.
    vec3 left_ = (p - q) * (1.0 - f), outward = vec4(off, 0.0) * body;
    if (!long_) left_ -= outward * max(0.0, dot(left_, outward)) * ease(0.66, 0.82, fold);
    p = q + left_; n = normalize(mix(n, m, f));
  }
  spot = vec2(u, v); wide = half_; tone = look;
  // Packed together, the wing's small feathers show less of their pale edges and lie deeper in shade.
  if (packed > 0.0 && int(held.w + 0.5) != 1) { stain.w *= 1.0 - 0.6 * packed; tone.w *= 1.0 - 0.2 * packed; }
  kind = int(held.w + 0.5); hand = trim.w * 2.0 - 1.0;
  show(p, n);
}`;

/** Light, and the parts of the opening both kinds of piece share. */
const LIGHT = `#version 300 es
precision highp float;
in vec3 facing; in vec3 toward;
uniform vec3 colors[7]; uniform float shown; uniform float gold; uniform vec4 card; uniform float behind; uniform float corner;
out vec4 paint;
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
const vec3 SUN = vec3(0.1789, -0.4472, 0.8763), GLOW = vec3(0.5030, -0.8383, 0.2096);
// thin: how much light comes through from the other side.
vec3 lit(vec3 c, vec3 n, float open, float thin, float gloss) {
  vec3 eye = normalize(toward);
  float sun = dot(n, SUN), sky = 0.5 + 0.5 * n.z;
  vec3 light = mix(vec3(0.47, 0.43, 0.39), vec3(0.24, 0.30, 0.42), sky) * mix(0.35, 1.0, open)
    + vec3(1.02, 0.95, 0.86) * max(0.0, (sun + 0.12) / 1.12) * mix(0.45, 1.0, open)
    + vec3(0.42, 0.33, 0.23) * max(0.0, dot(n, GLOW)) * open
    + vec3(0.55, 0.42, 0.29) * max(0.0, dot(n, normalize(vec3(0.35, 0.2, -1.0)))) * mix(0.5, 1.0, open)
    + vec3(0.75, 0.55, 0.32) * thin * max(0.0, -sun) * open;
  float edge = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 4.0);
  float shine = pow(max(0.0, dot(n, normalize(SUN + eye))), mix(14.0, 90.0, gloss));
  return c * light + vec3(0.30, 0.38, 0.50) * edge * 0.32 * open * (0.4 + sky) * (c + 0.16) + vec3(1.0, 0.95, 0.85) * shine * mix(0.022, 0.55, gloss) * open;
}
void finish(vec3 c, float sole) {
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031, c));
  float flat_ = gold * step(sole, 0.5);
  c = mix(c, vec3(0.949, 0.741, 0.42), flat_);
  float alpha = mix(shown, 1.0, flat_);
  if (behind > 0.0) {
    // The hawk flies behind the card.
    vec2 q = abs(gl_FragCoord.xy - card.xy) - card.zw + corner;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
    alpha *= 1.0 - behind * clamp(0.5 - d, 0.0, 1.0);
  }
  paint = vec4(c * alpha, alpha);
}`;

const SOLID_FRAGMENT = `${LIGHT}
in vec3 mark; in vec2 shade; in float bottom; flat in int part;
void main() {
  vec3 n = normalize(facing), c;
  float gloss = 0.0;
  if (part == 0) c = mix(mix(colors[0], colors[1], shade.x), colors[2], shade.y) * 0.62;
  else if (part == 1) { c = colors[4] * vec3(0.92, 0.88, 0.50); gloss = 0.35; }
  else if (part == 2) {
    // shade.x runs from the base of the bill to its hook.
    c = mix(colors[6] + vec3(0.013, 0.014, 0.017), vec3(0.095, 0.11, 0.135), sm(0.55, 0.05, shade.x)); gloss = 0.55; }
  else if (part == 3) {
    // shade.x runs from the middle of the eye to its edge.
    float a = shade.x;
    c = mix(vec3(0.004), mix(vec3(0.42, 0.17, 0.03), vec3(0.75, 0.40, 0.08), sm(0.11, 0.26, a)), sm(0.095, 0.115, a));
    c = mix(c, vec3(0.006), sm(0.31, 0.36, a)); gloss = 1.0;
  } else if (part == 4) c = mix(colors[0], colors[1], shade.x) * 0.9;
  else {
    // Scales run across the toes.
    float rows = mark.y * 95.0 + mark.x * 30.0, clear_ = 1.0 - sm(0.2, 0.6, fwidth(rows));
    c = colors[4] * (1.0 - 0.09 * clear_ * sm(0.62, 0.98, abs(fract(rows) * 2.0 - 1.0))); gloss = 0.12;
    // Black talons.
    float claw = sm(0.35, 0.65, shade.x);
    c = mix(c, colors[6] * 0.8 + vec3(0.008), claw); gloss += 0.4 * claw;
  }
  finish(lit(c, n, 1.0, 0.0, gloss), part == 5 ? bottom : 1.0);
}`;

const FEATHER_FRAGMENT = `${LIGHT}
in vec2 spot; in float reach; in vec4 tone; in vec4 stain; in vec4 trim; flat in int kind; flat in float hand; flat in float wide;
void main() {
  vec3 brown = colors[0], dark = colors[1], cream = colors[2], rust = colors[3], buff = colors[5], ink = colors[6];
  float u = spot.x, v = spot.y, back = gl_FrontFacing ? 0.0 : 1.0;
  vec3 n = normalize(facing) * (gl_FrontFacing ? 1.0 : -1.0);
  // Marks thinner than a few pixels fade to their average, so nothing shimmers as the hawk moves.
  float fine = 1.0 - sm(0.14, 0.70, fwidth(u));
  // The quill sits nearer the front edge of a flight feather.
  float place = kind == 1 ? -0.34 * hand : 0.0, off = abs(u - place), quill = (1.0 - sm(0.03, 0.09, off)) * (1.0 - 0.6 * v) * fine;
  float slant = (v * reach + off * wide * 0.22);
  float barbs = sin((v * reach - off * wide * 1.5) * 1300.0), hair = 1.0 - sm(0.5, 1.6, fwidth((v * reach - off * wide * 1.5) * 1300.0));
  float rim = max(sm(0.66, 1.0, abs(u)), sm(0.84, 0.98, v));
  // A little rust only warms a feather's own brown.
  vec3 warm = mix(brown * vec3(1.30, 1.0, 0.82), rust, sm(0.25, 0.40, stain.z));
  vec3 c = mix(mix(mix(brown, dark, stain.x), warm, stain.z), cream, stain.y);
  float thin = 0.0;
  if (kind == 3 && stain.y < 0.5) {
    // Pale marks on both sides of the quill, not a whole pale feather.
    float spots = sm(0.10, 0.40, abs(u)) * sm(0.28, 0.50, v) * sm(0.86, 0.62, v);
    c = mix(mix(mix(brown, dark, stain.x), warm, stain.z), mix(cream, buff, 0.35), min(0.75, stain.y * 2.6) * mix(0.55, spots, fine));
  }
  if (kind == 1) {
    float ring = 0.5 + 0.5 * cos(slant / 0.066 * 6.2832 + tone.x * 0.25), bar = sm(0.45, 0.92, ring) * sm(0.12, 0.30, v);
    float end = sm(0.78, 0.90, v), far = trim.z;
    vec3 top = mix(c, dark * 0.75, trim.x * 0.80 * bar);
    top = mix(top, mix(brown, buff, 0.55), 0.38 * sm(0.55, 0.95, -u * hand) * (1.0 - far) * mix(0.4, 1.0, fine));
    top = mix(top, ink, clamp(far * 1.05 * sm(0.30, 0.62, v), 0.0, 0.88));
    top = mix(top, dark * 0.7, 0.75 * sm(0.82, 0.88, v) * (1.0 - far));
    top = mix(top, buff, stain.w * 0.9 * sm(0.955, 0.985, v) * (1.0 - far));
    vec3 low = mix(cream, buff, 0.06 * tone.x);
    low = mix(low, dark, 0.50 * bar * (1.0 - 0.4 * far) * sm(-0.9, 0.0, u * hand + 0.5));
    low = mix(low, mix(dark, ink, 0.5), max(0.72 * end * (1.0 - far * 0.5), min(0.97, far * 1.5) * sm(0.46, 0.66, v)));
    c = mix(top, low, back); thin = 0.55 * (1.0 - far * sm(0.4, 0.7, v));
  } else if (kind == 2) {
    float band = sm(0.855, 0.868, v) * sm(0.930, 0.918, v);
    vec3 top = mix(rust, brown, 0.12 * tone.x + 0.25 * sm(0.45, 0.10, v));
    top = mix(top, buff, 0.16 * sm(0.55, 1.0, abs(u)));
    top = mix(top, dark, 0.30 * (1.0 - sm(0.0, 0.5, off)) + 0.16 * sm(0.25, 0.75, 0.5 + 0.5 * cos(v * 58.0)) * sm(0.8, 0.5, v));
    vec3 low = mix(cream, rust, 0.30 + 0.1 * tone.x);
    c = mix(top, low, back);
    c = mix(c, ink, mix(0.90, 0.45, back) * band);
    c = mix(c, mix(cream, buff, 0.25), 0.75 * sm(0.960, 0.975, v)); thin = 0.6;
  } else {
    // Dark along the quill, pale round the edge.
    float heart = 1.0 - sm(0.15, 0.75, off);
    c = mix(c, dark, (0.50 * heart * (1.0 - stain.y) + 0.10) * mix(0.5, 1.0, fine) * (1.0 - stain.y));
    c = mix(c, mix(buff, c, 0.15), stain.w * rim * mix(0.45, 0.80, fine) * (0.55 + 0.75 * tone.x));
    float ring = sm(0.45, 0.80, 0.5 + 0.5 * cos(slant / 0.040 * 6.2832 + tone.x * 3.0));
    c = mix(c, dark, trim.x * 0.42 * ring * sm(0.3, 0.5, v) * fine);
    float drop = (1.0 - sm(0.12, 0.42, abs(u) + 0.35 * sm(0.75, 0.45, v))) * sm(0.35, 0.55, v) * (1.0 - sm(0.86, 0.96, v));
    c = mix(c, mix(brown, dark, 0.65), trim.y * step(0.30, tone.x) * mix(0.35, 0.85 * drop, fine));
  }
  // Each feather is a little different.
  c *= kind == 1 || kind == 2 ? 0.88 + 0.24 * tone.x : 0.74 + 0.52 * tone.x;
  c = mix(c, kind == 0 || kind == 3 || kind == 4 ? c * 0.72 : mix(dark, c * 1.3, back), 0.55 * quill);
  c *= 1.0 + 0.05 * barbs * hair;
  // Shadow from the row above, and from the neighbor that lies over one side.
  float open = tone.w * mix(0.30, 1.0, sm(tone.y - 0.10, tone.y + 0.34, v));
  if (kind == 1 || kind == 2) open *= 1.0 - mix(0.72, 0.15, back) * sm(0.0, 0.95, u * hand * (1.0 - back * 2.0)) * sm(0.99, 0.75, v);
  else open *= 1.0 - 0.28 * sm(0.55, 1.0, abs(u));
  open = mix(0.74 * tone.w, open, 0.55 + 0.45 * fine);
  c *= mix(0.55, 1.0, open);
  finish(lit(c, n, open, thin, 0.0), 1.0);
}`;

interface Mesh {
  /** Where each part is in each of the shapes: three points of three numbers. */
  bones: Float32Array;
  feathers: Uint8Array;
  solid: Uint8Array;
  solidTriangles: Uint16Array;
  /** The feet bend into the logo, so they keep every shape. */
  big: Int16Array;
  small: Int8Array;
  triangles: Uint16Array;
  sole: Uint8Array;
  leg: Uint8Array;
}
/** How many of the shapes are stored in two bytes. The rest are small enough for one. */
const BIG = 3;
const FEATHER = 40;
const PIECE = 16;
let mesh: Promise<Mesh> | undefined;
function readMesh(): Promise<Mesh> {
  mesh ??= (async () => {
    const load = async (cache: RequestCache) => {
      const reply = await fetch("/hawk/hawk.mesh", { cache });
      if (!reply.ok) throw new Error("The hawk didn't load.");
      return reply.arrayBuffer();
    };
    let file = await load("default");
    // The browser may have kept the hawk from before an update.
    if (file.byteLength !== SHAPE.bytes) file = await load("reload");
    if (file.byteLength !== SHAPE.bytes) throw new Error("The hawk didn't load.");
    const n = SHAPE.points;
    let at = 0;
    const next = (bytes: number) => (at += bytes) - bytes;
    const bones = SHAPE.shapes * (BONES - 2) * 9;
    const less = SHAPE.shapes - BIG;
    return {
      bones: new Float32Array(file, next(bones * 4), bones),
      feathers: new Uint8Array(file, next(SHAPE.feathers * FEATHER), SHAPE.feathers * FEATHER),
      solid: new Uint8Array(file, next(SHAPE.solid * PIECE), SHAPE.solid * PIECE),
      big: new Int16Array(file, next(n * 6 * BIG), n * 3 * BIG),
      solidTriangles: new Uint16Array(
        file,
        next(SHAPE.solidTriangles * 6),
        SHAPE.solidTriangles * 3,
      ),
      triangles: new Uint16Array(file, next(SHAPE.triangles * 6), SHAPE.triangles * 3),
      small: new Int8Array(file, next(n * 3 * less), n * 3 * less),
      sole: new Uint8Array(file, next(n), n),
      leg: new Uint8Array(file, next(n), n),
    };
  })();
  mesh.catch(() => (mesh = undefined));
  return mesh;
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
    for (const i of [a, b, c]) {
      out[i]! += nx;
      out[i + 1]! += ny;
      out[i + 2]! += nz;
    }
  }
}

type Frame = number[];
/** The place and angle of three points: the first point, then three directions. */
function frameOf(p: ArrayLike<number>, i: number): Frame {
  const [ox, oy, oz] = [p[i]!, p[i + 1]!, p[i + 2]!];
  let [ax, ay, az] = [p[i + 3]! - ox, p[i + 4]! - oy, p[i + 5]! - oz];
  const long = Math.hypot(ax, ay, az) || 1;
  ax /= long;
  ay /= long;
  az /= long;
  const [bx, by, bz] = [p[i + 6]! - ox, p[i + 7]! - oy, p[i + 8]! - oz];
  let [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const high = Math.hypot(nx, ny, nz) || 1;
  nx /= high;
  ny /= high;
  nz /= high;
  return [
    ox,
    oy,
    oz,
    ax,
    ay,
    az,
    nx,
    ny,
    nz,
    ny * az - nz * ay,
    nz * ax - nx * az,
    nx * ay - ny * ax,
  ];
}
/** The move from one frame to another, as three rows of a turn and a shift. */
function moveBetween(a: Frame, b: Frame, out: Float32Array, at: number) {
  for (let r = 0; r < 3; r++) {
    let shift = b[r]!;
    for (let c = 0; c < 3; c++) {
      const v = b[3 + r]! * a[3 + c]! + b[6 + r]! * a[6 + c]! + b[9 + r]! * a[9 + c]!;
      out[at + r * 4 + c] = v;
      shift -= v * a[c]!;
    }
    out[at + r * 4 + 3] = shift;
  }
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
  /** The hawk's nose up, in radians. */
  pitch?: number;
  /** How solid the hawk is, and how much of its sole is still the flat gold logo. */
  shown?: number;
  gold?: number;
  /** A card over the hawk, and how solid it is. */
  card?: DOMRect;
  behind?: number;
}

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

/** A grid of points along a feather: from 0 at its root to 1 where its tip starts to round, and 2 at the end. */
function gridOf(across: number, straight: number, round: number) {
  const down = straight + round;
  const points: number[] = [];
  const triangles: number[] = [];
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      points.push((i / across) * 2 - 1, j < straight ? j / straight : 1 + (j - straight) / round);
      if (i === across || j === down) continue;
      const a = j * (across + 1) + i;
      triangles.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  return { points: new Float32Array(points), triangles: new Uint16Array(triangles) };
}

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Piece {
  program: WebGLProgram;
  uniforms: Uniforms;
  layout: WebGLVertexArrayObject;
  count: number;
  /** How many feathers, if that's what it draws. */
  copies: number;
  /** Whether it can be seen from both sides. */
  back: boolean;
}

/** Draws the hawk's 3D model on a canvas, at any size. */
export class Painter {
  private pieces: Piece[] = [];
  private feet: Float32Array;
  private normals: Float32Array;
  private feetBuffers: WebGLBuffer[] = [];
  private rest: Frame[];
  private spots: Float32Array;
  private moves = new Float32Array(BONES * 12);
  /** The points at the top of each leg, which carry its feathers. */
  private hips: [number[], number[], number[]][];
  private long: number[][];
  private air = [0, 0, 0, 0];
  private fold = 0;
  private stand = 0;
  /** How far its feet have changed for the perch, and what changes. */
  private grip = 0;
  private toe: ReturnType<typeof gripOf>;
  private view = 0;
  private pin = 0;

  private constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
    private mesh: Mesh,
  ) {
    this.feet = new Float32Array(SHAPE.points * 3);
    this.normals = new Float32Array(SHAPE.points * 3);
    this.spots = new Float32Array(BONES * 9);
    // The legs in the gliding pose, before the air moves them.
    this.settle(SHAPE.glide);
    this.toe = gripOf(this.feet, mesh.leg);
    const { leg } = mesh;
    const pick = (n: number, on: (x: number, y: number, z: number) => boolean) => {
      const found: number[] = [];
      for (let i = 0; i < SHAPE.points; i++)
        if (leg[i] === n && on(this.feet[i * 3]!, this.feet[i * 3 + 1]!, this.feet[i * 3 + 2]!))
          found.push(i);
      return found;
    };
    this.hips = [0, 1].map((n) => {
      const middle = pick(n, () => true).reduce(
        (s, i, _, all) => s + this.feet[i * 3]! / all.length,
        0,
      );
      return [
        pick(n, (_, __, z) => z > 0.24),
        pick(n, (_, __, z) => z > 0.12 && z < 0.2),
        pick(n, (x, _, z) => z > 0.2 && x > middle),
      ];
    });
    // How far each foot's point is along its leg, from the hip.
    this.long = [0, 1].map((n) => pick(n, () => true));
    this.along = new Float32Array(SHAPE.points);
    this.firm = new Float32Array(SHAPE.points);
    for (const points of this.long) {
      const depth = points.map((i) => -this.feet[i * 3 + 2]!);
      const near = depth.reduce((a, b) => Math.min(a, b));
      const far = depth.reduce((a, b) => Math.max(a, b)) - near;
      points.forEach((i, k) => {
        const swing = (d: number) => d ** 2 * (1.5 - 0.5 * d);
        const d = (depth[k]! - near) / far;
        this.along[i] = swing(d);
        this.firm[i] = swing(Math.min(1, d / 0.74));
      });
    }
    this.findParts();
    this.rest = Array.from({ length: BONES }, (_, i) => frameOf(this.spots, i * 9));
    this.setUp();
    // iOS drops the graphics of a page in the background. This puts them back.
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.setUp());
  }
  private along: Float32Array;
  /** The same on a perch, where the whole foot turns as one and stays flat. */
  private firm: Float32Array;
  /** Fails where the browser has no WebGL 2. */
  static async on(canvas: HTMLCanvasElement): Promise<Painter> {
    const loaded = await readMesh();
    const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("This browser can't draw the hawk.");
    return new Painter(canvas, gl, loaded);
  }

  private setUp() {
    const gl = this.gl;
    const { feathers, solid, solidTriangles, triangles, sole } = this.mesh;
    const programOf = (codes: [string, string]) => {
      const program = gl.createProgram()!;
      codes.forEach((code, i) => {
        const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      });
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(`The hawk can't be drawn: ${gl.getProgramInfoLog(program)}`);
      const uniforms: Uniforms = {};
      for (const name of "camera target away tilt middle lens bones fold grip air colors shown gold card behind corner".split(
        " ",
      ))
        uniforms[name] = gl.getUniformLocation(program, name);
      gl.useProgram(program);
      gl.uniform3fv(uniforms.middle!, SHAPE.middle);
      return { program, uniforms };
    };
    const buffer = (data: ArrayBufferView, use: number = gl.STATIC_DRAW) => {
      const made = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, made);
      gl.bufferData(gl.ARRAY_BUFFER, data, use);
      return made;
    };
    const order = (data: Uint16Array) => {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
    };
    const layout = () => {
      const made = gl.createVertexArray()!;
      gl.bindVertexArray(made);
      return made;
    };
    const hard = programOf([SOLID_VERTEX, SOLID_FRAGMENT]);
    const soft = programOf([FEATHER_VERTEX, FEATHER_FRAGMENT]);
    const give = (
      { program }: { program: WebGLProgram },
      name: string,
      size: number,
      type: number,
      whole: boolean,
      stride: number,
      offset: number,
      each = 0,
    ) => {
      const spot = gl.getAttribLocation(program, name);
      if (spot < 0) return;
      gl.enableVertexAttribArray(spot);
      gl.vertexAttribPointer(spot, size, type, whole, stride, offset);
      gl.vertexAttribDivisor(spot, each);
    };

    const body = layout();
    buffer(solid);
    give(hard, "at", 3, gl.SHORT, true, PIECE, 0);
    give(hard, "bone", 1, gl.UNSIGNED_BYTE, false, PIECE, 6);
    give(hard, "matter", 1, gl.UNSIGNED_BYTE, false, PIECE, 7);
    give(hard, "normal", 3, gl.BYTE, true, PIECE, 8);
    give(hard, "tint", 2, gl.UNSIGNED_BYTE, true, PIECE, 11);
    order(solidTriangles);

    const feet = layout();
    this.feetBuffers = [buffer(this.feet, gl.DYNAMIC_DRAW)];
    give(hard, "at", 3, gl.FLOAT, false, 0, 0);
    this.feetBuffers.push(buffer(this.normals, gl.DYNAMIC_DRAW));
    give(hard, "normal", 3, gl.FLOAT, false, 0, 0);
    buffer(sole);
    give(hard, "sole", 1, gl.UNSIGNED_BYTE, true, 0, 0);
    buffer(new Uint8Array(SHAPE.points).fill(5));
    give(hard, "matter", 1, gl.UNSIGNED_BYTE, false, 0, 0);
    buffer(this.toe.talon);
    give(hard, "tint", 2, gl.UNSIGNED_BYTE, true, 0, 0);
    order(triangles);

    const data = buffer(feathers);
    const plumes = (
      across: number,
      straight: number,
      round: number,
      from: number,
      copies: number,
    ): Piece => {
      const grid = gridOf(across, straight, round);
      const made = layout();
      buffer(grid.points);
      give(soft, "grid", 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      const start = from * FEATHER;
      ["root", "bend", "tip", "side"].forEach((name, i) =>
        give(soft, name, 3, gl.SHORT, true, FEATHER, start + i * 6, 1),
      );
      give(soft, "held", 4, gl.UNSIGNED_BYTE, false, FEATHER, start + 24, 1);
      ["look", "tint", "extra"].forEach((name, i) =>
        give(soft, name, 4, gl.UNSIGNED_BYTE, true, FEATHER, start + 28 + i * 4, 1),
      );
      order(grid.triangles);
      return { ...soft, layout: made, count: grid.triangles.length, copies, back: !from };
    };
    this.pieces = [
      plumes(4, 12, 7, 0, SHAPE.long),
      plumes(2, 2, 5, SHAPE.long, SHAPE.feathers - SHAPE.long),
      { ...hard, layout: body, count: solidTriangles.length, copies: 0, back: false },
      { ...hard, layout: feet, count: triangles.length, copies: 0, back: true },
    ];
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
  }

  /** Puts the feet and the parts that carry the feathers where this moment of the wingbeat has them. */
  private settle(shape: readonly number[]) {
    const { big, small, bones } = this.mesh;
    const at = this.feet;
    const count = at.length;
    const [a, b, c] = [shape[0]! / 32767, shape[1]! / 32767, shape[2]! / 32767];
    for (let i = 0; i < count; i++)
      at[i] = big[i]! * a + big[i + count]! * b + big[i + 2 * count]! * c;
    for (let k = BIG; k < SHAPE.shapes; k++) {
      const share = shape[k]! / 127;
      const from = (k - BIG) * count;
      for (let i = 0; i < count; i++) at[i]! += small[from + i]! * share;
    }
    const each = LEG * 9;
    this.spots.fill(0);
    for (let k = 0; k < SHAPE.shapes; k++)
      for (let i = 0; i < each; i++) this.spots[i]! += bones[k * each + i]! * shape[k]!;
  }
  private middleOf(points: number[]): Vec {
    const sum = [0, 0, 0];
    for (const i of points) for (let c = 0; c < 3; c++) sum[c]! += this.feet[i * 3 + c]!;
    return sum.map((v) => v / points.length) as unknown as Vec;
  }
  /** Between its feet, where they meet the perch. */
  private toes(): Vec {
    const [a, b] = this.long.map((all) => this.middleOf(all.filter((i) => this.along[i]! > 0.8)));
    return [0, 1, 2].map((c) => (a![c]! + b![c]!) / 2) as unknown as Vec;
  }
  private findParts() {
    this.hips.forEach((three, n) =>
      three.forEach((points, k) => this.spots.set(this.middleOf(points), (LEG + n) * 9 + k * 3)),
    );
  }

  /** The rig moves the body and wings. The air bends what's loose. wings.ts has the order. */
  private pose(shape: readonly number[]) {
    this.settle(shape);
    const [
      tips = 0,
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
    this.view = view;
    this.pin = pin;
    this.fold = fold;
    this.stand = stand;
    this.air = [tips, lift, sway, fan];
    const at = this.feet;
    const grip = (this.grip = Math.min(1, view * 1.25));
    if (grip)
      // On a perch the legs stand further back, under its weight.
      for (let i = 0; i < at.length; i++)
        at[i]! += (this.toe.shift[i]! - (i % 3 === 1 ? LEGS_BACK : 0)) * grip;
    if (trail)
      this.long.forEach((points, n) => {
        const [, y, z] = this.middleOf(this.hips[n]![0]);
        for (const p of points) {
          const i = p * 3;
          const t = this.along[p]! + (this.firm[p]! - this.along[p]!) * grip;
          const angle = (trail + (n ? -apart : apart)) * t;
          const [dy, dz] = [at[i + 1]! - y, at[i + 2]! - z];
          at[i]! += dz * Math.sin(swing * t);
          at[i + 1] = y + dy * Math.cos(angle) + dz * Math.sin(angle);
          at[i + 2] = z - dy * Math.sin(angle) + dz * Math.cos(angle);
        }
      });
    this.findParts();
    for (let i = 0; i < BONES; i++)
      moveBetween(this.rest[i]!, frameOf(this.spots, i * 9), this.moves, i * 12);
    if (look || nod) this.turnPart(HEAD, NECK, look, nod);
    if (breath) this.swell(BODY, CHEST, 1 + breath);
    normalsOf(at, this.mesh.triangles, this.normals);
  }

  /** Turns one part about a point: to its side, then up. */
  private turnPart(part: number, [px, py, pz]: Vec, side: number, up: number) {
    const [a, b, c, d] = [Math.cos(side), Math.sin(side), Math.cos(up), Math.sin(up)];
    const turn = [
      [a, -b, 0],
      [c * b, c * a, -d],
      [d * b, d * a, c],
    ];
    for (let r = 0; r < 3; r++) {
      const at = part * 12 + r * 4;
      const was = [this.moves[at]!, this.moves[at + 1]!, this.moves[at + 2]!];
      const now = [0, 1, 2].map((k) => was.reduce((sum, v, j) => sum + v * turn[j]![k]!, 0));
      this.moves.set(now, at);
      this.moves[at + 3]! +=
        (was[0]! - now[0]!) * px + (was[1]! - now[1]!) * py + (was[2]! - now[2]!) * pz;
    }
  }
  private swell(part: number, about: Vec, by: number) {
    for (let r = 0; r < 3; r++) {
      const at = part * 12 + r * 4;
      for (let k = 0; k < 3; k++) {
        const v = this.moves[at + k]!;
        this.moves[at + k] = v * by;
        this.moves[at + 3]! += v * (1 - by) * about[k]!;
      }
    }
  }

  draw(shot: Shot) {
    const { gl, canvas } = this;
    if (gl.isContextLost()) return;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    // Sharp on a phone or a laptop. A huge screen stops at five million pixels to stay smooth.
    const sharp = Math.min(devicePixelRatio, 3, Math.max(1, Math.sqrt(5e6 / (w * h))));
    const [across, down] = [Math.round(w * sharp), Math.round(h * sharp)];
    if (canvas.width !== across || canvas.height !== down) {
      canvas.width = across;
      canvas.height = down;
    }
    gl.viewport(0, 0, across, down);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.pose(shot.shape);
    [this.feet, this.normals].forEach((data, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.feetBuffers[i]!);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    });

    const { view, pin } = this;
    const scale = (shot.size / 160) * (shot.near ?? 1);
    const focal = SHAPE.focal * scale;
    const turn = shot.turn ?? turnBetween(SHAPE.behind, PERCH, view);
    const far = shot.far ?? SHAPE.far;
    const target = shot.target ?? HOME;
    const lean = (shot.pitch ?? 0) + this.stand;
    const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
    // Its body sits a little left of the middle of its wings.
    let x = shot.x - 5.1 * scale * (shot.moved ?? 1);
    let y = shot.y;
    if (pin) {
      // Its feet hold the perch, however the rest of it moves.
      const [px, py, pz] = this.toes();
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
    let last: WebGLProgram | undefined;
    for (const { program, uniforms: u, layout, count, copies, back } of this.pieces) {
      if (program !== last) {
        gl.useProgram(program);
        gl.uniform4f(u.lens!, (2 * focal) / w, (2 * focal) / h, (2 * x) / w - 1, 1 - (2 * y) / h);
        gl.uniformMatrix3fv(
          u.camera!,
          false,
          [0, 1, 2].flatMap((c) => turn.map((row) => row[c]!)),
        );
        gl.uniform3fv(u.target!, target);
        gl.uniform1f(u.away!, far);
        gl.uniformMatrix3fv(u.tilt!, false, [1, 0, 0, 0, cos, sin, 0, -sin, cos]);
        gl.uniform4fv(u.bones!, this.moves);
        gl.uniform1f(u.fold!, this.fold);
        gl.uniform1f(u.grip!, this.grip);
        if (u.air) gl.uniform4fv(u.air, this.air);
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
        last = program;
      }
      gl.bindVertexArray(layout);
      // The body and the small feathers on it never show their backs.
      if (back) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);
      if (copies) gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, copies);
      else gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
  /** Browsers allow only a few of these at once. */
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
