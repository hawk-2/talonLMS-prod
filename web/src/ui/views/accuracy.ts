import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { estimateAccuracy, type Accuracy, type TimedWork } from "../../core/accuracy/index.ts";
import { EARLIER_ESTIMATES } from "../../sample/estimates.ts";
import { zone } from "../time.ts";

/** Read as noon UTC, so the date stays on its own day. */
const day = (date: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
    new Date(`${date}T12:00:00Z`),
  );
const about = (minutes: number) =>
  minutes < 1 ? "less than 1 min" : `about ${Math.round(minutes)} min`;

function summary({ off, change }: Accuracy): string {
  if (!change) return `You were off by ${about(off)} an assignment.`;
  return `Over your last ${change.evenings} evenings, you were off by ${about(change.recent)} an assignment. Before that, it was ${about(change.before)}.`;
}

/** Each finished assignment as a dot, above the line when it ran longer than the student's estimate. */
export function accuracyView(app: TalonApp): TemplateResult | typeof nothing {
  const found = estimateAccuracy(
    app.live
      ? app.state
      : { ...app.state, estimates: [...EARLIER_ESTIMATES, ...app.state.estimates] },
    zone,
  );
  if (!found) return nothing;
  const all = found.evenings.flatMap((e) => e.work);
  const over = (w: TimedWork) => w.worked - w.estimated;
  // The line is in the middle, and both sides use the same scale.
  const most = Math.max(10, Math.ceil(Math.max(...all.map((w) => Math.abs(over(w)))) / 5) * 5);
  const dot = (w: TimedWork) => {
    const far = `${(Math.abs(over(w)) / most) * 50}%`;
    return html`<i
      class=${over(w) < 0 ? "under" : "over"}
      style=${`height:${far}`}
      title=${`${w.title}: ${w.worked} min, estimated ${w.estimated}`}
    ></i>`;
  };
  return html`<section class="accuracy" aria-label="Your estimates over time">
    <h4>Your estimates over time</h4>
    ${app.live ? nothing : html`<p class="accuracy-sample">Made-up history</p>`}
    <p>${summary(found)}</p>
    <div class="accuracy-chart" aria-hidden="true">
      <span class="scale">${most} min longer</span>
      <ol>
        ${found.evenings.map(
          (e) =>
            html`<li>
              <span class="dots">${e.work.map(dot)}</span>
              <span class="date">${day(e.day)}</span>
            </li>`,
        )}
      </ol>
      <span class="scale low">${most} min shorter</span>
    </div>
    <p class="skyline-key" aria-hidden="true">Dot: time worked. Line: your estimate.</p>
    <details class="more">
      <summary>See the times</summary>
      <ul class="report-rows">
        ${found.evenings.toReversed().flatMap((e) =>
          e.work.map(
            (w) =>
              html`<li>
                <span class="name">${w.title}</span>
                <span class="amount">${w.worked} min, estimated ${w.estimated}</span>
                <span class="date">${day(e.day)}</span>
              </li>`,
          ),
        )}
      </ul>
    </details>
  </section>`;
}
