import { calm, isLook, picture, wide } from "./looks.ts";
import { Painter } from "./painter.ts";
import { softBeat, wings } from "./wings.ts";

/** The hawk is drawn for a box this wide at its smallest, in the page header. */
export const BOX = 160;
const REST_MS = 4200;
const BEAT_MS = 1500;
/** Its wings reach past its box on a hard beat, so its canvas does too. Parts of the box. */
const ROOM = { left: 0.12, top: 0.04, width: 1.24, height: 1.08 };

let arriving = -Infinity;
let leftFrom: DOMRect | undefined;
/** The next hawk on the page flies there from the header's, or from where a header's hawk would be. */
export function hawkArrives(from?: DOMRect) {
  arriving = performance.now();
  leftFrom = from?.width ? from : undefined;
}

/**
 * The hawk gliding in place, with a soft wingbeat now and then. With `flaps` it beats slowly without
 * stopping, and it flies in again when the student comes back to Talon. `still` holds it for the
 * opening and `big` gives it longer to fly in. It never takes a tap.
 */
export class TalonHawk extends HTMLElement {
  static observedAttributes = ["look", "still"];
  private canvas = document.createElement("canvas");
  private loading?: Promise<Painter>;
  private painter?: Painter;
  private ticket = 0;
  private entering = false;

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" }).append(this.canvas);
      const part = (v: number) => `${v * 100}%`;
      this.canvas.style.cssText = `position:absolute;left:${part(-ROOM.left)};top:${part(-ROOM.top)};width:${part(ROOM.width)};height:${part(ROOM.height)}`;
    }
    const arrives = performance.now() - arriving < 1000 && !calm();
    arriving = -Infinity;
    void this.load();
    document.addEventListener("visibilitychange", this.seen);
    if (arrives) requestAnimationFrame(() => this.flyDown());
  }
  disconnectedCallback() {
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
    if (!this.hasAttribute("flaps")) return;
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
    this.gliding = false;
    if (!this.loading) {
      this.loading = Painter.on(this.canvas);
      this.canvas.addEventListener("webglcontextrestored", () => (this.gliding = false));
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
    if (this.hasAttribute("still")) return;
    if (this.entering) this.enter();
    const from = performance.now();
    const step = (now: number) => {
      if (ticket !== this.ticket) return;
      this.show(now, now - from);
      requestAnimationFrame(step);
    };
    step(from);
  }
  /** Draws this moment. The opening calls it to hand over without a gap. */
  show(now = performance.now(), passed = 0) {
    if (this.hasAttribute("flaps") && !calm()) return this.paint(wings.at(now));
    const into = calm() ? -1 : (passed % (REST_MS + BEAT_MS)) - REST_MS;
    // Gliding looks the same from one frame to the next.
    if (into < 0 && this.gliding && !this.resized()) return;
    this.gliding = into < 0;
    this.paint(softBeat(Math.max(0, into) / BEAT_MS));
  }
  private gliding = false;
  private size = "";
  private resized() {
    const size = `${this.canvas.clientWidth} ${this.canvas.clientHeight} ${devicePixelRatio}`;
    return size !== this.size && !!(this.size = size);
  }
  private paint(shape: readonly number[]) {
    const look = this.getAttribute("look");
    const size = this.clientWidth;
    if (!isLook(look) || !size) return;
    this.painter?.draw({
      look,
      shape,
      size,
      x: (0.5 + ROOM.left) * size,
      y: (0.5 + ROOM.top) * size,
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
  /** One flight at a time. */
  private land() {
    for (const old of this.getAnimations()) old.cancel();
  }
  private enter() {
    this.entering = false;
    this.land();
    // It works its way in, then settles.
    wings.push(0.6);
    const box = this.getBoundingClientRect();
    const away = -(box.right + box.width * 0.1);
    this.animate(
      [
        { transform: `translate(${away}px, ${box.height * 0.16}px) scale(0.82)` },
        {
          transform: `translate(${away * 0.36}px, ${box.height * 0.1}px) scale(0.92)`,
          offset: 0.45,
        },
        { transform: "none" },
      ],
      {
        duration: !wide() ? 1300 : this.hasAttribute("big") ? 2200 : 1700,
        easing: "cubic-bezier(0.3, 0.6, 0.25, 1)",
      },
    );
  }
  /** Between pages, the hawk flies from its last spot to this one. */
  glideFrom(from: DOMRect) {
    // While the page loads, flying in comes first.
    if (calm() || this.entering) return;
    this.land();
    const box = this.getBoundingClientRect();
    const dx = from.x + from.width / 2 - (box.x + box.width / 2);
    const dy = from.y + from.height / 2 - (box.y + box.height / 2);
    if (!box.width || !from.width || Math.hypot(dx, dy) + Math.abs(from.width - box.width) < 2)
      return;
    this.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${from.width / box.width})` },
        { transform: "none" },
      ],
      { duration: 900, easing: "cubic-bezier(0.45, 0, 0.2, 1)" },
    );
  }
  /** From its spot in the header down a curve to its place here. The page fades in around it. */
  private flyDown() {
    this.land();
    const box = this.getBoundingClientRect();
    if (!box.width) return;
    const from = leftFrom ?? new DOMRect(innerWidth / 2 - BOX / 2, 146 - BOX / 2, BOX, BOX);
    const dx = from.x + from.width / 2 - (box.left + box.width / 2);
    const dy = from.y + from.height / 2 - (box.top + box.height / 2);
    const small = from.width / box.width;
    const path = Array.from({ length: 21 }, (_, k) => {
      const t = k / 20;
      const left = 1 - t * t * (3 - 2 * t);
      const sway = -46 * Math.sin(2 * Math.PI * t) * (1 - t / 2);
      return {
        transform: `translate(${dx * left + sway}px, ${dy * left}px) scale(${1 + (small - 1) * left})`,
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
