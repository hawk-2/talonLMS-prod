import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { EXTERNAL, openWork } from "../../core/live/index.ts";
import { practiceFor, reviewFor } from "../../core/learning/index.ts";
import type { Topic } from "../../core/records/index.ts";
import { NIGHT_COLORS, courseColor, courseOrder } from "../calendar/index.ts";
import { wide } from "../hawk/looks.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import { format } from "../time.ts";
import { lead, scene, starRow } from "./sections.ts";
import { detailsButton } from "./work-details.ts";

interface ClassInfo {
  name: string;
  topics: Topic[];
  /** Topics whose review day has come. */
  due: number;
  work: ReturnType<typeof openWork>;
}

/** Every class Talon knows, always in the same order so the list never moves under a tap. */
export function classList(app: TalonApp): ClassInfo[] {
  const now = app.clock.now();
  const open = openWork(app.state, now);
  const { topics } = app.state;
  const names = new Set([
    ...app.classes,
    ...topics.map((t) => t.course),
    ...open.map((a) => a.course),
  ]);
  names.delete(EXTERNAL);
  return [...names]
    .map((name) => {
      const own = topics.filter((t) => t.course === name);
      const due = own.filter((t) => {
        const review = reviewFor(t);
        return review && Date.parse(review.dueAt) <= now.getTime();
      }).length;
      return { name, topics: own, due, work: open.filter((a) => a.course === name) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const counted = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const STAR = svg`<path d="M14 3L16.8 11.2L25 14L16.8 16.8L14 25L11.2 16.8L3 14L11.2 11.2Z"></path>`;

function classRow(app: TalonApp, c: ClassInfo, color: string, current: boolean): TemplateResult {
  const status = [
    c.due ? `${c.due} to review` : "",
    c.work.length ? counted(c.work.length, "assignment") : "",
  ].filter(Boolean);
  return html`<li>
    <button
      class="class-row"
      aria-current=${current ? "true" : "false"}
      @click=${() => app.openClass(c.name)}
    >
      <span class="swatch" style=${`background:${color}`}></span>
      <span class="name">${c.name}</span>
      <span class="class-note ${c.due ? "due" : ""}"
        >${status.join(", ") || (c.topics.length ? "All caught up" : "Nothing due")}</span
      >
      <span class="mini-stars" aria-hidden="true"
        >${c.topics
          .slice(0, 6)
          .map(
            (t) => html`<svg class=${reviewFor(t) ? "" : "lit"} viewBox="0 0 28 28">${STAR}</svg>`,
          )}</span
      >
    </button>
  </li>`;
}

/** Questions from quizzes the student already took, one at a time. */
function practiceView(app: TalonApp): TemplateResult {
  const { questions, index, answer, right } = app.practice!;
  const q = questions[index];
  if (!q)
    return html`<div class="practice" role="status">
      <h4>${right} of ${questions.length} right</h4>
      <button class="primary" @click=${() => (app.practice = null)}>Done</button>
    </div>`;
  return html`<div class="practice">
    <p class="practice-count">${index + 1} of ${questions.length}</p>
    <h4>${q.question}</h4>
    <div class="practice-choices">
      ${q.choices.map((c, i) => {
        const mark =
          answer === null ? "" : i === q.rightChoice ? "right" : i === answer ? "wrong" : "";
        return html`<button
          class=${mark}
          ?disabled=${answer !== null}
          @click=${() => app.answerPractice(i)}
        >
          ${c}${mark ? html`<span class="mark">${mark === "right" ? "Right answer" : "Your answer"}</span>` : nothing}
        </button>`;
      })}
    </div>
    ${
      answer === null
        ? html`<button class="link" @click=${() => (app.practice = null)}>Stop practicing</button>`
        : html`<p role="status">${q.explanation}</p>
            <button class="primary" @click=${app.nextPractice}>
              ${index + 1 < questions.length ? "Next question" : "Finish"}
            </button>`
    }
  </div>`;
}

function classPage(app: TalonApp, c: ClassInfo): TemplateResult {
  const questions = practiceFor(app.state, c.name);
  const test = app.dates.find((d) => d.course === c.name);
  const topics = html`<div class="class-part">
    <h4>Topics</h4>
    ${
      c.topics.length
        ? html`<ul class="stars-list" aria-label="${c.name} topics">
            ${c.topics.map((t, i) => starRow(app, t, i, c.topics.length))}
          </ul>`
        : html`<p class="lead-note">They show up after a quiz on this class.</p>`
    }
  </div>`;
  return html`<section class="class-page" aria-labelledby="class-name">
    ${
      wide()
        ? nothing
        : html`<button class="link back-to-classes" @click=${() => app.openClass("")}>
            All classes
          </button>`
    }
    <header>
      <h3 id="class-name" tabindex="-1">${c.name}</h3>
      ${
        questions.length && !app.practice
          ? html`<button class="primary" @click=${() => app.startPractice(c.name, questions)}>
              Practice ${counted(questions.length, "question")}
            </button>`
          : nothing
      }
    </header>
    ${
      app.practice
        ? practiceView(app)
        : html`<div class="class-parts">
            ${topics}
            <div class="class-part">
              <h4>Homework</h4>
              ${
                c.work.length
                  ? html`<ul class="class-work">
                      ${c.work.map(
                        (a) =>
                          html`<li>
                            ${detailsButton(
                              app,
                              a,
                              html`<strong>${a.title}</strong><span>Due ${format(a.dueAt)}</span>`,
                              { look: "work-link" },
                            )}
                          </li>`,
                      )}
                    </ul>`
                  : html`<p class="lead-note">Nothing due.</p>`
              }
              ${
                test
                  ? html`<h4>${test.kind === "quiz" ? "Quiz" : "Test"}</h4>
                      <p class="lead-note">
                        ${new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${test.date}T12:00:00Z`))}${test.confirmed ? "" : ", not confirmed yet"}
                      </p>`
                  : nothing
              }
            </div>
          </div>`
    }
  </section>`;
}

/**
 * The Topics tab: every class, and one of them open. Practice only repeats questions the student
 * has already answered, so it's safe to open during a Flight.
 */
export function topicsView(app: TalonApp): TemplateResult {
  const classes = classList(app);
  if (!classes.length)
    return scene(app, lead("", "No classes yet", "Link your school or add homework to see them."));
  const order = courseOrder(app.state.assignments.map((a) => a.course));
  const all = [...order, ...classes.map((c) => c.name).filter((name) => !order.includes(name))];
  const open =
    classes.find((c) => c.name === app.openedClass) ??
    (wide() ? (classes.find((c) => c.due) ?? classes[0]) : undefined);
  return html`<section class="night-scene tab-scene topics-scene">
    ${nightBackdrop(app.clock.now())}
    <div class="topics">
      ${
        open && !wide()
          ? nothing
          : html`<ul class="class-list" aria-label="Classes">
              ${classes.map((c) => classRow(app, c, courseColor(c.name, all, NIGHT_COLORS), c === open))}
            </ul>`
      }
      ${open ? classPage(app, open) : nothing}
    </div>
  </section>`;
}
