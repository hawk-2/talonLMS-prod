import { calm, isLook, picture, wide } from "./looks.ts";
import { NEAR, Painter } from "./painter.ts";
import { SHAPE } from "./shape.ts";
import { BRAKE_MS, gliding, LEAVE_MS, resting, smooth, wings } from "./wings.ts";

/** The hawk is drawn for a box this wide at its smallest, in the page header. */
export const BOX = 160;
/** Its wings reach past its box on a hard beat, so its canvas does too. Parts of the box. */
const ROOM = { left: 0.12, top: 0.06, width: 1.24, height: 1.12 };
/** One that lands is drawn larger, so its wings need the room. */
const LANDING_ROOM = { left: 0.6, top: 0.4, width: 2.2, height: 1.6 };

let arriving = -Infinity;
let leftFrom: DOMRect | undefined;
/** How large the hawk on the last page was drawn in its box. */
let leftNear = 1;
/** The next hawk on the page flies there from the header's, or from where a header's hawk would be. */
export function hawkArrives(from?: DOMRect) {
  arriving = performance.now();
  leftFrom = from?.width ? from : undefined;
}

/**
 * The hawk in its place on a page. During a Flight it beats its wings and glides in turn, and the
 * wind moves it about. One that `rests` flies in the same way, then lands. Either flies in again when the
 * student comes back to Talon. One that's `mirrored` sits facing left. `still` holds it for the opening and `big` gives it longer to fly in. It
 * never takes a tap.
 */
export class TalonHawk extends HTMLElement {
  static observedAttributes = ["look", "still"];
  private canvas = document.createElement("canvas");
  private loading?: Promise<Painter>;
  private painter?: Painter;
  private ticket = 0;
  private entering = false;
  private get rests() {
    return this.hasAttribute("rests");
  }
  private get near() {
    return this.rests ? NEAR : 1;
  }
  private get room() {
    return this.rests ? LANDING_ROOM : ROOM;
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      const mirror = document.createElement("style");
      mirror.textContent = ":host([mirrored]) :is(canvas, img) { transform: scaleX(-1); }";
      this.attachShadow({ mode: "open" }).append(mirror, this.canvas);
      const part = (v: number) => `${v * 100}%`;
      const { left, top, width, height } = this.room;
      this.canvas.style.cssText = `position:absolute;left:${part(-left)};top:${part(-top)};width:${part(width)};height:${part(height)}`;
    }
    const arrives = performance.now() - arriving < 1000 && !calm();
    arriving = -Infinity;
    void this.load();
    document.addEventListener("visibilitychange", this.seen);
    if (arrives) requestAnimationFrame(() => this.flyDown());
    // The header's hawk is told when to fly in. The one on a night page comes in as the page does.
    else if (this.closest(".hawk-slot")) this.flyIn();
  }
  disconnectedCallback() {
    leftNear = this.near;
    this.ticket++;
    this.loading?.then((painter) => painter.close()).catch(() => {});
    this.loading = this.painter = undefined;
    // A canvas that let go of its graphics can't get them back, so the next visit starts a new one.
    const fresh = this.canvas.cloneNode() as HTMLCanvasElement;
    this.canvas.replaceWith(fresh);
    this.canvas = fresh;
    document.removeEventListener("visibilitychange", this.seen);
  }
  /**
   * It's out of sight while the page is, so the app switcher and the first frame back don't show it
   * already in place.
   */
  private seen = () => {
    const moves = !this.hasAttribute("still") && !calm();
    if (document.visibilityState === "hidden") {
      if (moves) this.style.visibility = "hidden";
      return;
    }
    const away = this.style.visibility === "hidden";
    this.style.visibility = "";
    if (away && moves) this.flyIn();
  };
  attributeChangedCallback() {
    if (this.isConnected && this.shadowRoot) void this.load();
  }
  private async load() {
    const ticket = ++this.ticket;
    if (!isLook(this.getAttribute("look"))) return;
    this.drawn = "";
    // The opening brings this one in.
    const still = this.hasAttribute("still");
    if (still) this.entering = false;
    if (!this.loading) {
      this.loading = Painter.on(this.canvas);
      this.canvas.addEventListener("webglcontextrestored", () => (this.drawn = ""));
    }
    let painter: Painter;
    try {
      painter = await this.loading;
    } catch {
      if (ticket === this.ticket) this.standIn();
      return;
    }
    if (ticket !== this.ticket) return;
    this.painter = painter;
    if (still) return;
    if (this.entering) this.enter();
    const step = (now: number) => {
      if (ticket !== this.ticket) return;
      this.show(now);
      requestAnimationFrame(step);
    };
    step(performance.now());
  }
  /** Draws this moment. The opening calls it to hand over without a gap. */
  show(now = performance.now()) {
    if (!calm()) return this.paint(wings.at(now), wings.sway(), this.turned(now));
    // A still hawk looks the same from one frame to the next.
    const size = `${this.canvas.clientWidth} ${this.canvas.clientHeight} ${devicePixelRatio}`;
    if (size === this.drawn) return;
    this.drawn = size;
    this.paint(this.rests ? resting() : gliding(), { x: 0, y: 0 });
  }
  /** When it turns to face the other way, on its way across. */
  private turning?: { from: number; to: number };
  /** How far round it is: 1 when it's seen from dead behind, and 0 when it faces its old way or its new one. */
  private turned(now: number): number {
    if (!this.turning) return 0;
    const { from, to } = this.turning;
    const part = Math.min(1, Math.max(0, (now - from) / (to - from)));
    if (part === 1) this.turning = undefined;
    this.canvas.style.transform =
      part < 0.5 ? `scaleX(${this.hasAttribute("mirrored") ? 1 : -1})` : "";
    // It eases into the turn and out of it, and never stops halfway.
    const round = smooth(part);
    return 1 - Math.abs(2 * round - 1);
  }
  /** The size a still hawk was last drawn at. */
  private drawn = "";
  private paint(shape: number[], sway: { x: number; y: number }, straight = 0) {
    const look = this.getAttribute("look");
    const size = this.clientWidth;
    if (!isLook(look) || !size) return;
    // What one side does and the other doesn't: in its flight, then the tail's sway and the legs'.
    for (let i = 1; i <= SHAPE.odd; i++) shape[SHAPE.shapes - 1 - i]! *= 1 - straight;
    for (const i of [1, 4, 5]) shape[SHAPE.shapes + i]! *= 1 - straight;
    this.painter?.draw({
      look,
      straight,
      shape,
      size,
      near: this.near,
      x: (0.5 + this.room.left + sway.x * (1 - straight)) * size,
      y: (0.5 + this.room.top + sway.y) * size,
    });
  }
  /** Where the browser can't draw the model, a picture of the hawk holds its place. */
  private standIn() {
    const img = this.shadowRoot!.querySelector("img") ?? document.createElement("img");
    img.src = picture(this.getAttribute("look"));
    img.alt = "";
    img.style.cssText = "position:absolute;left:4%;top:30%;width:92%";
    this.shadowRoot!.append(img);
  }
  /** The hawk comes in from the left, as soon as its model is here. */
  flyIn() {
    this.entering = !calm();
    if (this.entering && this.painter && !this.hasAttribute("still")) this.enter();
  }
  /** Where the opening leaves off, a hawk that rests is about to land. */
  settle() {
    if (calm()) return;
    if (this.rests) wings.landBy(performance.now() + 700);
    else wings.fly();
    this.show();
  }
  /** Starts a flight to its place that takes this long. One at a time. */
  private setOff(ms: number) {
    for (const old of this.getAnimations()) old.cancel();
    const now = performance.now();
    if (this.rests) wings.land(now + ms, now);
    else wings.fly(now);
  }
  private enter() {
    this.entering = false;
    const duration = !wide() ? 1300 : this.hasAttribute("big") ? 2200 : 1700;
    this.setOff(duration);
    wings.beat();
    // It works its way in, then settles.
    wings.push(0.6);
    const box = this.getBoundingClientRect();
    const away = -(box.right + box.width * (this.rests ? 0.4 : 0.1));
    this.animate(
      [
        {
          transform: `translate(${away}px, ${box.height * 0.16}px) scale(${this.rests ? 1 : 0.82})`,
        },
        {
          transform: `translate(${away * 0.36}px, ${box.height * 0.1}px) scale(${this.rests ? 1 : 0.92})`,
          offset: 0.45,
        },
        { transform: "none" },
      ],
      { duration, easing: "cubic-bezier(0.3, 0.6, 0.25, 1)" },
    );
  }
  /** Between pages, the hawk flies from its last spot to this one. */
  glideFrom(from: DOMRect) {
    // While the page loads, flying in comes first.
    if (calm() || this.entering) return;
    const box = this.getBoundingClientRect();
    const dx = from.x + from.width / 2 - (box.x + box.width / 2);
    const dy = from.y + from.height / 2 - (box.y + box.height / 2);
    if (!box.width || !from.width || Math.hypot(dx, dy) + Math.abs(from.width - box.width) < 2)
      return;
    this.setOff(1100);
    const easing = "cubic-bezier(0.45, 0, 0.2, 1)";
    this.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], {
      duration: 1100,
      easing,
    });
    // It's the right size well before it lands.
    this.animate([{ scale: from.width / box.width }, { scale: 1 }], { duration: 560, easing });
  }
  /**
   * Up and over from its last perch to this one, which faces the other way. It turns in the air. Halfway
   * round, its two sides look alike, and that's when its picture flips.
   */
  crossFrom(from: DOMRect, ms: number) {
    this.entering = false;
    this.setOff(ms);
    const box = this.getBoundingClientRect();
    const dx = from.x + from.width / 2 - (box.x + box.width / 2);
    const dy = from.y + from.height / 2 - (box.y + box.height / 2);
    const path = Array.from({ length: 21 }, (_, k) => {
      const t = k / 20;
      const left = 1 - t * t * (3 - 2 * t);
      const rise = Math.sin(Math.PI * t) ** 1.5 * box.height * 0.2;
      const size = 1 + (from.width / box.width - 1) * left;
      return { transform: `translate(${dx * left}px, ${dy * left - rise}px) scale(${size})` };
    });
    this.animate(path, { duration: ms });
    const now = performance.now();
    // Between its take-off and its braking.
    this.turning = { from: now + LEAVE_MS, to: now + ms - BRAKE_MS };
    this.show(now);
  }
  /** From its spot in the header down a curve to its place here. The page fades in around it. */
  private flyDown() {
    this.setOff(1150);
    const box = this.getBoundingClientRect();
    if (!box.width) return;
    const from = leftFrom ?? new DOMRect(innerWidth / 2 - BOX / 2, 146 - BOX / 2, BOX, BOX);
    const dx = from.x + from.width / 2 - (box.left + box.width / 2);
    const dy = from.y + from.height / 2 - (box.top + box.height / 2);
    const small = (from.width * (leftFrom ? leftNear : this.near)) / (box.width * this.near);
    const path = Array.from({ length: 21 }, (_, k) => {
      const t = k / 20;
      const left = 1 - t * t * (3 - 2 * t);
      const grown = this.rests ? Math.min(1, t / 0.55) : t;
      const size = 1 + (small - 1) * (1 - grown * grown * (3 - 2 * grown));
      const sway = -46 * Math.sin(2 * Math.PI * t) * (1 - t / 2);
      return {
        transform: `translate(${dx * left + sway}px, ${dy * left}px) scale(${size})`,
      };
    });
    this.animate(path, { duration: 1150 });
    for (const part of this.closest(".stage")?.children ?? [])
      if (!part.contains(this))
        part.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 380,
          delay: 420,
          easing: "ease-out",
          fill: "backwards",
        });
  }
}
customElements.define("talon-hawk", TalonHawk);
