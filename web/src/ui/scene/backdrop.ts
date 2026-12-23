import { html, nothing, svg, type TemplateResult } from "lit";
import { parts } from "../time.ts";
import { BASE, LAYERS, LEVELS, WORLD, litWindows, outline } from "./city.ts";
import {
  DAY_TEXT,
  isDaylight,
  mixHex,
  skyAt,
  starPaths,
  veilFor,
  wrapMinute,
  type Sky,
} from "./sky.ts";

const NIGHT_BG = "#0b1428";
const GOLD = "#f2bd6b";
const CREAM = "#f5efe3";
const DAY_SUN = "#ffdd85";
const CLOUD = "#ffffff";
/** A flat bottomed cloud in a 120 by 48 box. */
const CLOUD_PATH =
  "M14 46a13 13 0 0 1 1-26 17 17 0 0 1 27-6 23 23 0 0 1 41 5 15 15 0 0 1 22 9 9 9 0 0 1 1 18z";
const COPIES = 3;
const HORIZON = 92;
/** The moon rises this far down the sky, above the rooftops, so no building cuts into it. */
const MOONRISE = 46;

const [FAINT_STARS, CLEAR_STARS] = starPaths();
const SILHOUETTES = LAYERS.map((layer) => outline(layer, COPIES));
const windowCache = new Map<number, string[][]>();

/** Minutes after local midnight in the sample's time zone. */
export function minuteOfDay(now: Date): number {
  const p = parts(now);
  return Number(p.hour) * 60 + Number(p.minute);
}

function windowsAt(minute: number): string[][] {
  let cached = windowCache.get(minute);
  if (!cached) {
    if (windowCache.size > 4) windowCache.clear();
    cached = LAYERS.map((layer) => litWindows(layer.buildings, minute, COPIES));
    windowCache.set(minute, cached);
  }
  return cached;
}

/** The sky's colors from top to horizon, without its stars. */
export function skyGradient(minute: number): string {
  const sky = skyAt(minute);
  return `linear-gradient(to bottom, ${sky.top} 0%, ${sky.middle} ${HORIZON * 0.45}%, ${sky.bottom} ${HORIZON}%, ${sky.bottom} 100%)`;
}

/** The far and near skylines. By day they fade into the sky, and by night the near one is black. */
export function cityColors(sky: Sky, day: boolean): [string, string] {
  return day
    ? [mixHex(sky.bottom, DAY_TEXT.ink, 0.12), mixHex(sky.bottom, DAY_TEXT.ink, 0.22)]
    : [mixHex(sky.bottom, NIGHT_BG, 0.62), NIGHT_BG];
}

const clouds = () =>
  [1, 2, 3].map(
    (n) =>
      html`<svg class="cloud c${n}" viewBox="0 0 120 48">
        <path d=${CLOUD_PATH} fill=${CLOUD}></path>
      </svg>`,
  );

/**
 * The sky and city behind a night screen. It sits fixed behind the whole page
 * (see night.styles.ts) and follows the sample clock. Nothing in it moves.
 */
export function nightBackdrop(now: Date): TemplateResult {
  const minute = wrapMinute(minuteOfDay(now));
  const sky = skyAt(minute);
  const veil = veilFor(minute);
  const day = isDaylight(minute);
  const city = cityColors(sky, day);
  const sunTop = sky.sun === null ? null : HORIZON - sky.sun * 68;
  const moonTop = sky.moon === null ? null : MOONRISE - sky.moon * 38;
  const lit = windowsAt(minute);
  const viewBox = `0 0 ${WORLD * COPIES} ${BASE}`;
  return html`<div class="sky-backdrop" aria-hidden="true">
    <div class="sky" style="background:${skyGradient(minute)}"></div>
    ${
      sunTop === null
        ? null
        : html`<svg class="disc" style="top:${sunTop}%" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r="50"
              fill=${day ? DAY_SUN : GOLD}
              fill-opacity="0.96"
            ></circle>
          </svg>`
    }
    ${
      moonTop === null
        ? null
        : html`<svg class="disc" style="top:${moonTop}%;opacity:${sky.night}" viewBox="0 0 100 100">
            <path d="M62 14A38 38 0 1 0 88 62A32 32 0 0 1 62 14Z" fill=${CREAM}></path>
          </svg>`
    }
    ${
      day
        ? clouds()
        : html`<svg
              class="stars faint"
              style="opacity:${sky.night * 0.45}"
              viewBox="0 0 1600 1000"
              preserveAspectRatio="xMidYMin slice"
            >
              <path d=${FAINT_STARS} fill=${CREAM}></path>
            </svg>
            <svg
              class="stars clear"
              style="opacity:${sky.night * 0.95}"
              viewBox="0 0 1600 1000"
              preserveAspectRatio="xMidYMin slice"
            >
              <path d=${CLEAR_STARS} fill=${CREAM}></path>
            </svg>`
    }
    <div class="veil" style="opacity:${veil}"></div>
    <div class="city">
      <div class="skyline">
        ${LAYERS.map(
          (layer, i) =>
            html`<svg viewBox=${viewBox} preserveAspectRatio="xMinYMax slice">
              ${svg`<path d=${SILHOUETTES[i]!} fill=${city[i]!}></path>`}
              <g style="opacity:${sky.night}">
                ${lit[i]!.map((d, level) =>
                  d
                    ? svg`<path d=${d} fill=${GOLD} fill-opacity=${(layer.alpha * ((level + 0.5) / LEVELS)).toFixed(3)}></path>`
                    : null,
                )}
              </g>
            </svg>`,
        )}
      </div>
      <div class="ground" style=${day ? `background:${city[1]}` : nothing}></div>
    </div>
  </div>`;
}
