import { html, nothing, svg, type TemplateResult } from "lit";
import { minuteOfDay } from "./backdrop.ts";
import { DAY_TEXT, isDaylight, mixHex, seeded, skyAt } from "./sky.ts";

/** A drawing this wide is one and a half hawk boxes across. It runs on down past the edge of the page. */
const WIDTH = 300;
const HEIGHT = 1500;
const COLUMNS = 10;
const ROWS = 42;
/** Every window, and the ones that light up in the evening. */
const [WINDOWS, LIT] = (() => {
  const random = seeded(61);
  let [all, lit] = ["", ""];
  for (let row = 0; row < ROWS; row++)
    for (let column = 0; column < COLUMNS; column++) {
      const d = `M${25 + column * 26.2} ${32 + row * 34}h14v20h-14z`;
      all += d;
      if (random() < 0.4) lit += d;
    }
  return [all, lit];
})();

/** Home's building is drawn much closer, so its windows are nearly as wide as the hawk. */
const [CLOSE_WINDOWS, CLOSE_LIT] = (() => {
  let [all, lit] = ["", ""];
  for (let row = 0; row < 7; row++)
    for (let column = 0; column < 2; column++) {
      const [x, y] = [32 + column * 132, 45 + row * 190];
      const d = [
        [x, y, 49, 58],
        [x + 55, y, 49, 58],
        [x, y + 64, 49, 86],
        [x + 55, y + 64, 49, 86],
      ]
        .map(([left, top, w, h]) => `M${left} ${top}h${w}v${h}h-${w}z`)
        .join("");
      all += d;
      if ((row + column) % 2) lit += d;
    }
  return [all, lit];
})();

/** The rooftop the hawk lands on. It goes right before a hawk that `rests`, and its top is at the hawk's feet. */
export function perch(now: Date, close = false): TemplateResult {
  const minute = minuteOfDay(now);
  const { night, bottom } = skyAt(minute);
  // By day it's a shade nearer than the skyline behind it, in the same hazy blue.
  const day = isDaylight(minute)
    ? `--perch:${mixHex(bottom, DAY_TEXT.ink, 0.36)};--perch-ledge:${mixHex(bottom, DAY_TEXT.ink, 0.5)}`
    : nothing;
  return html`<div class="perch" style=${day} aria-hidden="true">
    <svg viewBox="0 0 ${WIDTH} ${HEIGHT}">
      ${svg`<path class="wall" d="M7 8h286v1492h-286z"></path><path class="ledge" d=${close ? "M0 0h300v25h-300z" : "M0 0h300v13h-300z"}></path><path class="pane" d=${close ? CLOSE_WINDOWS : WINDOWS}></path><path class="lit" d=${close ? CLOSE_LIT : LIT} opacity=${night}></path>`}
    </svg>
  </div>`;
}
