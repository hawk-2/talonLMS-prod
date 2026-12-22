import { skyGradient } from "../scene/backdrop.ts";
import { veilFor } from "../scene/sky.ts";
import { calm, readFrames, type Look } from "./looks.ts";
import { PATH } from "./path.ts";
import { WIDE } from "./wide.ts";

const KEY = "talon-opening";
/** The logo holds for 0.47 s, then the hawk takes the rest of 2.4 s. */
const HOLD_MS = 470;
const FRAME_MS = 1000 / 30;
/** Longer than this and the student gets the app without the opening. */
const PATIENCE_MS = 2000;
/** The camera pulls back first. Then the hawk dashes up out of reach, and the camera catches up. */
const DASH = { from: 430, to: 960 };
const CATCH = { from: 860, to: 1780 };
/** The page follows the hawk up from the bottom of the screen, well behind it. */
const PAGE = { from: 700, to: 1720 };
/** The page's title and stars come in once the page has stopped. */
const TITLE = { from: 1600, to: 1860 };
/** How much smaller the hawk gets when it's farthest ahead of the camera. */
const FARTHEST = 0.5;
/** The opening was drawn for a header hawk this wide on a phone this tall. */
const PHONE = { hawk: 160, height: 844 };
const NIGHT = "#0b1428";

/**
 * Once each time Talon is opened, and never for students who asked their device for less motion. A
 * reload isn't an opening. /boot.js follows the same rule for the logo it paints first.
 */
export function openingDue(): boolean {
  if (calm() || document.visibilityState !== "visible") return false;
  if (new URLSearchParams(location.search).has("opening")) return true;
  try {
    return !sessionStorage.getItem(KEY);
  } catch {
    return false;
  }
}
/** Whether or not it played, Talon is open now. */
export function opened() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    /* It plays again next time. */
  }
}

const ease = (t: number) => t * t * (3 - 2 * t);
const during = (t: number, { from, to }: { from: number; to: number }) =>
  ease(Math.min(1, Math.max(0, (t - from) / (to - from))));
const box = (css: string) => {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;inset:0;${css}`;
  el.setAttribute("aria-hidden", "true");
  return el;
};

/** The page's own sky, evening tint included, so nothing changes color when the page takes over. */
const skyFor = (minute: number) =>
  `<div style="position:absolute;inset:0;opacity:0;transform-origin:top;background:${skyGradient(minute)}"><div style="position:absolute;inset:0;background:${NIGHT};opacity:${veilFor(minute)}"></div></div>`;

/** Holds the whole page below the screen, under one sky, and brings it up in one piece. */
function risingPage(app: HTMLElement, minute: number) {
  const band = app.querySelector<HTMLElement>(".band")!;
  const plain = getComputedStyle(app).backgroundColor;
  const under = box(`z-index:-1;background:${NIGHT}`);
  under.innerHTML = skyFor(minute);
  const sky = under.firstElementChild as HTMLElement;
  document.body.append(under);
  document.body.style.background = "none";
  app.dataset.rising = "";
  const move = (t: number) => {
    const top = band.offsetHeight;
    const left = (innerHeight - top) * (1 - during(t, PAGE));
    app.style.cssText = `height:${innerHeight}px;overflow:hidden;transform:translateY(${left}px);background:linear-gradient(transparent ${top}px,${plain} ${top}px);--unveil:${during(t, TITLE)}`;
    // The sky always ends where the page begins, so it ends up as the header's own sky.
    sky.style.transform = `scaleY(${(top + left + 1) / innerHeight})`;
    sky.style.opacity = String(during(t, { from: 0, to: 900 }));
  };
  move(0);
  return {
    move,
    done() {
      delete app.dataset.rising;
      app.style.cssText = "";
      document.body.style.background = "";
      under.remove();
    },
  };
}

/**
 * The logo is the bottom of the hawk's right foot. The camera pulls back, the hawk dashes up and away,
 * and the camera catches up with it at `target` while the page rises below. On a desktop page the
 * hawk fills the screen instead, and the page with its `card` fades in around it. A tap or key ends it.
 * Resolves to false when its images came too late to play.
 */
export async function playOpening(
  look: Look,
  minute: number,
  app: HTMLElement,
  target: () => DOMRect | undefined,
  card?: () => DOMRect | undefined,
): Promise<boolean> {
  const start = Math.min(1.6, Math.max(1, innerHeight / PHONE.height));
  const cover = box("z-index:2147483647;touch-action:none");
  cover.id = "opening";
  cover.innerHTML = `<div style="position:absolute;inset:0"></div><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><img src="/hawk/logo.svg" alt="" style="position:absolute;left:50%;top:44%;width:${PATH.logo.width * start}px;transform:translate(${PATH.logo.x * start}px,${PATH.logo.y * start}px)">`;
  const [back, canvas, logo] = cover.children as unknown as [
    HTMLElement,
    HTMLCanvasElement,
    HTMLImageElement,
  ];
  if (card) {
    back.style.background = NIGHT;
    back.innerHTML = skyFor(minute);
  }
  const page = card ? undefined : risingPage(app, minute);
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
      return got === "skip";
    }
    frames = got;
    // A slow download holds the logo longer, so the flight never starts halfway through.
    const takeOff = Math.max(began + HOLD_MS, performance.now());
    const images = got;
    const flown = new Promise<void>((resolve) => {
      let end = { x: innerWidth / 2, y: 146, scale: 1 };
      const pen = canvas.getContext("2d")!;
      const length = (images.length - 1) * FRAME_MS;
      const step = (now: number) => {
        if (!running) return resolve();
        const t = now - takeOff;
        if (t < 0) return void requestAnimationFrame(step);
        if (t >= length + FRAME_MS) return resolve();
        const [w, h] = [innerWidth, innerHeight];
        const sharp = Math.min(devicePixelRatio, 2);
        if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
          canvas.width = Math.round(w * sharp);
          canvas.height = Math.round(h * sharp);
        }
        page?.move(t);
        const spot = target();
        if (spot?.width)
          end = {
            x: spot.x + spot.width / 2,
            // Its spot rises with the page. The hawk flies to where that ends up.
            y: spot.y + spot.height / 2 - (page ? app.getBoundingClientRect().y : 0),
            scale: spot.width / PHONE.hawk,
          };
        const dash = during(t, DASH);
        const caught = during(t, CATCH);
        const high = card ? end.y - h * 0.2 : Math.max(48, end.y - 84);
        const from = h * 0.44;
        const x = w / 2 + (end.x - w / 2) * dash;
        const y = from + (high - from) * dash + (end.y - high) * caught;
        // The images change 30 times a second. Its size and place change with every screen refresh.
        const at = Math.min(images.length - 1, t / FRAME_MS);
        const i = Math.floor(at);
        const wide = (k: number) => (card ? WIDE.frames[k]![0] : PATH.frames[k]!);
        const width = wide(i) + (wide(Math.min(i + 1, images.length - 1)) - wide(i)) * (at - i);
        const [, left, top, across, down] = card ? WIDE.frames[i]! : ([0, 0, 0, 1, 1] as const);
        const zoom = start + (end.scale - start) * during(t, { from: 0, to: length });
        const size = width * zoom * (1 - (1 - FARTHEST) * (dash - caught));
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
        if (card) {
          (back.firstElementChild as HTMLElement).style.opacity = String(
            during(t, { from: 0, to: 1000 }),
          );
          const shown = during(t, { from: 667, to: 1267 });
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
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await Promise.race([flown, skipped]);
    return true;
  } catch {
    /* Without its images there's no opening. */
    return false;
  } finally {
    running = false;
    removeEventListener("keydown", skip);
    page?.done();
    cover.remove();
    frames?.forEach((f) => f.close());
  }
}
