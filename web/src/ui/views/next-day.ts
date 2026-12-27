import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { MIN_WORDS, weakTopics, reviewFor } from "../../core/learning/index.ts";
import type { Report } from "../../core/report/index.ts";
import { SAMPLE_GROUP } from "../../sample/group.ts";
import { NIGHT_COLORS, courseColor, courseOrder } from "../calendar/index.ts";
import { parts } from "../time.ts";
import { accuracyView } from "./accuracy.ts";
import { habitsView } from "./habits.ts";
import { writtenReport } from "./written-report.ts";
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

const noRating = (app: TalonApp) =>
  app.completedRunner?.flight.blocks.some((b) => b.kind === "homework" && b.state === "done")
    ? "No work time was recorded."
    : "Finish an assignment to get one.";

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

/** The evening the Flight belongs to is over. A Flight that runs past midnight keeps its night until 4 AM. */
export function newDay(app: TalonApp): boolean {
  const confirmed = app.completedRunner?.flight.confirmedAt;
  if (!confirmed) return true;
  const night = (at: number) => {
    const p = parts(new Date(at - 4 * 3_600_000));
    return `${p.year}-${p.month}-${p.day}`;
  };
  return night(app.clock.now().getTime()) !== night(Date.parse(confirmed));
}

const row = (name: string, detail: string, go: () => void) =>
  html`<li>
    <button @click=${go}>
      <span class="name">${name}</span><span class="amount">${detail}</span>
    </button>
  </li>`;

/** What a student might want after a Flight. Planning more tonight is rare, so it's kept at the back. */
function nextSteps(app: TalonApp): TemplateResult {
  const quiz = app.quizWork;
  const topic = app.reviewTopic;
  const review = topic && reviewFor(topic);
  const due = review && Date.parse(review.dueAt) <= app.clock.now().getTime();
  const earlier = app.state.flights.filter((f) => f.confirmedAt).length > 1;
  const notes = app.needsNotes;
  const again = newDay(app);
  return html`<section class="next-steps">
    <h4>What's next</h4>
    <ul class="next-rows">
      ${quiz.length ? row("Take the quiz", quiz.map((q) => q.work.title).join(", "), () => (app.quizOpen = true)) : nothing}
      ${
        due
          ? row(`Review ${topic.name}`, `${review.minutes} min`, () => {
              app.screen = "review";
              app.reviewQuestion = false;
              scrollTo(0, 0);
            })
          : nothing
      }
      ${row("See the Flock", "", () => app.openTab("flock", false))}
      ${app.state.topics.length ? row("Practice a class", "", () => app.openTab("topics", false)) : nothing}
      ${earlier ? row("Earlier Flights", "", () => app.openTab("report", false)) : nothing}
    </ul>
    ${
      notes.length || !again
        ? html`<details class="more">
            <summary>More options</summary>
            ${notes.map(
              (a) =>
                html`<form @submit=${(e: SubmitEvent) => app.addNotes(e, a.id)}>
                  <label
                    >Add notes on ${a.title} to
                    ${quiz.some((q) => q.work.id === a.id) ? "be quizzed on them" : "get a quiz"}
                    (${MIN_WORDS} words or more)
                    <textarea name="notes" rows="4" maxlength="20000" required></textarea>
                  </label>
                  <button>Save notes</button>
                </form>`,
            )}
            ${again ? nothing : html`<button @click=${app.newEvening}>Plan more homework</button>`}
          </details>`
        : nothing
    }
  </section>`;
}

export function nextDayView(app: TalonApp): TemplateResult {
  const review = app.reviewTopic;
  const report = app.report;
  const rating = report?.rating ? report.rating.value : null;
  // The other names are made up, so they stay out of a real report.
  const place =
    rating !== null && report?.ranked && !app.live ? standing(rating, SAMPLE_GROUP.members) : null;
  const group = app.live
    ? []
    : [
        ...SAMPLE_GROUP.members.map((m) => ({ ...m, you: false })),
        ...(rating !== null && report?.ranked ? [{ name: "You", rating, you: true }] : []),
      ].sort((a, b) => b.rating - a.rating);
  const asked = app.state.topics.filter((t) => t.history.length);
  const weak = weakTopics(asked, app.state.goal?.courses);
  const topics = [...weak, ...asked.filter((t) => !weak.includes(t))];
  return scene(
    app,
    html`${habitsView(app)}
      <div class="report-top">
        <div>
          ${
            report
              ? html`<div class="tab-lead rating-lead">
                  <p class="rating">
                    <span class="lead-label">Combined rating<span class="sr-only">:</span></span>
                    <span class="rating-digits ${rating === null ? "none" : ""}"
                      >${rating !== null ? digits(Math.round(rating)) : "No rating yet"}</span
                    >
                  </p>
                  ${rating === null ? html`<p class="lead-note">${noRating(app)}</p>` : nothing}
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
                  ${skyline(work(app, report))} ${writtenReport(app, report, newDay(app))}`
              : nothing
          }
        </div>
        ${app.live ? nextSteps(app) : nothing}
      </div>
      ${accuracyView(app)}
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
        app.live
          ? newDay(app)
            ? html`<div class="action-bar">
                <button class="primary" @click=${app.newEvening}>Plan tonight's homework</button>
              </div>`
            : nothing
          : review
            ? html`<div class="action-bar">
                <button
                  class="primary"
                  @click=${() => {
                    app.screen = "review";
                    app.reviewQuestion = false;
                  }}
                >
                  Open ${review.name} review · ${reviewFor(review)?.minutes ?? 10} minutes
                </button>
              </div>`
            : nothing
      }`,
  );
}
