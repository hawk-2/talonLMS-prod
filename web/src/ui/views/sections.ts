import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { minutesWorked, type FlightState } from "../../core/flight/index.ts";
import { reviewFor } from "../../core/learning/index.ts";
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

/** The Topics tab. It only shows what Talon knows, so it's safe to open during a Flight. */
export function topicsView(app: TalonApp): TemplateResult {
  const { topics } = app.state;
  if (!topics.length)
    return html`<section class="tab">
      <h3 class="course-name">No topics yet</h3>
      <p>Talon quizzes you when a Flight ends. The topics it asks about show up here.</p>
    </section>`;
  return html`<section class="tab">
    ${[...new Set(topics.map((t) => t.course))].map(
      (course) =>
        html`<h3 class="course-name">${course}</h3>
          <ul class="topic-rows" aria-label="${course} topics">
            ${topics
              .filter((t) => t.course === course)
              .map((t) => {
                const next = reviewFor(t);
                return html`<li class="topic-row">
                  <span class="topic-name">${t.name}</span>
                  <span class="topic-status ${next ? "review" : "known"}"
                    >${next ? "To review" : "Known"}</span
                  >
                  <span class="topic-due">${next ? day(next.dueAt) : ""}</span>
                </li>`;
              })}
          </ul>`,
    )}
  </section>`;
}

/** Planned and worked minutes for each piece of work in a Flight. */
function progress(app: TalonApp, runner: FlightState) {
  const rows = new Map<string, { name: string; planned: number; worked: number }>();
  const row = (block: FlightState["flight"]["blocks"][number]) => {
    const key = block.assignmentId ?? block.topic ?? block.id;
    const found = rows.get(key) ?? {
      name: title(block, app.state.assignments),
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
  const past = app.state.flights.filter(
    (f) => f.confirmedAt && f.roundId !== runner?.flight.roundId,
  );
  if (!runner && !past.length)
    return html`<section class="tab">
      <h3 class="course-name">No report yet</h3>
      <p>Finish a Flight and Talon compares the time you planned with the time you took.</p>
    </section>`;
  return html`<section class="tab">
    ${
      runner
        ? html`<h3 class="course-name">${app.runner ? "Tonight so far" : "Your last Flight"}</h3>
            <div class="stats">
              <div class="stat">
                <p class="num stat-num">${total("worked")}</p>
                <h3>Min worked</h3>
              </div>
              <div class="stat">
                <p class="num stat-num">${total("planned")}</p>
                <h3>Min planned</h3>
              </div>
            </div>
            <ul class="topic-rows as-typed">
              ${tonight.map(
                (r) =>
                  html`<li class="topic-row">
                    <span class="topic-name">${r.name}</span>
                    <span class="topic-status">${Math.round(r.worked)} min</span>
                    <span class="topic-due">of ${Math.round(r.planned)} planned</span>
                  </li>`,
              )}
            </ul>`
        : nothing
    }
    ${
      past.length
        ? html`<h3 class="course-name">Earlier Flights</h3>
            <ul class="topic-rows as-typed">
              ${past
                .toSorted((a, b) => Date.parse(b.confirmedAt!) - Date.parse(a.confirmedAt!))
                .slice(0, 7)
                .map(
                  (f) =>
                    html`<li class="topic-row">
                      <span class="topic-name">${day(f.confirmedAt!)}</span>
                      <span class="topic-status"
                        >${f.blocks.filter((b) => b.state === "done").length} of
                        ${f.blocks.length}</span
                      >
                      <span class="topic-due">blocks done</span>
                    </li>`,
                )}
            </ul>`
        : nothing
    }
  </section>`;
}
