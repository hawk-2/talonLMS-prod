import { SHAPE } from "./shape.ts";

/** The flight has this many moments a second. */
const PACE = 10;
/** A hawk working its hardest flies through it this much faster, and takes this long to settle into cruising. */
const HARDER = 0.4;
const SETTLE_MS = 5200;
/** Just before the top of a stroke, at the start of a run of beats. A take-off starts here. */
const READY = 0.6;
/** A moment of its glide, which is how a still hawk looks. */
const GLIDE = 57;
/** How many numbers the air has in a shape. The pose comes after them. */
const AIR = 6;

/**
 * What the air does to the loose parts, in radians: the tail's lift, sway and spread, how far the legs
 * trail, how far apart the two are in their swing, and their sway. The flight moves the tail by itself.
 */
function air(beat: number, wind: number): number[] {
  // Three slow waves that never line up, so it doesn't look like a loop.
  const gust =
    0.5 * Math.sin(wind * 0.0011) +
    0.3 * Math.sin(wind * 0.0019 + 1) +
    0.2 * Math.sin(wind * 0.0031);
  // The legs lag a little behind the body as each stroke lifts it.
  return [0, 0, 0, 0.3 + 0.2 * beat + 0.05 * gust, 0.05 * beat, 0.08 * gust];
}

export const smooth = (t: number) => t * t * (3 - 2 * t);

/** The hawk at a moment of its flight, on a smooth curve through the moments around it. */
function flightAt(head: number): number[] {
  const all = SHAPE.flight;
  const from = Math.floor(head);
  const t = head - from;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => all[(from + k + all.length) % all.length]!);
  return b!.map((v, k) => {
    const [p, r, s] = [a![k]!, c![k]!, d![k]!];
    return v + 0.5 * t * (r - p + t * (2 * p - 5 * v + 4 * r - s + t * (3 * (v - r) + s - p)));
  });
}

const part = (t: number, from: number, to: number) =>
  smooth(Math.min(1, Math.max(0, (t - from) / (to - from))));

/** How upright a hawk stands on its perch, in radians. */
const STAND = 0.72;
/** How long before it touches down the hawk starts to brake, and how long it takes to get going again. */
export const BRAKE_MS = 650;
export const LEAVE_MS = 380;
/**
 * What a hawk on its perch looks at, one after another. It turns its head fast and then holds it. Below 0 is
 * to its right, where its eye shows.
 */
const GLANCES = [-0.25, -0.6, -0.6, 0.1, -0.4, -0.1, -0.7, 0.5, -0.3, -0.5];
const GLANCE_MS = 2300;
const SHRUG_MS = 13000;

/** In the air it looks to its right for a moment, this far and this often. */
const LOOK = -0.5;
const LOOK_MS = 8000;
const lookRight = (wind: number) => {
  const t = wind % LOOK_MS;
  return LOOK * part(t, 3000, 3350) * (1 - part(t, 5400, 5750));
};

/**
 * How a hawk holds itself `ms` after touching down, or before it if that's negative: how far its beat
 * has stopped, then what the air does and the pose, in the painter's order.
 */
function perched(ms: number): { stopped: number; pose: number[] } {
  const brake = part(ms, -BRAKE_MS, -120);
  const down = part(ms, -40, 420);
  // It leans far back to brake, tips forward as it lands, then settles.
  const stand =
    (STAND + 0.42 * (1 - part(ms, -60, 330))) * brake -
    0.17 * part(ms, 60, 330) * (1 - part(ms, 330, 900));
  const rest = Math.max(0, ms);
  const settled = part(ms, 700, 1500);
  const at = rest / GLANCE_MS;
  const glance = (n: number) => GLANCES[n % GLANCES.length]!;
  const n = Math.floor(at);
  const look =
    glance(n) +
    (glance(n + 1) - glance(n)) * part((at - n) * GLANCE_MS, GLANCE_MS - 260, GLANCE_MS);
  // Now and then it lifts its wings and tucks them in again.
  const since = rest % SHRUG_MS;
  const shrug = part(since, 9000, 9260) * (1 - part(since, 9330, 9800));
  const breath = Math.sin(rest * 0.0019);
  // The legs swing out in front to take the landing.
  const reach = 0.55 * part(ms, -BRAKE_MS, -200) * (1 - part(ms, -90, 200));
  return {
    stopped: part(ms, -60, 260),
    pose: [
      -0.25 * brake * (1 - down) + settled * (0.05 + 0.02 * breath) + 0.04 * shrug,
      0.03 * settled * Math.sin(rest * 0.0007),
      0.5 * brake * (1 - down) - 0.75 * down + 0.1 * shrug,
      stand - reach,
      0,
      0,
      part(ms, 0, 540) - 0.13 * shrug,
      stand + 0.012 * settled * breath + 0.05 * shrug,
      look * settled,
      // Whatever its body does, its head stays level.
      -0.82 * stand,
      0.014 * settled * breath,
      part(ms, -BRAKE_MS, 260),
      part(ms, -BRAKE_MS, 0),
    ],
  };
}

/** The one hawk's wings. The opening and the page share them, so the beat carries over. */
class Wings {
  /** Which moment of the flight it's at. */
  private head = 0;
  private last = 0;
  /** How long the wind has blown, in milliseconds. */
  private wind = 0;
  private settled = SETTLE_MS;
  private effort = 0;

  /** Starts working at `effort`, from 0 for cruising to 1 for a take-off. */
  push(effort: number) {
    this.settled = Math.min(this.settled, SETTLE_MS * (1 - effort));
  }
  /** Wings ready for the first stroke of the opening. */
  ready(now: number) {
    this.head = READY;
    this.last = now;
    this.settled = 0;
    this.effort = 1;
  }
  /** Starts a run of beats, for a hawk that's still out of sight. */
  beat() {
    this.head = READY;
  }
  /** When it touches down, if it's on its way to a perch or on one. */
  private touch = Infinity;
  /** When it last left a perch, and how it was sitting. */
  private left = -Infinity;
  private leaving?: ReturnType<typeof perched>;

  /** Comes down on a perch at `when`. If it's on another one, it takes off first. */
  land(when: number, now = performance.now()) {
    this.fly(now);
    this.touch = when;
  }
  /** Lands no later than `when`. One that's already landing, or has, carries on. */
  landBy(when: number) {
    if (this.touch > when) this.land(when);
  }
  /** Takes off, or gives up on landing. */
  fly(now = performance.now()) {
    if (now > this.touch - BRAKE_MS) {
      this.leaving = perched(now - this.touch);
      // Its wings are folded, so they can open into the start of a stroke.
      if (this.leaving.stopped === 1) this.head = READY;
      this.left = now;
      this.push(1);
    }
    this.touch = Infinity;
  }
  /** How far the wind carries the whole hawk from its spot, in parts of its size. */
  sway(): { x: number; y: number } {
    const t = this.wind;
    const free = 1 - part(this.last - this.touch, -BRAKE_MS, 0);
    return {
      x: free * (0.013 * Math.sin(t * 0.00083) + 0.007 * Math.sin(t * 0.0019 + 1)),
      y: free * (0.011 * Math.sin(t * 0.0012 + 2) + 0.006 * Math.sin(t * 0.0027)),
    };
  }
  /** Moves on to `now`. Any number of hawks can ask in one frame. */
  at(now: number): number[] {
    // After a pause the beat picks up where it was.
    const passed = Math.min(50, Math.max(0, now - this.last));
    this.last = Math.max(now, this.last);
    this.wind += passed;
    this.settled = Math.min(SETTLE_MS, this.settled + passed);
    // It works up to a harder beat over a few frames, so its wings never snap.
    const wanted = 1 - smooth(this.settled / SETTLE_MS);
    this.effort =
      wanted > this.effort ? wanted + (this.effort - wanted) * Math.exp(-passed / 110) : wanted;
    const rate = (PACE / 1000) * (1 + HARDER * this.effort);
    this.head = (this.head + passed * rate) % SHAPE.flight.length;
    const shape = flightAt(this.head);
    shape.push(...air(shape[1]!, this.wind));
    const ms = now - this.touch;
    // The wings stay open and the hawk level while it looks.
    shape.push(0, 0, lookRight(this.wind) * (1 - part(ms, -BRAKE_MS - 350, -BRAKE_MS)));
    if (this.leaving) {
      const share = 1 - part(now, this.left, this.left + LEAVE_MS);
      if (share) blend(shape, this.leaving, share);
      else this.leaving = undefined;
    }
    if (ms > -BRAKE_MS) {
      // Braking takes hard work.
      if (ms < 0) this.push(0.75);
      blend(shape, perched(ms), 1, part(ms, -BRAKE_MS, -BRAKE_MS + 300));
    }
    return shape;
  }
}
export const wings = new Wings();

/** Moves a flying shape toward a perched one. `air` is how much of what the air does gives way. */
function blend(
  shape: number[],
  { stopped, pose }: ReturnType<typeof perched>,
  share: number,
  air = share,
) {
  for (let k = 0; k < SHAPE.shapes; k++)
    shape[k]! += ((SHAPE.glide[k] ?? 0) - shape[k]!) * stopped * share;
  pose.forEach((v, i) => {
    const k = SHAPE.shapes + i;
    const was = shape[k] ?? 0;
    shape[k] = i < AIR ? was + (v - was) * air : was + v * share;
  });
}

/** A hawk on its perch, as it is once it has settled. */
export function resting(): number[] {
  const shape = [...SHAPE.glide, ...new Array<number>(AIR).fill(0)];
  blend(shape, perched(1600), 1);
  return shape;
}

/** A hawk gliding with its wings held out. */
export function gliding(): number[] {
  const shape = [...SHAPE.flight[GLIDE]!];
  shape.push(...air(shape[1]!, 0));
  return shape;
}
