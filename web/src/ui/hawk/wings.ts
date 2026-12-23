import { SHAPE } from "./shape.ts";

/** A beat takes this long at full effort, and this long cruising. */
const HARD_MS = 860;
const CRUISE_MS = 1500;
/** A hawk working its hardest takes this long to settle into cruising. */
const SETTLE_MS = 5200;
/** Just before the top of the stroke, with its wings about where the opening's first pose has them. */
const READY = 5.5;
const TURN = 2 * Math.PI;
/** How far the long feathers at the wingtips bend with the air, in radians, and how far behind the wing they are. */
const HARD_BEND = 0.46;
const SOFT_BEND = 0.3;
const LAG = 0.4;

/**
 * What the air does to the loose parts, in radians: the wingtips' bend, the tail's lift, sway and
 * spread, how far the legs trail, how far apart the two are in their swing, and their sway.
 */
function air(angle: number, bend: number, wind: number): number[] {
  // Three slow waves that never line up, so it doesn't look like a loop.
  const gust =
    0.5 * Math.sin(wind * 0.0011) +
    0.3 * Math.sin(wind * 0.0019 + 1) +
    0.2 * Math.sin(wind * 0.0031);
  const effort = bend / SOFT_BEND;
  return [
    // The tips curl up as the wing pushes down, and droop as it lifts.
    bend * Math.sin(angle - LAG),
    0.15 * effort * Math.sin(angle - 1.3) + 0.05 * gust,
    0.16 * gust,
    0.14 + 0.12 * Math.sin(angle - 0.6),
    0.3 + 0.15 * effort * Math.sin(angle - 1.7) + 0.07 * gust,
    0.07 * Math.cos(angle - 1.7),
    0.12 * gust,
  ];
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The shape of one wingbeat at an angle around it. Sums of waves, so it never jumps. */
function stroke(
  waves: readonly (readonly number[])[],
  angle: number,
  share: number,
  out: number[],
) {
  for (let k = 0; k < out.length; k++) {
    let v = waves[0]![k]!;
    for (let h = 1; h * 2 < waves.length; h++)
      v += waves[h * 2 - 1]![k]! * Math.cos(h * angle) + waves[h * 2]![k]! * Math.sin(h * angle);
    out[k]! += v * share;
  }
}

/** The one hawk's wings. The opening and the page share them, so the beat carries over. */
class Wings {
  private angle = 0;
  private last = 0;
  /** How long the wind has blown, in milliseconds. */
  private wind = 0;
  private settled = SETTLE_MS;

  /** Starts working at `effort`, from 0 for cruising to 1 for a take-off. */
  push(effort: number) {
    this.settled = Math.min(this.settled, SETTLE_MS * (1 - effort));
  }
  /** Wings ready for the first stroke of the opening. */
  ready(now: number) {
    this.angle = READY;
    this.last = now;
    this.settled = 0;
  }
  /** How far the wind carries the whole hawk from its spot, in parts of its size. */
  sway(): { x: number; y: number } {
    const t = this.wind;
    return {
      x: 0.013 * Math.sin(t * 0.00083) + 0.007 * Math.sin(t * 0.0019 + 1),
      y: 0.011 * Math.sin(t * 0.0012 + 2) + 0.006 * Math.sin(t * 0.0027),
    };
  }
  /** Moves on to `now`. Any number of hawks can ask in one frame. */
  at(now: number): number[] {
    // After a pause the beat picks up where it was.
    const passed = Math.min(50, Math.max(0, now - this.last));
    this.last = Math.max(now, this.last);
    this.wind += passed;
    this.settled = Math.min(SETTLE_MS, this.settled + passed);
    const effort = 1 - smooth(this.settled / SETTLE_MS);
    this.angle =
      (this.angle + (TURN * passed) / (CRUISE_MS + (HARD_MS - CRUISE_MS) * effort)) % TURN;
    const shape = new Array<number>(SHAPE.shapes).fill(0);
    stroke(SHAPE.full, this.angle, effort, shape);
    stroke(SHAPE.soft, this.angle, 1 - effort, shape);
    shape.push(...air(this.angle, SOFT_BEND + (HARD_BEND - SOFT_BEND) * effort, this.wind));
    return shape;
  }
}
export const wings = new Wings();

/** One soft beat, from 0 to 1. It starts and ends with the wings held out, which is how a still hawk looks. */
export function softBeat(part: number): number[] {
  const shape = new Array<number>(SHAPE.shapes).fill(0);
  stroke(SHAPE.soft, TURN * smooth(part), 1, shape);
  shape.push(...air(TURN * smooth(part), SOFT_BEND, 0));
  return shape;
}
