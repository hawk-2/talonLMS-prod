import { mixHex, skyAt } from "../scene/sky.ts";
import { calm, readFrames, type Look } from "./looks.ts";
import { PATH } from "./path.ts";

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
 * `target`, and the page is uncovered from the bottom, always below the hawk. A tap or key ends it.
 */
export async function playOpening(
  look: Look,
  minute: number,
  target: () => DOMRect | undefined,
): Promise<void> {
  try {
    localStorage.setItem(KEY, today());
  } catch {
    /* It plays again next time. */
  }
  const sky = skyAt(minute);
  const cover = document.createElement("div");
  cover.id = "opening";
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = "position:fixed;inset:0;z-index:2147483647;touch-action:none";
  cover.innerHTML = `<div style="position:absolute;inset:0;background:#0b1428"><div style="position:absolute;inset:0;opacity:0;background:linear-gradient(${sky.top},${mixHex(sky.middle, sky.top, 0.35)} 45%,${sky.bottom})"></div></div><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><img src="/hawk/logo.svg" alt="" style="position:absolute;left:50%;top:44%;width:${PATH.logo.width}px;transform:translate(${PATH.logo.x}px,${PATH.logo.y}px)">`;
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
    const loading = readFrames(`/hawk/${look}-opening.bin`);
    const late = new Promise<"late">((resolve) => setTimeout(() => resolve("late"), PATIENCE_MS));
    const got = await Promise.race([loading, late, skipped]);
    if (!Array.isArray(got)) {
      void loading.then((all) => all.forEach((f) => f.close())).catch(() => {});
      return;
    }
    frames = got;
    const images = got;
    const flown = new Promise<void>((resolve) => {
      let last = -1;
      let end = { x: innerWidth / 2, y: 146 };
      const pen = canvas.getContext("2d")!;
      const step = (now: number) => {
        if (!running) return resolve();
        const t = now - began - HOLD_MS;
        if (t < 0) return void requestAnimationFrame(step);
        const i = Math.min(images.length - 1, Math.floor(t / FRAME_MS));
        const landing = t - (images.length - 1) * FRAME_MS;
        if (landing >= FADE_MS) return resolve();
        if (landing > 0) back.style.opacity = String(1 - landing / FADE_MS);
        if (i !== last) {
          last = i;
          const [w, h] = [innerWidth, innerHeight];
          const sharp = Math.min(devicePixelRatio, 2);
          if (canvas.width !== Math.round(w * sharp)) {
            canvas.width = Math.round(w * sharp);
            canvas.height = Math.round(h * sharp);
          }
          const spot = target();
          if (spot?.width) end = { x: spot.x + spot.width / 2, y: spot.y + spot.height / 2 };
          const u = ease(i / (images.length - 1));
          const x = w / 2 + (end.x - w / 2) * u;
          const y = h * 0.44 + (end.y - h * 0.44) * u;
          const [size, low] = PATH.frames[i]!;
          pen.setTransform(sharp, 0, 0, sharp, 0, 0);
          pen.clearRect(0, 0, w, h);
          pen.drawImage(images[i]!, x - size / 2, y - size / 2, size, size);
          logo.style.visibility = "hidden";
          glow.style.opacity = String(ease(Math.min(1, i / 30)));
          const edge = y - size / 2 + size * low + GAP;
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
