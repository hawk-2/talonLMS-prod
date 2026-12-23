import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { weakTopics, reviewFor } from "../../core/learning/index.ts";
import type { Report } from "../../core/report/index.ts";
import { SAMPLE_GROUP } from "../../sample/group.ts";
import { NIGHT_COLORS, courseColor, courseOrder } from "../calendar/index.ts";
import { habitsView } from "./habits.ts";
import { lead, scene, skyline, starRow, type Work } from "./sections.ts";

/** A test date has no time of day, so it's read as noon to stay on its own day. */
const day = (date: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));

/** Each digit sits in its own equal-width cell so a changing number does not jitter. */
const digits = (n: number | string) =>
  [...String(n)].map((c) => html`<span class="digit">${c}</span>`);

const ordinal = (n: number) => {
  const r = n % 100;
  if (r >= 11 && r <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]!;
};

/** Where the student stands among the sample group tonight. */
function standing(rating: number, members: readonly { name: string; rating: number }[]) {
  const mine = Math.round(rating);
  const above = members
    .filter((m) => Math.round(m.rating) > mine)
    .sort((a, b) => a.rating - b.rating)[0];
  const rank = members.filter((m) => Math.round(m.rating) > mine).length + 1;
  return {
    rank,
    total: members.length + 1,
    above,
    behind: above ? Math.round(above.rating) - mine : 0,
  };
}

/** Planned and worked minutes from the report, in each class's color. */
function work(app: TalonApp, report: Report): Work[] {
  const { assignments } = app.state;
  const order = courseOrder(assignments.map((a) => a.course));
  const runner = app.completedRunner;
  const recorded = (id: string) =>
    runner?.intervals.some((i) =>
      runner.flight.blocks.some((b) => b.id === i.blockId && b.assignmentId === id),
    );
  return report.assignments.map((a) => ({
    name: a.title,
    color: courseColor(
      assignments.find((x) => x.id === a.assignmentId)?.course ?? "",
      order,
      NIGHT_COLORS,
    ),
    planned: a.plannedMinutes.value,
    worked: a.actualMinutes.value,
    missing: recorded(a.assignmentId)
      ? undefined
      : `${Math.round(a.plannedMinutes.value)} min planned, none recorded`,
  }));
}

export function nextDayView(app: TalonApp): TemplateResult {
  const review = app.reviewTopic;
  const report = app.report;
  const rating = report?.rating ? report.rating.value : null;
  // The other names are made up, so they stay out of a real report.
  const place = rating !== null && !app.live ? standing(rating, SAMPLE_GROUP.members) : null;
  const group = app.live
    ? []
    : [
        ...SAMPLE_GROUP.members.map((m) => ({ ...m, you: false })),
        ...(rating !== null ? [{ name: "You", rating, you: true }] : []),
      ].sort((a, b) => b.rating - a.rating);
  const asked = app.state.topics.filter((t) => t.history.length);
  const weak = weakTopics(asked, app.state.goal?.courses);
  const topics = [...weak, ...asked.filter((t) => !weak.includes(t))];
  return scene(
    app,
    html`${habitsView(app)}
    ${
      report
        ? html`<div class="tab-lead rating-lead">
            <p class="rating">
              <span class="lead-label">Combined rating<span class="sr-only">:</span></span>
              <span class="rating-digits ${rating === null ? "none" : ""}"
                >${rating !== null ? digits(Math.round(rating)) : "Unavailable"}</span
              >
            </p>
            ${
              place
                ? html`<p class="lead-note">
                    ${place.rank}${ordinal(place.rank)} of ${place.total} in the sample
                    group${place.above ? `, ${place.behind} behind ${place.above.name}` : ""}
                  </p>`
                : nothing
            }
          </div>`
        : lead("", "No report yet", "It shows up after your first Flight.")
    }
    ${
      report
        ? html`<h4>Planned and worked</h4>
            ${skyline(work(app, report))}
            <p class="advice">${report.worked} ${report.tryTonight}</p>`
        : nothing
    }
    ${
      group.length
        ? html`<h4>Sample group</h4>
            <ol class="group-rows">
              ${group.map(
                (m) =>
                  html`<li class=${m.you ? "you" : ""}>
                    <span class="name">${m.name}</span>
                    <span class="amount">${Math.round(m.rating)}</span>
                  </li>`,
              )}
            </ol>`
        : nothing
    }
    ${
      topics.length
        ? html`<h4>Topics</h4>
            <ul class="stars-list">
              ${topics.map((t, i) => starRow(app, t, i, topics.length))}
            </ul>`
        : nothing
    }
    ${
      app.dates.length
        ? html`<h4>Test dates</h4>
            <ul class="date-rows">
              ${app.dates.map(
                (d, i) =>
                  html`<li>
                    <p class="name">${d.course}: ${day(d.date)}</p>
                    <p class="date-detail">${d.sentence} (${d.where})</p>
                    <div class="date-actions">
                      ${
                        d.confirmed
                          ? html`<span class="lit-text">Confirmed</span>`
                          : html`<button
                              aria-label="Confirm ${d.course} test date"
                              @click=${() => app.updateDate(i)}
                            >
                              Confirm
                            </button>`
                      }
                      <details>
                        <summary>Change date</summary>
                        <form
                          @submit=${(e: SubmitEvent) => {
                            e.preventDefault();
                            const form = e.target as HTMLFormElement;
                            app.updateDate(i, String(new FormData(form).get("date")));
                            if (!app.error) form.closest("details")!.open = false;
                          }}
                        >
                          <label
                            >New date <input type="date" name="date" required .value=${d.date}
                          /></label>
                          <button>Save date</button>
                        </form>
                      </details>
                    </div>
                  </li>`,
              )}
            </ul>`
        : nothing
    }
    ${
      review || app.live
        ? html`<div class="action-bar">
            ${
              review
                ? html`<button
                    class=${app.live ? "" : "primary"}
                    @click=${() => {
                      app.screen = "review";
                      app.reviewQuestion = false;
                    }}
                  >
                    Open ${review.name} review · ${reviewFor(review)?.minutes ?? 10} minutes
                  </button>`
                : nothing
            }${
              app.live
                ? html`<button class="primary" @click=${app.newEvening}>Plan more homework</button>`
                : nothing
            }
          </div>`
        : nothing
    }`,
  );
}
