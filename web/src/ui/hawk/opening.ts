import { skyGradient } from "../scene/backdrop.ts";
import { veilFor } from "../scene/sky.ts";
import { calm, type Look } from "./looks.ts";
import { Painter, turnBetween } from "./painter.ts";
import { SHAPE } from "./shape.ts";
import { wings } from "./wings.ts";

const KEY = "talon-opening";
/** The logo has been up since the page began to load. The hawk leaves once it's been seen this long. */
const SEEN_MS = 300;
const FLIGHT_MS = 1900;
/** Longer than this and the student gets the app without the opening. */
const PATIENCE_MS = 2000;
/** The camera pulls back while the hawk climbs out of reach. Then the camera catches up. */
const DASH = { from: 0, to: 940 };
const CATCH = { from: 520, to: 1800 };
/** The page follows the hawk up from the bottom of the screen, well behind it. */
const PAGE = { from: 520, to: 1640 };
/** The page's title and stars come in once the page has stopped. */
const TITLE = { from: 1560, to: 1840 };
/** How much smaller the hawk gets when it's farthest ahead of the camera. */
const FARTHEST = 0.62;
/** The opening was drawn for a header hawk this wide on a phone this tall. */
const PHONE = { hawk: 160, height: 844 };
/** The logo's size and place on that phone, from the middle and 44% down. */
const LOGO = { width: 114.6, x: -57.2, y: -72.2 };
/** The camera starts this close to the sole of the hawk's foot. */
const CLOSE = 0.72;
/** While the hawk loads, the logo drifts up this much of the screen. /boot.js starts it off. */
const DRIFT = { height: 0.1, ms: 2600 };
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
/** Away at once, then slowing down. */
const leave = (t: number) => 1 - (1 - t) ** 3;
const part = (t: number, ms: number) => Math.min(1, Math.max(0, t / ms));
const between = (a: readonly number[], b: readonly number[], t: number) =>
  a.map((v, i) => v + (b[i]! - v) * t) as [number, number, number];
const during = (t: number, { from, to }: { from: number; to: number }) =>
  ease(Math.min(1, Math.max(0, (t - from) / (to - from))));
/** How far up the logo is, on the clock that began with the page. */
const drift = (now: number) => innerHeight * DRIFT.height * part(now, DRIFT.ms);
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
 * The logo is the bottom of the hawk's right foot. The camera pulls back as the hawk climbs away from
 * the first frame, then it catches up with it at `target` while the page rises below. On a desktop page the
 * hawk fills the screen instead, and the page with its `card` fades in around it. A tap or key ends it.
 * `landed` puts the page's own hawk in the same place before this one goes. Resolves to false when the
 * hawk came too late to play.
 */
export async function playOpening(
  look: Look,
  minute: number,
  app: HTMLElement,
  target: () => DOMRect | undefined,
  landed: () => Promise<void>,
  card?: () => DOMRect | undefined,
): Promise<boolean> {
  const start = Math.min(1.6, Math.max(1, innerHeight / PHONE.height));
  const cover = box("z-index:2147483647;touch-action:none");
  cover.id = "opening";
  cover.innerHTML = `<div style="position:absolute;inset:0"></div><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><img src="/hawk/logo.svg" alt="" style="position:absolute;left:50%;top:44%;width:${LOGO.width * start}px;transform:translate(${LOGO.x * start}px,${LOGO.y * start}px)">`;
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
  logo.animate(
    { top: [`${innerHeight * 0.44}px`, `${innerHeight * 0.44 - drift(DRIFT.ms)}px`] },
    { duration: DRIFT.ms, fill: "forwards" },
  ).startTime = 0;

  let skip = () => {};
  const skipped = new Promise<"skip">((resolve) => (skip = () => resolve("skip")));
  cover.addEventListener("pointerdown", skip);
  addEventListener("keydown", skip);
  let painter: Painter | undefined;
  let running = true;
  try {
    const loading = Painter.on(canvas);
    const late = new Promise<"late">((resolve) => setTimeout(() => resolve("late"), PATIENCE_MS));
    const got = await Promise.race([loading, late, skipped]);
    if (!(got instanceof Painter)) {
      void loading.then((one) => one.close()).catch(() => {});
      return got === "skip";
    }
    painter = got;
    const hawk = got;
    const takeOff = Math.max(SEEN_MS, performance.now());
    wings.ready(takeOff);
    const flown = new Promise<void>((resolve) => {
      let end = { x: innerWidth / 2, y: 146, scale: 1 };
      const step = (now: number) => {
        if (!running) return resolve();
        const t = now - takeOff;
        if (t < 0) return void requestAnimationFrame(step);
        const [w, h] = [innerWidth, innerHeight];
        page?.move(t);
        const spot = target();
        if (spot?.width)
          end = {
            x: spot.x + spot.width / 2,
            // Its spot rises with the page. The hawk flies to where that ends up.
            y: spot.y + spot.height / 2 - (page ? app.getBoundingClientRect().y : 0),
            scale: spot.width / PHONE.hawk,
          };
        // Moving from the very first frame, and still easing into its place at the top.
        const climb = part(t, DASH.to);
        const dash = 0.45 * leave(climb) + 0.55 * ease(climb);
        const caught = during(t, CATCH);
        const high = card ? end.y - h * 0.2 : Math.max(48, end.y - 84);
        const from = h * 0.44 - drift(takeOff);
        const u = part(t, FLIGHT_MS);
        const pulled = leave(u);
        const zoom = start + (end.scale - start) * ease(u);
        const spread = 1 - ease(part(t - 100, 235));
        // The wings open into the beat as the foot leaves the screen.
        const beat = wings.at(now);
        const open = ease(part(t, 420));
        const shape = beat.map(
          // What comes after the shapes is the air's doing, and it isn't felt until the wings open.
          (v, k) => v * open + (SHAPE.glide[k] ?? 0) * (1 - open) + (SHAPE.bend[k] ?? 0) * spread,
        );
        const shown = card ? during(t, { from: 560, to: 1160 }) : 0;
        hawk.draw({
          look,
          shape,
          x: w / 2 + (end.x - w / 2) * dash,
          y: from + (high - from) * dash + (end.y - high) * caught,
          size: PHONE.hawk * zoom * (1 - (1 - FARTHEST) * (dash - caught)),
          far: Math.exp(Math.log(CLOSE) * (1 - pulled) + Math.log(SHAPE.far) * pulled),
          turn: turnBetween(SHAPE.below, SHAPE.behind, ease(Math.min(1, u * 1.2))),
          target: between(
            between(SHAPE.foot, SHAPE.middle, leave(part(t, 660))),
            SHAPE.home,
            ease(u),
          ),
          moved: ease(u),
          pitch: ((9 * Math.PI) / 180) * Math.sin(Math.PI * u),
          shown: ease(part(t, 330)),
          gold: spread,
          card: card?.(),
          behind: shown,
        });
        logo.style.visibility = "hidden";
        if (card) {
          (back.firstElementChild as HTMLElement).style.opacity = String(
            during(t, { from: 0, to: 900 }),
          );
          back.style.opacity = String(1 - shown);
        }
        if (t >= FLIGHT_MS) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await Promise.race([flown, skipped]);
    return true;
  } catch {
    /* Without the hawk there's no opening. */
    return false;
  } finally {
    running = false;
    removeEventListener("keydown", skip);
    page?.done();
    await landed();
    cover.remove();
    painter?.close();
  }
}
