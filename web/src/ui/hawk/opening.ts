import { skyGradient } from "../scene/backdrop.ts";
import { veilFor } from "../scene/sky.ts";
import { calm, type Look } from "./looks.ts";
import { above, NEAR, Painter, turnBetween, type Shot } from "./painter.ts";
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
const WORDS = ".page-title, .top-nav, .who, .settings-button";
/** How much smaller the hawk gets when it's farthest ahead of the camera. */
const FARTHEST = 0.62;
/** The opening was drawn for a header hawk this wide on a phone this tall. */
const PHONE = { hawk: 160, height: 844 };
/** The logo on that phone. /boot.js puts it up, and `foot` is where on it the hawk's foot is. */
const LOGO = { width: 114.6, foot: 72.2 };
/** When the page changes under the hawk, it turns to its new spot over this long. */
const TURN_MS = 700;
/** A hawk that's going to land is down to its size on the page by now, and it stays that size. */
const SHRUNK_MS = 1250;
/** The camera starts this close to the sole of the hawk's foot. */
const CLOSE = 0.72;
/** The top of the hawk's head on the model, and how near the top of the screen it may come: less as it climbs. */
const CROWN = [0, 0.68, 0.42] as const;
const ROOM = { from: 0.17, to: 0.08, ms: 760 };
/** How gently it slows there, in pixels. */
const SOFT = 24;
/** By the end of this the hawk is low enough to need no help. */
const HELD = { from: 1000, to: 1520 };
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
/** The one logo, up since the page began to load. */
const logoOnPage = () => document.getElementById("talon-logo");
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
interface Spot {
  x: number;
  y: number;
  scale: number;
}
/** Out of sight above the screen. */
const away = (): Spot => ({ x: innerWidth / 2, y: -innerHeight * 0.25, scale: 1 });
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
  /** The title and tabs wait until a landing hawk's wings are past them. */
  let waits = false;
  const move = (t: number, lands = false) => {
    waits = lands;
    const top = band.offsetHeight;
    const left = (innerHeight - top) * (1 - during(t, PAGE));
    app.style.cssText = `height:${innerHeight}px;overflow:hidden;transform:translateY(${left}px);background:linear-gradient(transparent ${top}px,${plain} ${top}px);--unveil:${during(t, TITLE)};--words:${lands ? 0 : during(t, TITLE)}`;
    // The sky always ends where the page begins, so it ends up as the header's own sky.
    sky.style.transform = `scaleY(${(top + left + 1) / innerHeight})`;
    sky.style.opacity = String(during(t, { from: 0, to: 900 }));
  };
  move(0);
  return {
    move,
    done(skipped = false) {
      if (waits && !skipped)
        for (const words of band.querySelectorAll(WORDS))
          words.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 260,
            delay: 200,
            easing: "ease-out",
            fill: "backwards",
          });
      delete app.dataset.rising;
      app.style.cssText = "";
      document.body.style.background = "";
      under.remove();
    },
  };
}

/**
 * The logo is the bottom of the hawk's right foot. The camera pulls back as the hawk climbs away from
 * the first frame, then it catches up with it at `target` while the page rises below. That's wherever
 * this page keeps its hawk, and on a page without one it flies out of sight. On a desktop page the hawk
 * fills the screen instead, and the page with its `card` fades in around it, as a night page does. A tap or key ends it.
 * Where it `rests`, it's braking to land by then. `landed` puts the page's own hawk in the same place before this one goes. Resolves to false when the
 * hawk came too late to play.
 */
export async function playOpening(
  look: Look,
  minute: number,
  app: HTMLElement,
  target: () => DOMRect | undefined,
  landed: () => Promise<void>,
  rests: () => boolean,
  card?: () => DOMRect | undefined,
): Promise<boolean> {
  const logo = logoOnPage();
  const start = logo
    ? logo.offsetWidth / LOGO.width
    : Math.min(1.6, Math.max(1, innerHeight / PHONE.height));
  // Under the logo, until the hawk takes its place.
  const cover = box("z-index:2147483646;touch-action:none");
  cover.id = "opening";
  cover.innerHTML = `<div style="position:absolute;inset:0"></div><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas>`;
  const [back, canvas] = cover.children as unknown as [HTMLElement, HTMLCanvasElement];
  // A night page is all sky, so it stays put and fades in once the hawk is past its words.
  const night = () => app.dataset.theme === "night";
  let page = card || night() ? undefined : risingPage(app, minute);
  let fadeFrom = night() ? 1200 : 560;
  const coverPage = () => {
    back.style.background = NIGHT;
    back.innerHTML = skyFor(minute);
  };
  if (!page) coverPage();
  document.body.append(cover);

  let skip = () => {};
  let cut = false;
  const skipped = new Promise<"skip">((resolve) => (skip = () => ((cut = true), resolve("skip"))));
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
      let from: number | undefined;
      let goal: Spot | undefined;
      let end: Spot = away();
      let turned = { from: end, at: -Infinity };
      /** 1 for a hawk that's coming to land, and 0 for one that keeps flying. */
      let landing: number | undefined;
      let before = takeOff;
      const step = (now: number) => {
        if (!running) return resolve();
        const t = now - takeOff;
        if (t < 0) return void requestAnimationFrame(step);
        const [w, h] = [innerWidth, innerHeight];
        // Tonight's Flight can arrive from another device while the hawk is in the air.
        if (page && night()) {
          coverPage();
          page.done();
          page = undefined;
          fadeFrom = Math.max(fadeFrom, t);
        }
        page?.move(t, !!target()?.width && rests());
        from ??= logo ? logo.getBoundingClientRect().top + LOGO.foot * start : h * 0.44;
        const spot = target();
        const next: Spot = spot?.width
          ? {
              x: spot.x + spot.width / 2,
              // Its spot rises with the page. The hawk flies to where that ends up.
              y: spot.y + spot.height / 2 - (page ? app.getBoundingClientRect().y : 0),
              scale: spot.width / PHONE.hawk,
            }
          : away();
        if (goal && Math.hypot(next.x - goal.x, next.y - goal.y) > 20)
          turned = { from: end, at: now };
        goal = next;
        const [x, y, scale] = between(
          [turned.from.x, turned.from.y, turned.from.scale],
          [next.x, next.y, next.scale],
          ease(part(now - turned.at, TURN_MS)),
        );
        end = { x, y, scale };
        // Moving from the very first frame, and still easing into its place at the top.
        const climb = part(t, DASH.to);
        const dash = 0.45 * leave(climb) + 0.55 * ease(climb);
        // One that lands is over its perch by the time the title comes in.
        const caught = during(t, target()?.width && rests() ? { ...CATCH, to: TITLE.from } : CATCH);
        // A spot low on the page, like the one under a Flight's timer, still gets a climb first.
        const high = card
          ? end.y - h * 0.2
          : end.y < 0
            ? end.y
            : Math.max(48, Math.min(end.y - 84, h * 0.2));
        const u = part(t, FLIGHT_MS);
        const pulled = leave(u);
        const far = Math.exp(Math.log(CLOSE) * (1 - pulled) + Math.log(SHAPE.far) * pulled);
        const lands = !!spot?.width && rests();
        const change = (now - before) / TURN_MS;
        before = now;
        landing =
          landing === undefined
            ? Number(lands)
            : Math.min(1, Math.max(0, landing + (lands ? change : -change)));
        // The camera falls behind and catches up, so the hawk shrinks and then grows a little.
        const chased =
          (start + (end.scale - start) * ease(u)) * (1 - (1 - FARTHEST) * (dash - caught));
        // One that lands only ever gets smaller, from the logo's size to its own.
        const [first, last] = [(start * SHAPE.far) / CLOSE, end.scale * NEAR];
        const steady = (first * (last / first) ** ease(part(t, SHRUNK_MS)) * far) / SHAPE.far;
        const near = 1 + (NEAR - 1) * landing;
        const zoom = chased + (steady - chased) * landing;
        const spread = 1 - ease(part(t - 100, 235));
        if (lands) wings.landBy(takeOff + FLIGHT_MS + 380);
        else wings.fly(now);
        // The wings open into the beat as the foot leaves the screen.
        const beat = wings.at(now);
        const open = ease(part(t, 420));
        const shape = beat.map(
          // What comes after the shapes is the air's doing, and it isn't felt until the wings open.
          (v, k) => v * open + (SHAPE.glide[k] ?? 0) * (1 - open) + (SHAPE.bend[k] ?? 0) * spread,
        );
        const sway = wings.sway();
        const size = (PHONE.hawk * zoom) / near;
        const shown = page ? 0 : during(t, { from: fadeFrom, to: fadeFrom + 600 });
        const shot: Shot = {
          look,
          shape,
          x: w / 2 + (end.x - w / 2) * dash + sway.x * size * open,
          y: from + (high - from) * dash + (end.y - high) * caught + sway.y * size * open,
          size,
          near,
          far,
          // Once it's behind the hawk, the camera goes where a landing takes it.
          turn: u < 0.8 ? turnBetween(SHAPE.below, SHAPE.behind, ease(u / 0.8)) : undefined,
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
          behind: card ? shown : 0,
        };
        // It climbs with its whole head in view, unless it's flying off the page.
        if (end.y > 0) {
          const room = ROOM.from + (ROOM.to - ROOM.from) * ease(part(t, ROOM.ms));
          const over = (h * room - (shot.y - above(shot, CROWN))) / SOFT;
          shot.y +=
            SOFT * Math.log(1 + Math.exp(over)) * ease(part(t, 130)) * (1 - during(t, HELD));
        }
        hawk.draw(shot);
        logo?.remove();
        if (!page) {
          (back.firstElementChild as HTMLElement).style.opacity = String(
            during(t, { from: 0, to: 900 }),
          );
          back.style.opacity = String(1 - shown);
        }
        if (t >= Math.max(FLIGHT_MS, page ? 0 : fadeFrom + 600) && now - turned.at >= TURN_MS)
          return resolve();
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
    page?.done(cut);
    await landed();
    logo?.remove();
    cover.remove();
    painter?.close();
  }
}
