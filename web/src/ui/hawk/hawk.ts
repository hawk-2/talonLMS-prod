import { calm, isLook, readFrames, wide, type Look } from "./looks.ts";
import { WIDE } from "./wide.ts";

/** The hawk is drawn for a box this wide at its smallest, in the page header. */
export const BOX = 160;
const FRAME_MS = 1000 / 30;
const REST_MS = 4200;
/** One steady wingbeat takes 24 of these. */
const FLAP_MS = 36;

/** The desktop images' own width. */
const BIG_WIDTH = 1700 * WIDE.flight[2]!;

let kept: { key: string; frames: Promise<ImageBitmap[]> } | undefined;
function framesFor(look: Look, big: boolean) {
  const key = `${look}${big ? "-big" : ""}`;
  if (kept?.key !== key) {
    const need = Math.min(1.5 * innerHeight, innerWidth) * Math.min(devicePixelRatio, 2);
    const frames = big
      ? readFrames(`/hawk/${look}-flight-wide.bin`, need < BIG_WIDTH ? need : undefined)
      : readFrames(`/hawk/${look}-flight.bin`);
    kept = { key, frames };
    frames.catch(() => (kept = undefined));
  }
  return kept.frames;
}

let arriving = -Infinity;
let leftFrom: DOMRect | undefined;
/** The next hawk on the page flies there from the header's, or from where a header's hawk would be. */
export function hawkArrives(from?: DOMRect) {
  arriving = performance.now();
  leftFrom = from?.width ? from : undefined;
}

/**
 * The hawk gliding in place, with a soft wingbeat now and then. With `flaps` it never stops beating on
 * a wide screen, `still` holds it for the opening, and `big` uses the desktop images. It never takes a
 * tap.
 */
export class TalonHawk extends HTMLElement {
  static observedAttributes = ["look", "still", "big"];
  private canvas = document.createElement("canvas");
  private frames: ImageBitmap[] = [];
  private rest?: ReturnType<typeof setTimeout>;
  private ticket = 0;
  private entering = false;

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" }).append(this.canvas);
      this.canvas.style.cssText = "position:absolute;width:100%;height:100%";
    }
    const arrives = performance.now() - arriving < 1000 && !calm();
    arriving = -Infinity;
    void this.load();
    if (arrives) requestAnimationFrame(() => this.flyDown());
  }
  disconnectedCallback() {
    this.ticket++;
    clearTimeout(this.rest);
  }
  attributeChangedCallback() {
    if (this.isConnected && this.shadowRoot) void this.load();
  }
  private async load() {
    const look = this.getAttribute("look");
    const ticket = ++this.ticket;
    clearTimeout(this.rest);
    if (!isLook(look)) return;
    try {
      let big = this.hasAttribute("big");
      const frames = await framesFor(look, big).catch((problem) => {
        if (!big) throw problem;
        big = false;
        return framesFor(look, false);
      });
      if (ticket !== this.ticket) return;
      this.frames = frames;
      const [x, y, w, h] = big
        ? WIDE.flight.map((part) => `${part * 100}%`)
        : ["0", "0", "100%", "100%"];
      this.canvas.style.cssText = `position:absolute;left:${x};top:${y};width:${w};height:${h}`;
      this.draw(0);
      if (this.hasAttribute("still")) return;
      if (this.entering) this.enter();
      this.wait();
    } catch {
      /* The page works the same without its hawk. */
    }
  }
  private draw(i: number) {
    const frame = this.frames[i];
    const pen = this.canvas.getContext("2d");
    if (!frame || !pen) return;
    if (this.canvas.width !== frame.width || this.canvas.height !== frame.height) {
      this.canvas.width = frame.width;
      this.canvas.height = frame.height;
    }
    pen.clearRect(0, 0, frame.width, frame.height);
    pen.drawImage(frame, 0, 0);
  }
  /** On a wide screen, the hawk comes in from the left once its images are here. */
  flyIn() {
    this.entering = wide() && !calm();
  }
  private enter() {
    this.entering = false;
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
        duration: this.hasAttribute("big") ? 2200 : 1700,
        easing: "cubic-bezier(0.3, 0.6, 0.25, 1)",
      },
    );
  }
  /** Between pages, the hawk flies from its last spot to this one. */
  glideFrom(from: DOMRect) {
    // While the page loads, flying in comes first.
    if (calm() || this.entering) return;
    for (const old of this.getAnimations()) old.cancel();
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
  private wait() {
    if (calm()) return;
    if (this.hasAttribute("flaps") && wide()) return this.flap();
    this.rest = setTimeout(() => this.beat(), REST_MS);
  }
  private flap() {
    const ticket = this.ticket;
    const from = performance.now();
    let last = 0;
    const step = (now: number) => {
      if (ticket !== this.ticket) return;
      const beats = Math.max(0, Math.floor((now - from) / FLAP_MS));
      const i = 1 + (beats % (this.frames.length - 1));
      if (i < last && !wide()) return this.wait();
      if (i !== last) this.draw((last = i));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  private beat() {
    const ticket = this.ticket;
    const from = performance.now();
    const step = (now: number) => {
      if (ticket !== this.ticket) return;
      const i = 1 + Math.floor((now - from) / FRAME_MS);
      if (i >= this.frames.length) {
        this.draw(0);
        return this.wait();
      }
      this.draw(Math.max(1, i));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** From its spot in the header down a curve to its place here. The page fades in around it. */
  private flyDown() {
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
