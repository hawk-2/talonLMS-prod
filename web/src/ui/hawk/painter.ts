import type { Look } from "./looks.ts";
import { SHAPE } from "./shape.ts";

type Vec = readonly [number, number, number];
/** Three rows of a rotation. */
type Turn = readonly [Vec, Vec, Vec];

/** Back, dark markings, underside, tail, feet, bars, tips. The feet stay gold: they're the logo. */
const COLORS: Record<Look, string> = {
  redtail: "96603c 4a3344 f6e3c4 c2552f f2bd6b d9a56f 1b1830",
  snow: "e9e6e4 8d93ad ffffff b9c0d6 f2bd6b c3c9da 2a3150",
  slate: "5f7fa8 2d3a5e dfe9f5 37507d f2bd6b 9db6d3 141b33",
  midnight: "4d59ad 232a5c 929cd6 f2bd6b f2bd6b 5f69a0 0c1024",
  golden: "d9992f 7a4a1e ffe9b0 8a4b1c f2bd6b f3c65f 3a2415",
  lagoon: "2f9c98 15505c cdf1ea e8875a f2bd6b 7fd0c6 0e2c3a",
  violet: "8a6cc4 43306f e9defa d86fa0 f2bd6b bda6e6 1d1538",
  rose: "cf5b6c 6d2740 ffdcd8 7c2346 f2bd6b ee9d9c 2c1024",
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

const VERTEX = `#version 300 es
in vec3 at; in vec3 normal; in vec3 rest; in float under; in vec2 kind;
uniform mat3 camera; uniform vec3 target; uniform float away; uniform mat3 tilt; uniform vec3 middle;
uniform vec4 lens; uniform vec3 low; uniform vec3 span;
out vec3 mark; out vec3 facing; out float below; out float sole; flat out int part;
void main() {
  vec3 world = tilt * (at - middle) + middle;
  vec3 seen = camera * (world - target);
  float depth = away - seen.z;
  // lens: focal length across and down, then the hawk's place, all as parts of the canvas.
  gl_Position = vec4(seen.xy * lens.xy + lens.zw * depth, depth - 0.02 - depth * 0.001, depth);
  mark = low + rest * span; facing = tilt * normal; below = under; sole = kind.y; part = int(kind.x * 255.0 + 0.5);
}`;

/** The same markings and lights the pictures in Flock and Settings were rendered with. */
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 mark; in vec3 facing; in float below; in float sole; flat in int part;
uniform vec3 colors[7]; uniform float shown; uniform float gold; uniform vec4 card; uniform float behind; uniform float corner;
out vec4 paint;
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// A stripe narrower than a pixel fades to its average, so it doesn't shimmer as the hawk moves.
float stripe(float a, float b, float x, float turns) {
  float w = fwidth(turns);
  return mix(sm(a, b, x), 0.12, sm(0.35, 1.0, w));
}
void main() {
  vec3 brown = colors[0], dark = colors[1], cream = colors[2], rust = colors[3], foot = colors[4], buff = colors[5], ink = colors[6];
  float x = abs(mark.x), y = mark.y, z = mark.z, under = sm(0.25, -0.25, below), belly = sm(0.15, -0.35, below);
  vec3 c;
  if (part >= 5) {
    c = mix(mix(brown, cream, under), ink, max(sm(1.28, 1.45, x), 0.15));
  } else if (part >= 3) {
    float back = 0.55 + 0.10 * sm(0.5, 1.2, x), fr = clamp((y - back) / (1.2 - back), 0.0, 1.0);
    float bars = 0.5 + 0.5 * cos(fr * 6.2832 * 4.2), quill = abs(fract(x * 13.0) - 0.5) * 2.0;
    float line = stripe(0.88, 0.98, quill, x * 13.0);
    vec3 top = mix(brown, dark, 0.75 * sm(0.45, 0.0, fr));
    top = mix(top, cream, 0.55 * sm(0.80, 0.95, bars) * sm(0.25, 0.5, fr));
    top = mix(top, ink, 0.45 * line * sm(0.5, 0.35, fr));
    vec3 bot = mix(cream, dark, 0.85 * sm(0.16, 0.02, fr));
    bot = mix(bot, buff, 0.55 * sm(0.72, 0.95, bars) * sm(0.1, 0.2, fr) * sm(0.9, 0.6, fr));
    bot = mix(bot, rust, 0.55 * sm(0.82, 0.98, fr));
    bot = mix(bot, brown, 0.35 * line * sm(0.5, 0.35, fr));
    c = mix(top, bot, under);
  } else if (part >= 1) {
    c = mix(foot, cream, sm(0.19, 0.23, z));
  } else {
    c = mix(brown, cream, belly);
    float speck = sm(0.35, 0.55, sin(mark.x * 95.0) * sin(y * 75.0));
    c = mix(c, brown, 0.6 * speck * belly * sm(0.75, 0.85, y) * sm(1.12, 1.02, y));
    c = mix(c, rust, sm(0.66, 0.52, y));
    c = mix(c, ink, 0.9 * sm(0.235, 0.215, y) * sm(0.17, 0.19, y));
    c = mix(c, cream, 0.8 * sm(0.165, 0.15, y));
    c = mix(c, brown * 0.8, sm(1.18, 1.28, y) * (1.0 - 0.6 * belly));
    c = mix(c, foot, sm(1.425, 1.44, y));
    c = mix(c, ink, sm(1.475, 1.495, y));
  }
  vec3 n = normalize(facing);
  vec3 light = vec3(0.09, 0.126, 0.243)
    + 3.0 / 3.1416 * vec3(0.95, 0.93, 0.95) * max(0.0, dot(n, normalize(vec3(0.2, -0.5, 1.0))))
    + 2.3 / 3.1416 * vec3(1.0, 0.76, 0.5) * max(0.0, dot(n, normalize(vec3(0.35, 0.2, -1.0))))
    + 1.8 / 3.1416 * vec3(1.0, 0.72, 0.42) * max(0.0, dot(n, normalize(vec3(0.6, -1.0, 0.25))));
  c = clamp(c * light + light * 0.012, 0.0, 1.0);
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

interface Mesh {
  rest: Uint16Array;
  big: Int16Array;
  small: Int8Array;
  triangles: Uint16Array;
  kind: Uint8Array;
}
/** How many of the shapes are stored in two bytes. The rest are small enough for one. */
const BIG = 3;
let mesh: Promise<Mesh> | undefined;
function readMesh(): Promise<Mesh> {
  mesh ??= (async () => {
    const reply = await fetch("/hawk/hawk.mesh");
    if (!reply.ok) throw new Error("The hawk didn't load.");
    const file = await reply.arrayBuffer();
    const n = SHAPE.points;
    let at = 0;
    const next = (bytes: number) => (at += bytes) - bytes;
    const rest = new Uint16Array(file, next(n * 6), n * 3);
    const big = new Int16Array(file, next(n * 6 * BIG), n * 3 * BIG);
    const triangles = new Uint16Array(file, next(SHAPE.triangles * 6), SHAPE.triangles * 3);
    const less = SHAPE.shapes - BIG;
    const small = new Int8Array(file, next(n * 3 * less), n * 3 * less);
    const parts = new Uint8Array(file, next(n), n);
    const soles = new Uint8Array(file, next(n), n);
    const kind = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
      kind[i * 2] = parts[i]!;
      kind[i * 2 + 1] = soles[i]!;
    }
    return { rest, big, small, triangles, kind };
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

export interface Shot {
  look: Look;
  /** How much of each shape to use, from wings.ts. */
  shape: readonly number[];
  /** Where the hawk is on the canvas, and how large, in CSS pixels. 160 is its size in a phone header. */
  x: number;
  y: number;
  size: number;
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
const BEHIND = turnBetween(SHAPE.behind, SHAPE.behind, 0);

/** Draws the hawk's 3D model on a canvas, at any size. */
export class Painter {
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private at: Float32Array;
  private normals: Float32Array;
  private buffers: WebGLBuffer[] = [];

  private constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
    private mesh: Mesh,
  ) {
    this.at = new Float32Array(SHAPE.points * 3);
    this.normals = new Float32Array(SHAPE.points * 3);
    this.setUp();
    // iOS drops the graphics of a page in the background. This puts them back.
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.setUp());
  }
  /** Fails where the browser has no WebGL 2. */
  static async on(canvas: HTMLCanvasElement): Promise<Painter> {
    const loaded = await readMesh();
    const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("This browser can't draw the hawk.");
    return new Painter(canvas, gl, loaded);
  }

  private setUp() {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, code] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`The hawk can't be drawn: ${gl.getProgramInfoLog(program)}`);
    gl.useProgram(program);
    for (const name of "camera target away tilt middle lens low span colors shown gold card behind corner".split(
      " ",
    ))
      this.uniforms[name] = gl.getUniformLocation(program, name);

    // Which way each point of the resting hawk faces decides if it's marked as back or belly.
    const { rest, triangles, kind } = this.mesh;
    const still = new Float32Array(rest.length);
    for (let i = 0; i < rest.length; i++)
      still[i] = SHAPE.low[i % 3]! + (rest[i]! / 65535) * SHAPE.span[i % 3]!;
    normalsOf(still, triangles, this.normals);
    const under = new Float32Array(SHAPE.points);
    for (let i = 0; i < SHAPE.points; i++) {
      const [x, y, z] = [this.normals[i * 3]!, this.normals[i * 3 + 1]!, this.normals[i * 3 + 2]!];
      under[i] = z / (Math.hypot(x, y, z) || 1);
    }
    const give = (
      name: string,
      data: ArrayBufferView,
      size: number,
      type: number,
      whole = false,
    ) => {
      const buffer = gl.createBuffer()!;
      const spot = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, whole ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(spot);
      gl.vertexAttribPointer(spot, size, type, whole, 0, 0);
      return buffer;
    };
    this.buffers = [
      give("at", this.at, 3, gl.FLOAT),
      give("normal", this.normals, 3, gl.FLOAT),
      give("rest", rest, 3, gl.UNSIGNED_SHORT, true),
      give("under", under, 1, gl.FLOAT),
      give("kind", kind, 2, gl.UNSIGNED_BYTE, true),
    ];
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.uniform3fv(this.uniforms.low!, SHAPE.low);
    gl.uniform3fv(this.uniforms.span!, SHAPE.span);
    gl.uniform3fv(this.uniforms.middle!, SHAPE.middle);
  }

  /** Puts every point where this moment of the wingbeat has it. */
  private pose(shape: readonly number[]) {
    const { big, small, triangles } = this.mesh;
    const at = this.at;
    const count = at.length;
    const [a, b, c] = [shape[0]! / 32767, shape[1]! / 32767, shape[2]! / 32767];
    for (let i = 0; i < count; i++)
      at[i] = big[i]! * a + big[i + count]! * b + big[i + 2 * count]! * c;
    for (let k = BIG; k < shape.length; k++) {
      const share = shape[k]! / 127;
      const from = (k - BIG) * count;
      for (let i = 0; i < count; i++) at[i]! += small[from + i]! * share;
    }
    normalsOf(at, triangles, this.normals);
  }

  draw(shot: Shot) {
    const { gl, canvas, uniforms: u } = this;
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
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]!);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.at);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1]!);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.normals);

    const scale = shot.size / 160;
    const focal = SHAPE.focal * scale;
    // Its body sits a little left of the middle of its wings.
    const x = shot.x - 5.1 * scale * (shot.moved ?? 1);
    gl.uniform4f(u.lens!, (2 * focal) / w, (2 * focal) / h, (2 * x) / w - 1, 1 - (2 * shot.y) / h);
    const turn = shot.turn ?? BEHIND;
    gl.uniformMatrix3fv(
      u.camera!,
      false,
      [0, 1, 2].flatMap((c) => turn.map((row) => row[c]!)),
    );
    gl.uniform3fv(u.target!, shot.target ?? HOME);
    gl.uniform1f(u.away!, shot.far ?? SHAPE.far);
    const [sin, cos] = [Math.sin(shot.pitch ?? 0), Math.cos(shot.pitch ?? 0)];
    gl.uniformMatrix3fv(u.tilt!, false, [1, 0, 0, 0, cos, sin, 0, -sin, cos]);
    gl.uniform3fv(u.colors!, palette(shot.look));
    gl.uniform1f(u.shown!, shot.shown ?? 1);
    gl.uniform1f(u.gold!, shot.gold ?? 0);
    const { card, behind = 0 } = shot;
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
    gl.drawElements(gl.TRIANGLES, SHAPE.triangles * 3, gl.UNSIGNED_SHORT, 0);
  }
  /** Browsers allow only a few of these at once. */
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
