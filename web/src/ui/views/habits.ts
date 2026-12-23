import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { findPatterns, type Stretch, type Tip } from "../../core/patterns/index.ts";
import { zone } from "../time.ts";

const half = (hour: number) => (hour % 24 < 12 ? "AM" : "PM");
const short = (hour: number) => `${hour % 12 || 12}`;
/** Such as 7 to 9 PM, 11 AM to 1 PM or 11 PM to 1 AM. */
export const hoursOf = ({ from, to }: Stretch) =>
  `${short(from)}${half(from) === half(to) ? "" : `\u00a0${half(from)}`} to ${short(to)}\u00a0${half(to)}`;
const percent = (n: number) => `${Math.round(n * 100)}%`;

/** One suggestion, in the student's own words for the event and class. */
export function tipText(tip: Tip): string {
  return tip.kind === "after-event"
    ? `Try not to plan ${tip.course ? `${tip.course} homework` : "homework"} right after ${tip.event}.`
    : `Try ${tip.course} from ${hoursOf(tip.to)}, when you focus best.`;
}

/** When the student works well and when they don't. Nothing shows until a few evenings agree. */
export function habitsView(app: TalonApp): TemplateResult | typeof nothing {
  const { best, worst, hours, tips, evenings } = findPatterns(app.state, zone, app.clock.now());
  if (!best || !worst) return nothing;
  const first = hours[0]!.hour;
  const every = Array.from({ length: hours.at(-1)!.hour - first + 1 }, (_, i) => first + i);
  const inside = (s: Stretch, h: number) => h >= s.from && h < s.to;
  return html`<section class="habits" aria-label="When you work best">
    <div class="habit-lead">
      <p class="good">
        <span class="lead-label">Your best hours were</span>
        <strong>${hoursOf(best)}</strong>
        <span class="lead-note">${percent(best.focus)} on task</span>
      </p>
      <p>
        <span class="lead-label">Your least efficient hours were</span>
        <strong>${hoursOf(worst)}</strong>
        <span class="lead-note">${percent(worst.focus)} on task</span>
      </p>
    </div>
    <ol
      class="hour-chart ${every.length > 7 ? "many" : ""}"
      aria-label="Time on task by hour, over ${evenings} evenings"
    >
      ${every.map((h) => {
        const found = hours.find((x) => x.hour === h);
        const kind = inside(best, h) ? "best" : inside(worst, h) ? "worst" : "";
        return html`<li class=${kind}>
          <span class="tower" aria-hidden="true"
            ><i style=${`height:${percent(found?.focus ?? 0)}`}></i
          ></span>
          <span class="hour">${short(h)} ${half(h)}</span>
          <span class="share">${found ? percent(found.focus) : "No work"}</span>
        </li>`;
      })}
    </ol>
    ${
      tips.length
        ? html`<div class="next-time">
            <h4>Next time</h4>
            <ul>
              ${tips.map((t) => html`<li>${tipText(t)}</li>`)}
            </ul>
          </div>`
        : nothing
    }
  </section>`;
}
