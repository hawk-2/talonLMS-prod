import type { PlanPoint } from "../../core/plan-check/index.ts";
import { withFiles } from "../../core/files/index.ts";
import { fileButtons } from "./file-buttons.ts";
import { LitElement, html, svg, nothing, type TemplateResult } from "lit";
import { guard } from "lit/directives/guard.js";
import type { TalonApp } from "../main.ts";
import { checkPlan, type Problem } from "../../core/flight/index.ts";
import { burnoutRisks, REST_MINUTES, type BurnoutRisk } from "../../core/burnout/index.ts";
import { estimateView } from "../../core/estimates/index.ts";
import { NO_INSTRUCTIONS } from "../../core/live/index.ts";
import { clock, parts } from "../time.ts";
import { askPlaces, calendarOffer, eventsTonight } from "./calendar-link.ts";
import type { BlockDetail, CalendarOverlap, TalonCalendar } from "../calendar/index.ts";

const warnIcon = svg`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3.5 22 20H2z"></path><path d="M12 10v4.5M12 17.2v.1"></path></svg>`;

/** "Pre-calc" reads as "pre-calc" in the middle of a sentence; "Chem Lab" stays as written. */
const midSentence = (title: string) =>
  /[A-Z]/.test(title.slice(1)) ? title : title.charAt(0).toLowerCase() + title.slice(1);

/**
 * Warning cards for the shared time the calendar reports. It renders into the page (no shadow
 * root) so the app's styles apply, and re-reads the calendar's `overlaps` whenever the plan
 * it was given changes or the calendar emits `calendar-change`.
 */
export class PlanningOverlaps extends LitElement {
  static properties = {
    plan: { attribute: false },
    overlaps: { state: true },
  };
  declare plan: unknown;
  declare overlaps: CalendarOverlap[];
  private watched: TalonCalendar | null = null;
  private readonly onChange = () => void this.refresh();

  constructor() {
    super();
    this.overlaps = [];
  }
  createRenderRoot() {
    return this;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.watched?.removeEventListener("calendar-change", this.onChange);
    this.watched = null;
  }
  updated() {
    void this.refresh();
  }
  private async refresh() {
    const cal = this.parentElement?.querySelector<TalonCalendar>("talon-calendar") ?? null;
    if (cal !== this.watched) {
      this.watched?.removeEventListener("calendar-change", this.onChange);
      cal?.addEventListener("calendar-change", this.onChange);
      this.watched = cal;
    }
    if (!cal) return;
    await cal.updateComplete;
    const next = cal.overlaps;
    if (JSON.stringify(next) !== JSON.stringify(this.overlaps)) this.overlaps = next;
  }
  render() {
    if (!this.overlaps.length) return nothing;
    return html`<section class="overlap-cards" aria-label="Overlap warnings">
      ${this.overlaps.map((o) => {
        const subject = o.first.fixed ? o.first : o.second.fixed ? o.second : o.first;
        return html`<article class="overlap-card">
          <span class="overlap-icon">${warnIcon}</span>
          <div class="overlap-body">
            <h3>${subject.title} overlap</h3>
            <p>${o.second.title} starts before ${midSentence(o.first.title)} ends.</p>
          </div>
          <p class="overlap-min"><span class="num">${o.minutes}</span> min overlap</p>
        </article>`;
      })}
    </section>`;
  }
}
if (!customElements.get("talon-planning-overlaps")) {
  customElements.define("talon-planning-overlaps", PlanningOverlaps);
}

export function problemText(app: TalonApp, p: Problem): string {
  const title = (assignmentId: string) =>
    app.state.assignments.find((a) => a.id === assignmentId)?.title ?? "An assignment";
  const blockTitle = (blockId: string) => {
    const block = app.draft.blocks.find((b) => b.id === blockId);
    return block?.assignmentId ? title(block.assignmentId) : "A block";
  };
  switch (p.kind) {
    case "deadline":
      return `${blockTitle(p.blockId)} ends after it's due.`;
    case "stop-time":
      return `${blockTitle(p.blockId)} runs past the end of the Flight.`;
    case "underplanned":
      return `${title(p.assignmentId)} needs ${p.missingMinutes} more minutes.`;
    default:
      return "Some blocks overlap. Move or shorten one first.";
  }
}

const hours = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  return [h && `${h} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");
};
function riskText(app: TalonApp, r: BurnoutRisk): { title: string; detail: string } {
  switch (r.kind) {
    case "long-stretch":
      return {
        title: `${hours(r.minutes)} without a break`,
        detail: `From ${clock(r.start)} to ${clock(r.end)}. Leave ${REST_MINUTES} minutes free somewhere in the middle.`,
      };
    case "hard-run": {
      const names = r.assignmentIds.map(
        (id) => app.state.assignments.find((a) => a.id === id)?.title ?? "An assignment",
      );
      return {
        title: "Hard work back to back",
        detail: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}. Put something easier or a break between them.`,
      };
    }
    case "heavy-evening":
      return {
        title: `${hours(r.minutes)} of homework tonight`,
        detail: "That's a lot for one evening. Move anything that isn't due tomorrow.",
      };
    case "late-night":
      return {
        title: `Homework until ${clock(r.end)}`,
        detail: "That cuts into sleep. Start earlier or move something to tomorrow.",
      };
  }
}
/** Shown while planning. The student can still confirm the plan as it is. */
function burnoutView(app: TalonApp): TemplateResult | typeof nothing {
  const risks = burnoutRisks(
    app.draft.blocks,
    app.planned.assignments,
    app.planned.estimates,
    (time) => Number(parts(new Date(time)).hour),
  );
  if (!risks.length) return nothing;
  return html`<section class="overlap-cards" aria-label="Burnout warnings">
    <h3 class="burnout-title">Burnout risk</h3>
    ${risks.map((r) => {
      const { title, detail } = riskText(app, r);
      return html`<article class="overlap-card">
        <span class="overlap-icon">${warnIcon}</span>
        <div class="overlap-body">
          <h4>${title}</h4>
          <p>${detail}</p>
        </div>
      </article>`;
    })}
  </section>`;
}

const NONE = [NO_INSTRUCTIONS, "No instructions added."];
/** What a block's pop-up says about its assignment. Mock data shows this on its own screen. */
function details(app: TalonApp): Record<string, BlockDetail> {
  if (!app.live) return {};
  return Object.fromEntries(
    app.work.map((a) => {
      const { talon } = estimateView(app.state, a.id);
      const given = withFiles(a, NO_INSTRUCTIONS).instructions;
      return [
        a.id,
        {
          suggested: talon?.shownMinutes,
          reason: talon?.reason,
          instructions: NONE.includes(given) ? undefined : given,
          more: fileButtons(app, a, "quiet"),
        },
      ];
    }),
  );
}

/** What Talon AI noticed. It goes away when the plan changes. */
function planCheckView(app: TalonApp): TemplateResult | typeof nothing {
  const { view } = app.planCheck;
  if (view === null) return nothing;
  if (view === "failed")
    return html`<section class="plan-check" aria-label="Plan check">
      <p role="status">Talon AI couldn't check this plan. You can still confirm it.</p>
    </section>`;
  const { check, titleOf } = view;
  /** The blocks a sentence is about, unless it names them itself. */
  const point = ({ blocks, text }: PlanPoint) => {
    const names = [...new Set(blocks.map(titleOf))];
    return names.every((name) => text.toLowerCase().includes(name.toLowerCase()))
      ? text
      : html`<b>${names.join(", ")}.</b> ${text}`;
  };
  return html`<section class="plan-check" aria-label="Plan check">
    <h3>Plan check</h3>
    <p class="written-by" role="status">Written by Talon AI</p>
    <h4>What works</h4>
    <p>${point(check.works)}</p>
    ${
      check.risks.length
        ? html`<h4>Watch out for</h4>
            <ul>
              ${check.risks.map((r) => html`<li>${point(r)}</li>`)}
            </ul>`
        : nothing
    }
  </section>`;
}

export function planningView(app: TalonApp): TemplateResult {
  // Linked calendars keep two weeks of past events for the report. They don't belong on this plan.
  const opening = Date.parse(app.opening());
  // Tomorrow's would be drawn far below it.
  const stop = Date.parse(app.draft.stopTime);
  const busy = app.state.fixedEvents.filter(
    (e) => Date.parse(e.end) > opening && Date.parse(e.start) < stop,
  );
  const linked = app.live ? eventsTonight(app) : [];
  const problems = checkPlan(app.draft, app.planned.assignments, app.planned.estimates, busy);
  // Overlaps, including blocks over fixed events, already show as cards under the calendar.
  // Work that's still waiting to be placed shows in the "To place" list.
  const waiting = new Set(app.unplaced.map((u) => u.block.assignmentId));
  const others = problems.filter(
    (p) =>
      p.kind !== "overlap" &&
      p.kind !== "fixed-event" &&
      !(p.kind === "deadline" && app.lateAlready(p.assignmentId)) &&
      !(p.kind === "underplanned" && waiting.has(p.assignmentId)),
  );
  // Lit hands a list over again on every render, and Talon renders when the minute changes. Without
  // `guard`, that would put back a block the student is still moving.
  return html`<section class="planning">
    ${calendarOffer(app)} ${app.live ? askPlaces(app) : nothing}
    <talon-calendar
      .opening=${app.opening()}
      .stopTime=${app.draft.stopTime}
      .blocks=${guard([app.draft.blocks], () => app.draft.blocks)}
      .unplaced=${guard([app.unplaced], () => app.unplaced)}
      .assignments=${app.state.assignments}
      .fixedEvents=${busy}
      .offEvents=${linked.filter((e) => !e.on)}
      .switchable=${linked.map((e) => e.id)}
      @event-switch=${(e: CustomEvent<{ id: string; on: boolean }>) => app.switchEvent(e.detail.id, e.detail.on)}
      .details=${details(app)}
      .now=${app.clock.now().toISOString()}
      @calendar-change=${app.calendarChange}
    ></talon-calendar>
    <talon-planning-overlaps
      .plan=${[app.draft.blocks, busy, app.unplaced]}
    ></talon-planning-overlaps>
    ${burnoutView(app)} ${planCheckView(app)}
    ${
      others.length
        ? html`<h3>Other problems</h3>
            <ul class="problems">
              ${others.map((p) => html`<li>${problemText(app, p)}</li>`)}
            </ul>`
        : ""
    }
    <div class="action-bar">
      <button class="back" @click=${app.back}>Back</button>
      ${
        app.planCheck.offered
          ? html`<button
              ?disabled=${!app.planCheck.ready || app.planCheck.busy}
              @click=${app.checkPlan}
            >
              ${app.planCheck.busy ? "Checking…" : "Check plan"}
            </button>`
          : nothing
      }
      <button class="primary" @click=${app.confirmFlight}>Confirm Flight</button>
    </div>
  </section>`;
}
