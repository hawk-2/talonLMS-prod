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
in vec3 spot; in float facing; in vec3 part; in float talon;
uniform vec3 colors[9]; uniform float line; uniform float fold; uniform float grip; uniform float shade;
uniform float shown; uniform float gold; uniform vec4 card; uniform float behind; uniform float corner;
out vec4 paint;
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * t * (t * (6.0 * t - 15.0) + 10.0); }
float cut(float at, float x) { float soft = max(fwidth(x), 1e-4) * 0.75; return smoothstep(at - soft, at + soft, x); }
const vec3 GOLD = vec3(0.888, 0.509, 0.147);
void main() {
  vec3 mantle = colors[0], wing = colors[1], end = colors[2], belly = colors[3], pale = colors[4], ends = colors[5], ink = colors[6], bill = colors[7], tail = colors[8];
  vec3 c = ink;
  if (line == 0.0) {
    float out_ = abs(spot.x), y = spot.y, far = sm(0.45, 1.8, out_);
    // A closing wing's underside takes the color of its top.
    float under = (1.0 - sm(-0.95, 0.15, facing)) * (1.0 - part.y * smoothstep(0.0, 0.6, fold)) * (1.0 - sm(0.21, 0.53, y));
    float rear = smoothstep(-0.29, -0.43, y) * (1.0 - part.y);
    c = mix(mix(mix(wing, end, far), tail, rear), mix(mix(pale, ends, far), tail, 0.35 * rear), under);
    c = mix(c, mix(mantle, belly, under), (1.0 - sm(0.08, 0.24, out_)) * sm(-0.37, -0.17, y) * 0.55);
    // The side away from the sun.
    c = mix(c, ink, 0.38 * shade * (1.0 - sm(-0.5, -0.05, spot.x)));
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
  "camera target away tilt middle lens line fold grip shade colors shown gold card behind corner";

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
    gl.enable(gl.CULL_FACE);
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
      gl.cullFace(line ? gl.FRONT : gl.BACK);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
  /** Browsers allow only a few of these at once. */
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
