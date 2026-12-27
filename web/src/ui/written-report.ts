// The part of the report Talon AI writes: when to ask for it, and which Flight it belongs to.
import type { FlightState } from "../core/flight/index.ts";
import type { Flight, State } from "../core/records/index.ts";
import type { Report } from "../core/report/index.ts";
import { httpReportAsker, type Written } from "../core/written-report/index.ts";
import { factsKey, reportFacts } from "../core/written-report/facts.ts";
import { SAMPLE_REPORT } from "../sample/written.ts";
import { modelFetch } from "./live.ts";
import type { TalonApp } from "./main.ts";
import { zone } from "./time.ts";

/** Enough for a first report, a quiz and one more change. */
const MOST_TIMES = 3;
/** A failed try waits this long, unless Talon is opened again. */
const RETRY_AFTER = 5 * 60_000;
/** Another device may already have the text, so its copy of the plan gets this long to arrive. */
const PLAN_WAIT = 5000;

type Open = { report: Report; flight: FlightState; breakAssignments: Record<string, string> };

export class WrittenReports {
  /** Something was written on this visit, so the page keeps the space it held for it. */
  held = false;
  private open?: Open;
  /** The student's plan from other devices has been read, or can't be. */
  private settled = false;
  private asking = new Set<string>();
  private failed = new Map<string, number>();
  private asked = new Map<string, number>();
  /** Kept in case another device's plan replaces the one a text was saved in. */
  private answers = new Map<string, Written>();

  constructor(private app: TalonApp) {}

  /**
   * The report on the page changed. `ask` is true when the student opened it here. A plan that came
   * from another device brings its text along, and asking twice would leave the two to disagree.
   */
  show(open: Open, ask: boolean) {
    this.open = open;
    void this.write(ask);
  }
  /** Talon opened, and knows whether it has a model. */
  async start() {
    await Promise.race([
      this.app.account.start(),
      new Promise((done) => setTimeout(done, PLAN_WAIT)),
    ]);
    this.settled = true;
    this.app.requestUpdate();
    void this.write(true);
  }

  private facts({ report, flight, breakAssignments }: Open) {
    const { state, clock } = this.app;
    return reportFacts({ state, report, flight, breakAssignments, now: clock.now(), zone });
  }
  /** The page draws every second, so the key is worked out again only for a new state or report. */
  private lastKey?: { state: State; open: Open; key: string };
  private key(open: Open): string {
    const { state } = this.app;
    if (this.lastKey?.state !== state || this.lastKey.open !== open)
      this.lastKey = { state, open, key: factsKey(this.facts(open)) };
    return this.lastKey.key;
  }
  /** The open report's place in the student's plan. Round names repeat, but not confirmation times. */
  private get current() {
    const { app, open } = this;
    if (!open || app.report !== open.report || !open.report.assignments.length) return;
    const { roundId, confirmedAt } = open.flight.flight;
    if (app.completedRunner?.flight.confirmedAt !== confirmedAt) return;
    const flight = this.find(roundId, confirmedAt);
    if (!flight) return;
    const key = this.key(open);
    const id = `${roundId} ${confirmedAt}`;
    return { open, flight, key, id, ask: `${id} ${key}` };
  }
  /** Mock data's saved report gives way to a live one, and stays if the model doesn't answer. */
  private standIn = (flight: Flight) =>
    this.app.liveAi && flight.written?.summary === SAMPLE_REPORT.summary;
  private find = (roundId: string, confirmedAt?: string): Flight | undefined =>
    this.app.state.flights.find((f) => f.roundId === roundId && f.confirmedAt === confirmedAt);
  private times = (flight: Flight, id: string) =>
    Math.max(flight.written?.times ?? 0, this.asked.get(id) ?? 0);

  /** What the page shows: the text, that it's on its way, that it failed, or nothing. */
  get view(): Written | "writing" | "failed" | null {
    const now = this.current;
    if (!now) return null;
    const { written } = now.flight;
    if (written?.facts === now.key && !(this.standIn(now.flight) && this.asking.has(now.ask)))
      return written;
    // Mock data only has the report that came with it, unless Talon AI was turned on.
    if (!this.app.asksAi) return null;
    if (this.asking.has(now.ask)) return "writing";
    if (this.failed.has(now.ask)) return "failed";
    return this.app.live && !this.settled && this.times(now.flight, now.id) < MOST_TIMES
      ? "writing"
      : null;
  }

  private async write(allowed: boolean) {
    const now = this.current;
    if (!now || !this.app.asksAi || (this.app.live && !this.settled)) return;
    const { open, flight, key, id, ask } = now;
    if ((flight.written?.facts === key && !this.standIn(flight)) || this.asking.has(ask)) return;
    const known = this.answers.get(ask);
    if (known) return this.keep(flight, id, key, known);
    if (!allowed || this.times(flight, id) >= MOST_TIMES) return;
    if (Date.now() - (this.failed.get(ask) ?? -Infinity) < RETRY_AFTER) return;
    this.failed.delete(ask);
    this.asked.set(id, this.times(flight, id) + 1);
    this.asking.add(ask);
    this.held = true;
    this.app.requestUpdate();
    const text = await httpReportAsker(modelFetch(!this.app.live), "/report")(this.facts(open));
    this.asking.delete(ask);
    if (text) {
      this.answers.set(ask, text);
      // The Flight may be gone, changed or already written up by another device.
      const kept = this.find(flight.roundId, flight.confirmedAt);
      const shown = this.current;
      const wanted = kept && (kept.written?.facts !== key || this.standIn(kept));
      if (wanted && (shown?.id !== id || shown.key === key)) this.keep(kept, id, key, text);
    } else {
      this.failed.set(ask, Date.now());
      if (this.standIn(flight)) this.app.flash("Talon AI didn't answer. This is a saved report.");
    }
    this.app.requestUpdate();
  }
  private keep(flight: Flight, id: string, key: string, text: Written) {
    const written = { facts: key, times: Math.max(1, this.times(flight, id)), ...text };
    const { app } = this;
    app.state = {
      ...app.state,
      flights: app.state.flights.map((f) => (f === flight ? { ...f, written } : f)),
    };
    app.save();
    app.account.reportWritten();
  }
}
