// Talon AI's look at the plan: what it's sent, and which plan its reply belongs to.
import { burnoutRisks } from "../core/burnout/index.ts";
import { estimateView } from "../core/estimates/index.ts";
import {
  MOST_BLOCKS,
  MOST_EVENTS,
  blockCourse,
  blockTitle,
  httpPlanChecker,
  type PlanCheck,
  type PlanFacts,
} from "../core/plan-check/index.ts";
import { difficulty } from "../core/score/index.ts";
import { helperStatus, modelFetch } from "./live.ts";
import type { TalonApp } from "./main.ts";
import { localValue, parts } from "./time.ts";
import { title } from "./views/shared.ts";

const DAY = 86_400_000;
/** Blocks are sent under short names, so a saved id never leaves the browser. */
const nameOf = (i: number) => `b${i + 1}`;

export class PlanChecks {
  /** The plan being checked, as sent. */
  private asking = "";
  private answer?: { plan: string; check: PlanCheck | null };

  constructor(private app: TalonApp) {}

  /** The student's plan in order, without calendar names, notes or instructions. */
  private get facts(): PlanFacts {
    const { app } = this;
    const { draft, state } = app;
    const local = (at: string) => localValue(new Date(at));
    const opening = app.opening();
    const midnight = Date.parse(`${local(opening).slice(0, 10)}T00:00Z`);
    // Read as if the student's clock were UTC, so a clock change can't stretch the evening.
    const minute = (at: string) =>
      Math.round((Date.parse(`${local(at).slice(0, 16)}Z`) - midnight) / 60_000);
    const placed = draft.blocks.toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start));
    return {
      day: local(opening).slice(0, 10),
      blocks: placed.map((b, i) => {
        const work = state.assignments.find((a) => a.id === b.assignmentId);
        const talon = b.assignmentId ? estimateView(state, b.assignmentId).talon : undefined;
        const hard =
          talon?.complexity != null && talon.volume != null
            ? difficulty(talon.complexity, talon.volume)
            : undefined;
        return {
          id: nameOf(i),
          title: blockTitle(title(b, state.assignments)),
          course: blockCourse(work?.course ?? ""),
          start: minute(b.start),
          end: minute(b.end),
          ...(work ? { due: local(work.dueAt).slice(0, 16) } : {}),
          ...(hard === undefined
            ? {}
            : { level: hard < 4 ? "easy" : hard < 7 ? "medium" : ("hard" as const) }),
        };
      }),
      events: state.fixedEvents
        .filter(
          (e) =>
            Date.parse(e.end) > Math.max(Date.parse(opening), midnight - DAY) &&
            Date.parse(e.start) < Date.parse(draft.stopTime),
        )
        .map((e) => ({ start: Math.max(0, minute(e.start)), end: minute(e.end) }))
        .filter((e) => e.end > e.start && e.end <= 2880)
        .toSorted((a, b) => a.start - b.start)
        .slice(0, MOST_EVENTS),
      warnings: [
        ...new Set(
          burnoutRisks(draft.blocks, app.planned.assignments, app.planned.estimates, (at) =>
            Number(parts(new Date(at)).hour),
          ).map((r) => r.kind),
        ),
      ],
    };
  }
  /** Mock data has no linked accounts to keep track of, so all it asks is whether there's a model. */
  private mockAi = false;
  async lookForAi() {
    if (this.mockAi) return;
    this.mockAi = !!(await helperStatus(true))?.ai;
    this.app.requestUpdate();
  }
  /** Talon AI answers, so the button is there. */
  get offered(): boolean {
    return this.app.live ? !!this.app.helper?.ai : this.mockAi;
  }
  /** Every block has a place, so there's a whole plan to look at. */
  get ready(): boolean {
    const { draft, unplaced } = this.app;
    return !unplaced.length && draft.blocks.length > 0 && draft.blocks.length <= MOST_BLOCKS;
  }
  get busy(): boolean {
    return !!this.asking;
  }
  /** What to show for the plan as it is now. An answer about an earlier version is out of date. */
  get view(): { check: PlanCheck; titleOf: (id: string) => string } | "failed" | null {
    if (!this.answer || !this.ready) return null;
    const facts = this.facts;
    if (this.answer.plan !== JSON.stringify(facts)) return null;
    const { check } = this.answer;
    if (!check) return "failed";
    return { check, titleOf: (id) => facts.blocks.find((b) => b.id === id)!.title };
  }
  /** True when an answer for the current plan is on the page. */
  async ask(): Promise<boolean> {
    if (this.asking || !this.ready) return false;
    const facts = this.facts;
    const plan = JSON.stringify(facts);
    if (this.answer?.plan !== plan || !this.answer.check) {
      this.asking = plan;
      this.app.requestUpdate();
      const check = await httpPlanChecker(modelFetch(!this.app.live), "/plan-check")(facts);
      this.asking = "";
      this.answer = { plan, check };
      this.app.requestUpdate();
      await this.app.updateComplete;
    }
    return this.app.screen === "planning" && !this.app.panel && this.view !== null;
  }
}
