import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { minutesWorked, type FlightState } from "../../core/flight/index.ts";
import { reviewFor } from "../../core/learning/index.ts";
import type { Topic } from "../../core/records/index.ts";
import { NIGHT_COLORS, courseColor, courseOrder } from "../calendar/index.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import { zone } from "../time.ts";
import { title } from "./shared.ts";

const day = (at: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(at));
const minutes = (b: { start: string; end: string }) =>
  (Date.parse(b.end) - Date.parse(b.start)) / 60_000;

/** A review's day, or that it's waiting. */
const due = (app: TalonApp, at: string) =>
  Date.parse(at) <= app.clock.now().getTime() ? "due now" : day(at);

const scene = (app: TalonApp, body: TemplateResult) =>
  html`<section class="night-scene tab-scene">
    ${nightBackdrop(app.clock.now())}
    <div class="tab-body">${body}</div>
  </section>`;
const lead = (label: string, heading: string, note: string) =>
  html`<div class="tab-lead">
    ${label ? html`<p class="lead-label">${label}</p>` : nothing}
    <h3>${heading}</h3>
    <p class="lead-note">${note}</p>
  </div>`;

/** One star on its class's path. The path runs on to the topics above and below. */
function star(topic: Topic, i: number, count: number): TemplateResult {
  const x = (n: number) => (n % 2 ? 72 : 28);
  const between = (x(i) + x(i + 1)) / 2;
  const known = !reviewFor(topic);
  return html`<div class="path" aria-hidden="true">
    <svg class="line" viewBox="0 0 100 100" preserveAspectRatio="none">
      ${i > 0 ? svg`<path vector-effect="non-scaling-stroke" d="M${between} 0L${x(i)} 50" />` : nothing}
      ${i < count - 1 ? svg`<path vector-effect="non-scaling-stroke" d="M${x(i)} 50L${between} 100" />` : nothing}
    </svg>
    <svg
      class="star ${known ? "lit" : topic.history.at(-1)?.correct ? "half" : ""}"
      style=${`left:${x(i)}%`}
      viewBox="0 0 28 28"
    >
      <path d="M14 3L16.8 11.2L25 14L16.8 16.8L14 25L11.2 16.8L3 14L11.2 11.2Z"></path>
    </svg>
  </div>`;
}

/** The Topics tab. It only shows what Talon knows, so it's safe to open during a Flight. */
export function topicsView(app: TalonApp): TemplateResult {
  const { topics } = app.state;
  if (!topics.length)
    return scene(
      app,
      lead(
        "",
        "No topics yet",
        "Talon quizzes you when a Flight ends. The topics it asks about show up here as stars.",
      ),
    );
  const reviews = topics
    .flatMap((t) => reviewFor(t) ?? [])
    .toSorted((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const next = reviews[0];
  return scene(
    app,
    html`${
      next
        ? lead(
            "Next review",
            next.topic.name,
            `${next.topic.course}, ${next.minutes} minutes, ${due(app, next.dueAt)}`,
          )
        : lead("", "Every star is lit", "You got each topic right twice in a row.")
    }
    ${[...new Set(topics.map((t) => t.course))].map((course) => {
      const own = topics.filter((t) => t.course === course);
      return html`<h4>${course}</h4>
        <ul class="stars-list" aria-label="${course} topics">
          ${own.map((t, i) => {
            const review = reviewFor(t);
            return html`<li>
              ${star(t, i, own.length)}
              <div class="about">
                <span class="name">${t.name}</span>
                ${
                  review
                    ? html`<span class="status">Review ${due(app, review.dueAt)}</span>`
                    : html`<span class="status lit-text">Known</span>`
                }
              </div>
            </li>`;
          })}
        </ul>`;
    })}`,
  );
}

/** Planned and worked minutes for each piece of work in a Flight. */
function progress(app: TalonApp, runner: FlightState) {
  const { assignments } = app.state;
  const order = courseOrder(assignments.map((a) => a.course));
  const rows = new Map<string, { name: string; color: string; planned: number; worked: number }>();
  const row = (block: FlightState["flight"]["blocks"][number]) => {
    const key = block.assignmentId ?? block.topic ?? block.id;
    const work = assignments.find((a) => a.id === block.assignmentId);
    const found = rows.get(key) ?? {
      name: title(block, assignments),
      color: work ? courseColor(work.course, order, NIGHT_COLORS) : NIGHT_COLORS[4],
      planned: 0,
      worked: 0,
    };
    rows.set(key, found);
    return found;
  };
  for (const b of runner.flight.confirmedPlan?.blocks ?? runner.flight.blocks)
    row(b).planned += minutes(b);
  for (const b of runner.flight.blocks) row(b).worked += minutesWorked(runner, b.id);
  return [...rows.values()];
}

/** The Report tab: tonight so far, then earlier Flights. */
export function reportView(app: TalonApp): TemplateResult {
  const runner = app.runner ?? app.completedRunner;
  const tonight = runner ? progress(app, runner) : [];
  const total = (key: "planned" | "worked") =>
    Math.round(tonight.reduce((sum, r) => sum + r[key], 0));
  const past = app.state.flights
    .filter((f) => f.confirmedAt && f.roundId !== runner?.flight.roundId)
    .toSorted((a, b) => Date.parse(b.confirmedAt!) - Date.parse(a.confirmedAt!))
    .slice(0, 7);
  if (!runner && !past.length)
    return scene(
      app,
      lead(
        "",
        "No report yet",
        "Finish a Flight and Talon compares the time you planned with the time you took.",
      ),
    );
  const tallest = Math.max(1, ...tonight.flatMap((r) => [r.planned, r.worked]));
  const height = (n: number) => `${(n / tallest) * 100}%`;
  return scene(
    app,
    html`${
      runner
        ? html`<div class="tab-lead">
              <h3>${app.runner ? "Tonight so far" : "Your last Flight"}</h3>
              <p class="lead-note">
                ${total("worked")} minutes worked of ${total("planned")} planned
              </p>
            </div>
            <div class="skyline-chart" aria-hidden="true">
              ${tonight.map(
                (r) =>
                  html`<div class="building">
                    <div
                      class="worked"
                      style=${`height:${height(r.worked)};background:${r.color}`}
                    ></div>
                    <div class="planned-top" style=${`height:${height(r.planned)}`}></div>
                  </div>`,
              )}
            </div>
            <p class="skyline-key" aria-hidden="true">
              The outline is what you planned. The color is what you've worked.
            </p>
            <ul class="report-rows">
              ${tonight.map(
                (r) =>
                  html`<li>
                    <span class="swatch" style=${`background:${r.color}`}></span>
                    <span class="name">${r.name}</span>
                    <span class="amount"
                      >${Math.round(r.worked)} of ${Math.round(r.planned)} min</span
                    >
                  </li>`,
              )}
            </ul>`
        : nothing
    }
    ${
      past.length
        ? html`<h4>Earlier Flights</h4>
            <ul class="past-rows">
              ${past.map((f) => {
                const done = f.blocks.filter((b) => b.state === "done").length;
                return html`<li>
                  <span>${day(f.confirmedAt!)}</span>
                  <span class="windows" aria-hidden="true"
                    >${f.blocks.map((_, i) => html`<i class=${i < done ? "lit" : ""}></i>`)}</span
                  >
                  <span class="amount">${done} of ${f.blocks.length} done</span>
                </li>`;
              })}
            </ul>`
        : nothing
    }`,
  );
}
