// "This was for homework": the student says what a visit was for, and Talon AI checks it against
// tonight's work. Asking never costs anything: a no leaves the visit as it was.
import type { Block } from "../core/records/index.ts";
import {
  checkWork,
  httpHomeworkChecker,
  MOST_TITLES,
  PAGE_LIMIT,
  type HomeworkAnswer,
} from "../core/homework-check/index.ts";
import { tidy } from "../core/written-report/index.ts";
import { postToExtension, type ExtensionVisit } from "./extension.ts";
import type { TalonApp } from "./main.ts";
import { iso } from "./time.ts";
import { title } from "./views/shared.ts";

/** The first answer, and one more after adding detail. */
const MOST_TRIES = 2;

interface Box {
  visitId: string;
  /** Page titles from the extension, shown before anything is sent. */
  titles: string[];
  open: boolean;
  sending: boolean;
  tries: number;
  /** Why Talon AI said no. */
  reason: string;
}

export class HomeworkVisit {
  private box?: Box;
  /** The block that ran during a visit now counted for other work. */
  private short?: { blockId: string; minutes: number; text: string };

  constructor(private app: TalonApp) {}

  private get current(): Box | undefined {
    const { box, app } = this;
    return box && box.visitId === app.extensionVisit?.id ? box : undefined;
  }
  /** Mock data has no model, and its banner stays as it is. */
  get offered(): boolean {
    return this.app.live && !this.current?.open && (this.current?.tries ?? 0) < MOST_TRIES;
  }
  get asking(): Box | undefined {
    return this.current?.open ? this.current : undefined;
  }
  /** Why it's still a break, once there are no more tries. */
  get refused(): string {
    return this.current?.reason ?? "";
  }

  open() {
    const visit = this.app.extensionVisit;
    if (!visit || !this.app.live) return;
    if (this.current) this.current.open = true;
    else {
      this.box = {
        visitId: visit.id,
        titles: [],
        open: true,
        sending: false,
        tries: 0,
        reason: "",
      };
      postToExtension({ type: "visit-titles", id: visit.id });
    }
    this.app.requestUpdate();
  }
  close() {
    if (this.box) this.box.open = false;
    this.app.requestUpdate();
  }
  received(id: string, titles: readonly string[]) {
    const box = this.current;
    // Titles can't change once they've been sent.
    if (box?.visitId !== id || box.sending || box.tries) return;
    box.titles = titles
      .map((t) => tidy(t, PAGE_LIMIT))
      .filter(Boolean)
      .slice(-MOST_TITLES);
    this.app.requestUpdate();
  }

  async send(text: string) {
    const { app } = this;
    const box = this.asking;
    const flight = app.runner?.flight;
    if (!box || box.sending || !flight || !text.trim()) return;
    box.sending = true;
    app.requestUpdate();
    const work = checkWork(
      app.state.assignments,
      flight.blocks.map((b) => b.assignmentId),
    );
    const check = httpHomeworkChecker(fetch.bind(globalThis), "/homework-check");
    // With no model, no answer or no tries left today, the student's word counts.
    const answer =
      app.helper?.ai && work.length
        ? await check({ text: text.trim(), titles: box.titles, work })
        : null;
    box.sending = false;
    box.tries++;
    // The visit may have been settled another way, or the Flight ended, while the model was thinking.
    const visit = app.extensionVisit;
    if (visit?.id === box.visitId && app.runner?.flight.roundId === flight.roundId) {
      if (answer?.answer === "no") {
        box.reason = answer.reason;
        box.open = box.tries < MOST_TRIES;
      } else this.count(visit, answer);
    }
    app.requestUpdate();
  }

  /** The minutes stay work. If they were for something else tonight, they move there. */
  private count(visit: ExtensionVisit, answer: Exclude<HomeworkAnswer, { answer: "no" }> | null) {
    const { app } = this;
    const blocks = app.runner!.flight.blocks;
    const during = blocks.find((b) => b.id === visit.blockId);
    const id = answer?.assignmentId;
    const matched =
      id === during?.assignmentId
        ? during
        : blocks.find((b) => b.assignmentId === id && b.state !== "moved");
    app.dismissExtensionVisit();
    this.short = undefined;
    const name = (b: Block) => title(b, app.state.assignments);
    const counted = id && matched ? `Counted as work on ${name(matched)}.` : "Counted as work.";
    if (id && during && matched && matched !== during) {
      app.doAction({
        type: "credit",
        from: during.id,
        to: matched.id,
        start: iso(visit.start),
        minutes: visit.minutes,
      });
      if (app.error) return;
      this.short = {
        blockId: during.id,
        minutes: visit.minutes,
        text: `${counted} ${name(during)} is ${visit.minutes} minutes short.`,
      };
      if (this.shortened) {
        app.message = "";
        return;
      }
    }
    app.flash(counted);
  }

  /** Shown while the block that lost the minutes is still running. */
  get shortened() {
    const running = this.app.runner?.flight.blocks.find((b) => b.state === "running");
    return this.short && running?.id === this.short.blockId ? this.short : undefined;
  }
  leaveShort() {
    this.short = undefined;
    this.app.requestUpdate();
  }
  readjust() {
    const { app, shortened } = this;
    if (!shortened) return;
    const { blockId, minutes } = shortened;
    if (app.readjust({ type: "more", blockId, minutes })) this.leaveShort();
  }
}
