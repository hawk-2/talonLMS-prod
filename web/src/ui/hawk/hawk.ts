import { calm, isLook, readFrames, type Look } from "./looks.ts";

/** The hawk is drawn for a box this wide at its smallest, in the page header. */
export const BOX = 160;
const FRAME_MS = 1000 / 30;
const REST_MS = 4200;

let kept: { look: Look; frames: Promise<ImageBitmap[]> } | undefined;
function framesFor(look: Look) {
  if (kept?.look !== look) {
    const frames = readFrames(`/hawk/${look}-flight.bin`);
    kept = { look, frames };
    frames.catch(() => (kept = undefined));
  }
  return kept.frames;
}

let arriving = 0;
/** The next hawk on the page flies down from the header instead of being there already. */
export const hawkArrives = () => (arriving = performance.now());

/** The hawk gliding in place, with a soft wingbeat now and then. It never takes a tap. */
export class TalonHawk extends HTMLElement {
  static observedAttributes = ["look"];
  private canvas = document.createElement("canvas");
  private frames: ImageBitmap[] = [];
  private rest?: ReturnType<typeof setTimeout>;
  private ticket = 0;

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" }).append(this.canvas);
      this.canvas.style.cssText = "display:block;width:100%;height:100%";
    }
    const arrives = performance.now() - arriving < 1000 && !calm();
    arriving = 0;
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
      const frames = await framesFor(look);
      if (ticket !== this.ticket) return;
      this.frames = frames;
      this.draw(0);
      this.wait();
    } catch {
      /* The page works the same without its hawk. */
    }
  }
  private draw(i: number) {
    const frame = this.frames[i];
    const pen = this.canvas.getContext("2d");
    if (!frame || !pen) return;
    if (this.canvas.width !== frame.width) this.canvas.width = this.canvas.height = frame.width;
    pen.clearRect(0, 0, frame.width, frame.width);
    pen.drawImage(frame, 0, 0);
  }
  private wait() {
    if (!calm()) this.rest = setTimeout(() => this.beat(), REST_MS);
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
    const dx = innerWidth / 2 - (box.left + box.width / 2);
    const dy = 146 - (box.top + box.height / 2);
    const small = BOX / box.width;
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
