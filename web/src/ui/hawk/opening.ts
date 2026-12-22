import { mixHex, skyAt } from "../scene/sky.ts";
import { calm, readFrames, type Look } from "./looks.ts";
import { PATH } from "./path.ts";
import { WIDE } from "./wide.ts";

const KEY = "talon-opening";
/** The logo holds for 0.47 s, then the hawk takes the rest of 2.5 s. */
const HOLD_MS = 470;
const FRAME_MS = 1000 / 30;
const FADE_MS = 160;
/** Longer than this and the student gets the app without the opening. */
const PATIENCE_MS = 1500;
/** Clear space between the hawk and the page appearing under it. */
const GAP = 12;
const SOFT = 120;
/** The opening was drawn for a header hawk this wide on a phone this tall. */
const PHONE = { hawk: 160, height: 844 };

const today = () => new Date().toDateString();

/** Once a day, and never for students who asked their device for less motion. */
export function openingDue(): boolean {
  if (calm() || document.visibilityState !== "visible") return false;
  if (new URLSearchParams(location.search).has("opening")) return true;
  try {
    return localStorage.getItem(KEY) !== today();
  } catch {
    return false;
  }
}

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * The logo is the bottom of the hawk's right foot. The camera pulls back while the hawk flies up to
 * `target`, and the page is uncovered from the bottom, always below the hawk. On the desktop sign-in
 * page the hawk fills the screen instead, and the page with its `card` fades in around it. A tap or key
 * ends it.
 */
export async function playOpening(
  look: Look,
  minute: number,
  target: () => DOMRect | undefined,
  card?: () => DOMRect | undefined,
): Promise<void> {
  try {
    localStorage.setItem(KEY, today());
  } catch {
    /* It plays again next time. */
  }
  const sky = skyAt(minute);
  const start = Math.min(1.6, Math.max(1, innerHeight / PHONE.height));
  const cover = document.createElement("div");
  cover.id = "opening";
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = "position:fixed;inset:0;z-index:2147483647;touch-action:none";
  cover.innerHTML = `<div style="position:absolute;inset:0;background:#0b1428"><div style="position:absolute;inset:0;opacity:0;background:linear-gradient(${sky.top},${mixHex(sky.middle, sky.top, 0.35)} 45%,${sky.bottom})"></div></div><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><img src="/hawk/logo.svg" alt="" style="position:absolute;left:50%;top:44%;width:${PATH.logo.width * start}px;transform:translate(${PATH.logo.x * start}px,${PATH.logo.y * start}px)">`;
  const [back, canvas, logo] = cover.children as unknown as [
    HTMLElement,
    HTMLCanvasElement,
    HTMLImageElement,
  ];
  const glow = back.firstElementChild as HTMLElement;
  document.body.append(cover);

  let skip = () => {};
  const skipped = new Promise<"skip">((resolve) => (skip = () => resolve("skip")));
  cover.addEventListener("pointerdown", skip);
  addEventListener("keydown", skip);
  let frames: ImageBitmap[] | undefined;
  let running = true;
  try {
    const began = performance.now();
    const loading = readFrames(`/hawk/${look}-opening${card ? "-wide" : ""}.bin`);
    const late = new Promise<"late">((resolve) => setTimeout(() => resolve("late"), PATIENCE_MS));
    const got = await Promise.race([loading, late, skipped]);
    if (!Array.isArray(got)) {
      void loading.then((all) => all.forEach((f) => f.close())).catch(() => {});
      return;
    }
    frames = got;
    // A slow download holds the logo longer, so the flight never starts halfway through.
    const takeOff = Math.max(began + HOLD_MS, performance.now());
    const images = got;
    const flown = new Promise<void>((resolve) => {
      let last = -1;
      let end = { x: innerWidth / 2, y: 146, scale: 1 };
      const pen = canvas.getContext("2d")!;
      const step = (now: number) => {
        if (!running) return resolve();
        const t = now - takeOff;
        if (t < 0) return void requestAnimationFrame(step);
        const i = Math.min(images.length - 1, Math.floor(t / FRAME_MS));
        const landing = t - (images.length - 1) * FRAME_MS;
        if (landing >= (card ? FRAME_MS : FADE_MS)) return resolve();
        if (landing > 0 && !card) back.style.opacity = String(1 - landing / FADE_MS);
        if (i !== last) {
          last = i;
          const [w, h] = [innerWidth, innerHeight];
          const sharp = Math.min(devicePixelRatio, 2);
          if (canvas.width !== Math.round(w * sharp)) {
            canvas.width = Math.round(w * sharp);
            canvas.height = Math.round(h * sharp);
          }
          const spot = target();
          if (spot?.width)
            end = {
              x: spot.x + spot.width / 2,
              y: spot.y + spot.height / 2,
              scale: spot.width / PHONE.hawk,
            };
          const u = ease(i / (images.length - 1));
          const x = w / 2 + (end.x - w / 2) * u;
          const y = h * 0.44 + (end.y - h * 0.44) * u;
          const [, low] = PATH.frames[i]!;
          const [width, left, top, across, down] = card
            ? WIDE.frames[i]!
            : ([PATH.frames[i]![0], 0, 0, 1, 1] as const);
          const size = width * (start + (end.scale - start) * u);
          pen.setTransform(sharp, 0, 0, sharp, 0, 0);
          pen.clearRect(0, 0, w, h);
          pen.drawImage(
            images[i]!,
            x + (left - 0.5) * size,
            y + (top - 0.5) * size,
            across * size,
            down * size,
          );
          logo.style.visibility = "hidden";
          glow.style.opacity = String(ease(Math.min(1, i / 30)));
          if (card) {
            const shown = ease(Math.min(1, Math.max(0, (i - 20) / 18)));
            back.style.opacity = String(1 - shown);
            const over = card();
            if (shown && over) {
              // The hawk flies behind the card.
              pen.globalCompositeOperation = "destination-out";
              pen.globalAlpha = shown;
              pen.beginPath();
              pen.roundRect(over.x, over.y, over.width, over.height, 22);
              pen.fill();
              pen.globalCompositeOperation = "source-over";
              pen.globalAlpha = 1;
            }
            return void requestAnimationFrame(step);
          }
          // Starts at the bottom of the screen however tall it is, so nothing appears all at once.
          const spare = Math.max(0, h * 0.56 - PATH.frames[0]![0] * start * 0.5);
          const edge = y - size / 2 + size * low + GAP + spare * (1 - ease(Math.min(1, i / 18)));
          back.style.maskImage = `linear-gradient(#000 ${edge}px, transparent ${edge + SOFT}px)`;
          back.style.webkitMaskImage = back.style.maskImage;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await Promise.race([flown, skipped]);
  } catch {
    /* Without its images there's no opening. */
  } finally {
    running = false;
    removeEventListener("keydown", skip);
    cover.remove();
    frames?.forEach((f) => f.close());
  }
}
