import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { currentBreak, timeLeft } from "../../core/flight/index.ts";
import { openWork } from "../../core/live/index.ts";
import type { Assignment, Block } from "../../core/records/index.ts";
import { NIGHT_COLORS, courseColor, courseOrder } from "../calendar/index.ts";
import { dueNext } from "../due.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import { perch } from "../scene/perch.ts";
import { clock } from "../time.ts";
import { digits, spoken, wholeSeconds } from "./flight.ts";
import { newDay } from "./next-day.ts";
import { title } from "./shared.ts";

/** A phone has room for this many rows under the hawk. */
const ROWS = 4;

interface Row {
  name: string;
  detail: string;
  color?: string;
  go?: () => void;
}
interface Home {
  title: string;
  note: string;
  rows: Row[];
  button: string;
  go: () => void;
  /** Seconds left on what's running. The hawk is in the air for as long as a Flight is on. */
  left?: number;
  flying?: boolean;
}

/** Mock data has no school to mark its work open. */
const stillOpen = (app: TalonApp): Assignment[] => {
  if (app.live) return openWork(app.state, app.clock.now());
  const done = new Set(app.state.finishedWork.map((w) => w.assignmentId));
  return app.state.assignments
    .filter((a) => !done.has(a.id))
    .toSorted((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
};

const colorOf = (app: TalonApp, work?: Assignment) =>
  work
    ? courseColor(
        work.course,
        courseOrder(app.state.assignments.map((a) => a.course)),
        NIGHT_COLORS,
      )
    : NIGHT_COLORS[4];
const blockRow = (app: TalonApp, b: Block, detail: string): Row => ({
  name: title(b, app.state.assignments),
  detail,
  color: colorOf(
    app,
    app.state.assignments.find((a) => a.id === b.assignmentId),
  ),
});

function inFlight(app: TalonApp): Home {
  const runner = app.runner!;
  const now = app.clock.now().getTime();
  const { blocks } = runner.flight;
  const running = blocks.find((b) => b.state === "running");
  const pause = currentBreak(runner, now);
  const next = blocks
    .filter((b) => b.state === "planned")
    .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const left = pause
    ? (Date.parse(pause.end) - now) / 60_000
    : running && timeLeft(runner, running.id, app.clock);
  const lead = pause ? undefined : (running ?? next);
  return {
    title: pause ? "Break" : lead ? title(lead, app.state.assignments) : "Nothing left tonight",
    note: left !== undefined ? "Time left" : lead ? `Starts at ${clock(lead.start)}` : "",
    rows: next && next !== lead ? [blockRow(app, next, `Next, ${clock(next.start)}`)] : [],
    button: "Open Flight",
    go: () => app.closePanel(),
    left: left === undefined ? undefined : wholeSeconds(left),
    flying: true,
  };
}

/** The Flight has ended, and it's still the same night. */
function afterFlight(app: TalonApp): Home {
  const blocks = app.draft.blocks.filter((b) => b.state !== "moved");
  const quiz = app.screen === "next-day" && app.quizWork.length > 0;
  const [button, go] = ((): [string, () => void] => {
    if (app.screen === "quiz") return ["Back to the quiz", () => app.closePanel()];
    if (app.screen === "results") return ["See your answers", () => app.closePanel()];
    if (app.screen === "end" && app.openBlocks.length) return ["Finish up", () => app.closePanel()];
    if (app.screen === "end" && !app.live)
      return [
        "Take the 2-minute quiz",
        () => {
          app.closePanel();
          void app.quiz();
        },
      ];
    if (quiz)
      return [
        "Take the 2-minute quiz",
        () => {
          app.closePanel();
          app.quizOpen = true;
        },
      ];
    return ["See your report", () => app.closePanel()];
  })();
  return {
    title: "Done for tonight",
    note: app.screen === "next-day" ? "Your report is ready." : "Your report comes after this.",
    rows: blocks.map((b) => blockRow(app, b, b.state === "done" ? "Done" : "Not finished")),
    button,
    go,
  };
}

/** Opens the homework list with its form ready. */
async function addHomework(app: TalonApp) {
  app.closePanel();
  await app.updateComplete;
  const form = app.renderRoot.querySelector<HTMLDetailsElement>(".homework details");
  if (!form) return;
  form.open = true;
  form.querySelector("input")?.focus();
}

function toPlan(app: TalonApp): Home {
  const now = app.clock.now();
  const work = stillOpen(app);
  const due = dueNext(work, app.dates, now);
  const reported = app.screen === "next-day" || app.screen === "review";
  const rows: Row[] = due.rows.map(({ work: a, when }) => ({
    name: a.title,
    detail: when,
    color: colorOf(app, a),
  }));
  const rating = app.report?.rating?.value;
  if (reported && rating !== undefined)
    rows.push({
      name: "Last Flight",
      detail: String(Math.round(rating)),
      go: () => app.closePanel(),
    });
  const home = { ...due, rows };
  if (reported) {
    home.note = "Your report is ready.";
    // Mock data has one evening, so its next step is the report.
    if (!app.live) return { ...home, button: "See your report", go: () => app.closePanel() };
  }
  const plan = () => {
    app.panel = "";
    if (reported) app.newEvening();
    else app.closePanel();
  };
  if (work.length) {
    const started = app.screen === "planning" && app.draft.blocks.length > 0;
    return { ...home, button: started ? "Finish your plan" : "Plan tonight", go: plan };
  }
  if (app.live && !reported) {
    if (!app.helperChecked || app.syncing)
      return { ...home, title: "Getting your homework", button: "Open homework", go: plan };
    if (!app.linkedAccounts.length && !app.account.lapsed)
      return {
        ...home,
        title: "No school linked",
        button: "Link a school",
        go: () => app.openConnect(),
      };
  }
  return {
    ...home,
    button: "Add homework",
    go: () => {
      if (reported) app.newEvening();
      void addHomework(app);
    },
  };
}

function homeOf(app: TalonApp): Home {
  if (app.runner && app.screen === "flight") return inFlight(app);
  if (["end", "quiz", "results"].includes(app.screen)) return afterFlight(app);
  if (app.screen === "next-day" && !newDay(app)) return afterFlight(app);
  const home = toPlan(app);
  // An account that stopped working goes first, since the list may be missing work.
  const stopped = (app.helper?.accounts ?? []).filter((a) => a.stopped);
  for (const { id, name } of [
    ...(app.account.lapsed ? [{ id: "blackbaud" as const, name: "Blackbaud" }] : []),
    ...stopped,
  ])
    home.rows.unshift({
      name: `${name} signed you out`,
      detail: "Link again",
      go: () => app.openConnect(id),
    });
  // Homework read earlier is still here, but nothing new will come in.
  const unlinked = app.live && app.helperChecked && !app.linkedAccounts.length;
  if (unlinked && home.rows.length && !app.account.lapsed && !stopped.length)
    home.rows.unshift({
      name: "No school linked",
      detail: "Link a school",
      go: () => app.openConnect(),
    });
  return home;
}

const row = (r: Row) => {
  const inside = html`<span class="swatch" style=${`background:${r.color ?? "var(--gold)"}`}></span
    ><span class="name">${r.name}</span><span class="amount">${r.detail}</span>`;
  return html`<li>${r.go ? html`<button @click=${r.go}>${inside}</button>` : inside}</li>`;
};

/** Where Talon opens: what's due, or what tonight's Flight is doing, and the one thing to do next. */
export function homeView(app: TalonApp): TemplateResult {
  const now = app.clock.now();
  const home = homeOf(app);
  // The last row says how many didn't fit.
  const shown = home.rows.length > ROWS ? home.rows.slice(0, ROWS - 1) : home.rows;
  const hidden = home.rows.length - shown.length;
  return html`<section class="night-scene home-scene ${home.flying ? "flying" : "landed"}">
    ${nightBackdrop(now)}
    <div class="home-lead">
      <h3 class="home-title">${home.title}</h3>
      ${home.note ? html`<p class="home-note">${home.note}</p>` : nothing}
      ${
        home.left === undefined
          ? nothing
          : html`<div class="digits" role="timer" aria-label=${`Time left: ${spoken(home.left)}`}>
              ${digits(home.left)}
            </div>`
      }
    </div>
    <div class="hawk-slot" aria-hidden="true" data-hawk>
      ${
        home.flying
          ? html`<talon-hawk look=${app.look} ?still=${app.unveiling}></talon-hawk>`
          : html`${perch(now, true)}<talon-hawk
                look=${app.look}
                rests
                big
                ?still=${app.unveiling}
              ></talon-hawk>`
      }
    </div>
    <div class="home-card">
      ${
        shown.length
          ? html`<ul class="home-rows" aria-label=${home.title}>
              ${shown.map(row)} ${hidden ? html`<li class="more">${hidden} more</li>` : nothing}
            </ul>`
          : nothing
      }
      <div class="action-bar">
        <button class="primary" @click=${home.go}>${home.button}</button>
      </div>
    </div>
  </section>`;
}
