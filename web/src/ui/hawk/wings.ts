import { SHAPE } from "./shape.ts";

/** A beat takes this long at full effort, and this long cruising. */
const HARD_MS = 860;
const CRUISE_MS = 1500;
/** A hawk working its hardest takes this long to settle into cruising. */
const SETTLE_MS = 5200;
/** Just before the top of the stroke, with its wings about where the opening's first pose has them. */
const READY = 5.5;
const TURN = 2 * Math.PI;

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
  /** Moves on to `now`. Any number of hawks can ask in one frame. */
  at(now: number): number[] {
    // After a pause the beat picks up where it was.
    const passed = Math.min(50, Math.max(0, now - this.last));
    this.last = Math.max(now, this.last);
    this.settled = Math.min(SETTLE_MS, this.settled + passed);
    const effort = 1 - smooth(this.settled / SETTLE_MS);
    this.angle =
      (this.angle + (TURN * passed) / (CRUISE_MS + (HARD_MS - CRUISE_MS) * effort)) % TURN;
    const shape = new Array<number>(SHAPE.shapes).fill(0);
    stroke(SHAPE.full, this.angle, effort, shape);
    stroke(SHAPE.soft, this.angle, 1 - effort, shape);
    return shape;
  }
}
export const wings = new Wings();

/** One soft beat, from 0 to 1. It starts and ends with the wings held out. */
export function softBeat(part: number): number[] {
  const shape = new Array<number>(SHAPE.shapes).fill(0);
  stroke(SHAPE.soft, TURN * smooth(part), 1, shape);
  return shape;
}
