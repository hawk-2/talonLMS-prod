// What follows a student between devices: the plan, the test log and their bird in Flock.
// Everything here can fail without getting in the way. The browser's own copy is always complete.
import type { TalonApp } from "./main.ts";
import { deleteChoices, forgetChoices, uploadChoices } from "./choices.ts";
import { deviceLogin, vouchedBy, type Claim } from "./device.ts";
import { connectAlerts, disconnectAlerts } from "./notifications.ts";
import { keepSignedIn } from "./live.ts";
import { newDevice, students, WhoseError } from "./students.ts";
import { tonightEntry, tonightFlight } from "./tonight.ts";
import { workProfile, type Common } from "../core/flock/index.ts";
import { isLook, saveLook } from "./hawk/looks.ts";

const META = "talon-plan-sync";
const SAVE_AFTER = 2000;
const CHECK_EVERY = 30_000;
/** While a Flight is on, another device may finish a block at any moment. */
const FLIGHT_CHECK_EVERY = 5000;
const NEWS_EVERY = 20 * 60_000;
/** A change this soon after a tap or key was the student's. Later ones are Talon's own. */
const TOUCH_MS = 2000;

interface Meta {
  owner: string;
  revision: number;
  /** The student changed something the server doesn't have. */
  dirty: boolean;
  /** Two accounts were just made one, so a different owner is the same student. */
  joined?: boolean;
}
export interface OtherPlan {
  owner: string;
  revision: number;
  data: unknown;
}
export interface Bird {
  name: string;
  /** "ready" has Talon open tonight and no Flight yet. */
  state: "flying" | "landed" | "ready";
  height: number;
  rating?: number;
  /** Missing for a student whose copy of Talon had no colors yet. */
  look?: string;
  you: boolean;
}
export interface Flock {
  you: { name: string; shown: boolean; look?: string } | null;
  birds: Bird[];
  /** How the student came to see these birds. Missing until they join, or from an older service. */
  group?: "matched" | "few" | "mixed" | "small" | "alone" | "unmatched" | "waiting";
  /** Only with "matched". */
  common?: Common;
  /** How many more are flying tonight, out of this student's sight. */
  others?: number;
}

const readMeta = (): Meta | null => {
  try {
    const m = JSON.parse(localStorage.getItem(META) ?? "null") as Meta | null;
    return m && typeof m.owner === "string" && Number.isInteger(m.revision) ? m : null;
  } catch {
    return null;
  }
};
const writeMeta = (m: Meta) => {
  try {
    localStorage.setItem(META, JSON.stringify(m));
  } catch {
    /* The next start asks the server again. */
  }
};

export class StudentAccount {
  /** The server knows this student and the plan on this device is theirs. */
  private ready = false;
  private starting?: Promise<void>;
  private touched = 0;
  private print = "";
  /** The homework list as the server last had it. */
  private work = "";
  private saving?: ReturnType<typeof setTimeout>;
  private pushing = false;
  private news = "";
  private newsAt = 0;
  private timers: ReturnType<typeof setInterval>[] = [];

  constructor(private app: TalonApp) {}

  /** Whether this copy of Talon can keep anything on the server. */
  get usable() {
    const { app } = this;
    const known = app.linkedAccounts.some((account) => account.vouches) || !!deviceLogin();
    return app.live && !!app.helper?.hosted && known;
  }
  private get linked() {
    return this.app.linkedAccounts.some((account) => account.id === "blackbaud");
  }
  /** Blackbaud ended its login. Everything but reading new homework still works. */
  get lapsed() {
    return this.usable && !this.linked && !!deviceLogin() && vouchedBy().includes("blackbaud");
  }

  listen() {
    // Only a difference from the plan as it opened is a change.
    this.print = this.app.planPrint;
    addEventListener("pointerdown", this.touch, true);
    addEventListener("pointerup", this.touch, true);
    addEventListener("keydown", this.touch, true);
    document.addEventListener("visibilitychange", this.onVisible);
    this.timers = [
      setInterval(() => this.check(), CHECK_EVERY),
      setInterval(() => void this.checkFlight(), FLIGHT_CHECK_EVERY),
      setInterval(() => this.ready && void uploadChoices(), 60_000),
    ];
  }
  unlisten() {
    removeEventListener("pointerdown", this.touch, true);
    removeEventListener("pointerup", this.touch, true);
    removeEventListener("keydown", this.touch, true);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.timers.forEach(clearInterval);
    clearTimeout(this.saving);
  }
  private touch = () => (this.touched = Date.now());
  /** The student changed the Flight. A held button finishes before the finger lifts. */
  acted() {
    this.touch();
  }
  private onVisible = () => {
    if (document.visibilityState === "visible") {
      this.app.refreshIfOld();
      return this.check();
    }
    if (!this.ready) return;
    void uploadChoices(true);
    void this.push(true);
  };
  private check() {
    if (document.visibilityState !== "visible") return;
    if (this.app.panel === "flock") void this.loadFlock();
    if (!this.usable) return;
    if (this.linked) void keepSignedIn();
    void this.start();
  }

  /** Asks only whether another device saved something, so it can ask often. */
  private async checkFlight() {
    const mine = readMeta();
    if (!this.app.runner || !this.ready || !mine || mine.dirty || this.pushing) return;
    if (document.visibilityState !== "visible" || this.app.otherPlan || !this.usable) return;
    try {
      const { status, body } = await students("GET", `plan?have=${mine.revision}`);
      if (status === 200 && body.revision !== readMeta()?.revision) await this.start();
    } catch {
      /* The next check asks again. */
    }
  }

  /** Finds out whose plan is on the server and settles it with this device's. Never throws. */
  start(): Promise<void> {
    if (!this.usable || this.app.whose) return Promise.resolve();
    return (this.starting ??= this.pull()
      .catch((error: unknown) => {
        if (error instanceof WhoseError) this.app.whose = error.claim;
      })
      .finally(() => (this.starting = undefined)));
  }
  stop() {
    this.ready = false;
    disconnectAlerts();
    this.news = "";
    this.app.otherPlan = null;
    this.app.whose = null;
    this.app.flock = null;
  }
  /** Whether the account just linked and the ones already here belong to one student. */
  async answerWhose(claim: Claim, same: boolean) {
    this.ready = false;
    if (!same) {
      for (const id of claim.others) await this.app.unlink(id);
      this.app.whose = null;
      return this.app.sync();
    }
    try {
      if (!(await newDevice(true))) throw new Error();
    } catch {
      this.app.error = "Talon couldn't save that. Try again.";
      return;
    }
    const mine = readMeta();
    if (mine) writeMeta({ ...mine, joined: true });
    this.app.error = "";
    this.app.whose = null;
    await this.start();
  }

  private async pull() {
    const { app } = this;
    if (this.pushing || app.otherPlan) return;
    const last = readMeta();
    // The plan itself is only worth sending again when it changed.
    const have = this.ready && last && !last.joined && last.revision ? last.revision : 0;
    let reply = await students("GET", have ? `plan?have=${have}` : "plan");
    if (have && reply.status === 200 && !("data" in reply.body)) {
      if (this.ready && reply.body.owner === last?.owner) return this.settled();
      // The same number, but the student signed out meanwhile or it's someone else's plan.
      reply = await students("GET", "plan");
    }
    if (reply.status !== 200 || !this.usable) return;
    const theirs = reply.body as unknown as OtherPlan;
    if (typeof theirs.owner !== "string") return;
    this.work = JSON.stringify(
      (theirs.data as { state?: { assignments?: unknown } } | null)?.state?.assignments ?? null,
    );
    let mine = readMeta();
    const first = !this.ready;
    if (mine?.joined) {
      const same = mine.owner === theirs.owner;
      const dirty = mine.dirty || (!same && (app.hasWork || app.hasSettings));
      writeMeta({ owner: theirs.owner, revision: same ? mine.revision : 0, dirty });
      mine = readMeta();
    }
    if (mine && mine.owner !== theirs.owner) {
      // A shared computer. The last student's plans are put aside, never sent.
      app.setPlanAside(mine.owner, theirs.owner);
      forgetChoices();
      app.recording = "";
      writeMeta({ owner: theirs.owner, revision: 0, dirty: false });
      if (theirs.data) this.take(theirs);
    } else if (!mine) {
      if (!theirs.data)
        writeMeta({ owner: theirs.owner, revision: 0, dirty: app.hasWork || app.hasSettings });
      else if (app.hasWork) app.otherPlan = theirs;
      else this.take(theirs);
    } else if (theirs.data && theirs.revision !== mine.revision) {
      if (mine.dirty) app.otherPlan = theirs;
      else if (!app.midEdit) this.take(theirs);
    }
    this.ready = true;
    this.settled();
    if (first) {
      void uploadChoices();
      void this.loadFlock();
    }
  }
  /** This device and the server agree, or the student is being asked. */
  private settled() {
    this.print = this.app.planPrint;
    if (readMeta()?.dirty) this.later();
    void this.connectAlerts();
    void this.tellFlock();
  }
  async connectAlerts() {
    if (this.ready) await connectAlerts();
  }
  private take(theirs: OtherPlan) {
    if (!this.app.takePlan(theirs.data)) return;
    writeMeta({ owner: theirs.owner, revision: theirs.revision, dirty: false });
    this.print = this.app.planPrint;
    this.work = this.app.workPrint;
  }
  /** Shares newly read homework, so a device Blackbaud signed out of still gets it. */
  homeworkRead() {
    // Until something is planned, each device's own reading is enough.
    if (this.ready && readMeta()?.revision && this.app.workPrint !== this.work)
      void this.push(false, true);
  }

  /** Shares what Talon AI wrote, so another device doesn't ask for it again. */
  reportWritten() {
    if (this.ready && readMeta()?.revision) void this.push(false, true);
  }

  /** The app saved its plan in this browser. */
  saved() {
    if (!this.app.live) return;
    const print = this.app.planPrint;
    if (print === this.print) return;
    this.print = print;
    const mine = readMeta();
    if (mine && Date.now() - this.touched < TOUCH_MS) {
      writeMeta({ ...mine, dirty: true });
      if (this.ready) this.later();
    }
    if (this.ready) void this.tellFlock();
  }
  private later() {
    clearTimeout(this.saving);
    this.saving = setTimeout(() => void this.push(), SAVE_AFTER);
  }
  private async push(closing = false, homework = false) {
    const mine = readMeta();
    if (!this.ready || this.pushing || !mine || this.app.otherPlan) return;
    if (!mine.dirty && !homework) return;
    this.pushing = true;
    const print = this.app.planPrint;
    const work = this.app.workPrint;
    try {
      const data = this.app.planData();
      // Browsers cap what a closing page may send. A bigger plan goes up next time.
      if (closing && JSON.stringify(data).length > 55_000) return;
      const reply = await students(
        "PUT",
        "plan",
        { owner: mine.owner, base: mine.revision, data },
        closing,
      );
      if (reply.status === 200) {
        const changed = this.app.planPrint !== print;
        this.work = work;
        writeMeta({ ...mine, revision: reply.body.revision as number, dirty: changed });
        if (changed) this.later();
      } else if (reply.status === 409) {
        const theirs = reply.body as unknown as OtherPlan;
        // Nothing of the student's is at stake when only the homework list was new here.
        if (readMeta()?.dirty) this.app.otherPlan = theirs;
        else if (!this.app.midEdit) this.take(theirs);
      } else if (reply.status === 403) this.ready = false;
    } catch {
      /* Still marked as changed, so the next check sends it. */
    } finally {
      this.pushing = false;
    }
  }
  /** The student's answer when two devices disagree. */
  settle(keep: "this" | "other") {
    const theirs = this.app.otherPlan;
    if (!theirs) return;
    this.app.otherPlan = null;
    if (keep === "other") return this.take(theirs);
    writeMeta({ owner: theirs.owner, revision: theirs.revision, dirty: true });
    void this.push();
  }

  async deleteLog() {
    try {
      if (this.usable && (await students("DELETE", "log")).status !== 200) throw new Error();
      deleteChoices();
      this.app.requestUpdate();
    } catch {
      this.app.error = "Talon couldn't delete the server's copy. Try again.";
    }
  }

  /** Tonight's Flight as others would see it. */
  private get tonight() {
    const { app } = this;
    const { flights } = app.state;
    const now = app.clock.now().getTime();
    const flight = tonightFlight(flights, app.runner?.flight, now);
    return {
      ...tonightEntry(flights, app.runner?.flight, now),
      // Only the kinds of work and how hard they are, to pick tonight's flock.
      work: flight && workProfile(flight, app.state),
    };
  }
  async loadFlock() {
    const { app } = this;
    if (!app.live) return;
    try {
      let flock: Flock;
      if (this.usable) flock = (await students("GET", "flock")).body as unknown as Flock;
      else {
        const reply = await fetch("/students/flock", { signal: AbortSignal.timeout(15_000) });
        if (!reply.ok) throw new Error();
        flock = (await reply.json()) as Flock;
      }
      if (!Array.isArray(flock.birds)) throw new Error();
      app.flock = flock;
      const look = flock.you?.look;
      if (isLook(look) && look !== app.look) {
        app.look = look;
        saveLook(look);
      }
      app.flockError = "";
      if (this.ready) void this.tellFlock();
    } catch {
      app.flockError = "Flock couldn't load. Your plan isn't affected.";
    }
  }
  /** Sends the student's own bird when it moved, or to say they're still up. */
  private async tellFlock() {
    const you = this.app.flock?.you;
    if (!you?.shown) return;
    const now = this.tonight;
    const news = JSON.stringify([you.name, this.app.look, now]);
    if (news === this.news && Date.now() - this.newsAt < NEWS_EVERY) return;
    this.news = news;
    this.newsAt = Date.now();
    try {
      const reply = await students("PUT", "flock", { ...you, look: this.app.look, ...now });
      if (reply.status === 200) this.app.flock = reply.body as unknown as Flock;
    } catch {
      this.news = "";
    }
  }
  /** Joins, renames or hides. Returns what went wrong, if anything. */
  async setFlock(name: string, shown: boolean): Promise<string> {
    try {
      const reply = await students("PUT", "flock", {
        name,
        shown,
        look: this.app.look,
        ...this.tonight,
      });
      if (reply.status !== 200) return String(reply.body.error ?? "Try again.");
      this.app.flock = reply.body as unknown as Flock;
      this.news = "";
      return "";
    } catch {
      return "Talon couldn't reach Flock. Try again.";
    }
  }
}
