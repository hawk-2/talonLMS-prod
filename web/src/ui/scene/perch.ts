import { html, nothing, svg, type TemplateResult } from "lit";
import { minuteOfDay } from "./backdrop.ts";
import { DAY_TEXT, isDaylight, mixHex, seeded, skyAt } from "./sky.ts";

const COLUMNS = 9;
const ROWS = 38;
/** Its windows. The same ones light up in the evening. */
const WINDOWS = (() => {
  const random = seeded(61);
  let d = "";
  for (let row = 0; row < ROWS; row++)
    for (let column = 0; column < COLUMNS; column++)
      if (random() < 0.42) d += `M${10.6 + column * 9.3} ${17 + row * 11.5}h4.400v6h-4.400z`;
  return d;
})();

/** The rooftop the hawk lands on. It goes right before a hawk that `rests`, and its top is at the hawk's feet. */
export function perch(now: Date): TemplateResult {
  const minute = minuteOfDay(now);
  const { night, bottom } = skyAt(minute);
  // By day it's a shade nearer than the skyline behind it, in the same hazy blue.
  const day = isDaylight(minute)
    ? `--perch:${mixHex(bottom, DAY_TEXT.ink, 0.36)};--perch-ledge:${mixHex(bottom, DAY_TEXT.ink, 0.5)}`
    : nothing;
  return html`<div class="perch" style=${day} aria-hidden="true">
    <svg viewBox="0 0 100 460" preserveAspectRatio="xMidYMin slice">
      ${svg`<path class="wall" d="M4 6h92v454h-92z"></path><path class="ledge" d="M0 0h100v8h-100z"></path><path class="ledge" d=${WINDOWS}></path><path class="lit" d=${WINDOWS} opacity=${night}></path>`}
    </svg>
  </div>`;
}
