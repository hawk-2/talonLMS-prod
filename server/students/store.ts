// Each student's test log, plan and Flock entry. Students are known only by a scrambled id.
import type { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import {
  chooseFlock,
  inCommon,
  isWorkProfile,
  workProfile,
  type Common,
  type OpenFlock,
  type WorkProfile,
} from "../../web/src/core/flock/index.ts";
import { tonightEntry, tonightFlight, type TonightEntry } from "../../web/src/ui/tonight.ts";

export interface LogRow {
  seq: number;
  at: string;
  what: string;
  work: string;
  detail: string;
}
export interface SavedPlan {
  revision: number;
  data: unknown;
}
export type FlockState = "flying" | "landed";
export interface FlockEntry {
  name: string;
  shown: boolean;
  /** Missing when tonight's Flight hasn't started. */
  state?: FlockState;
  done: number;
  planned: number;
  rating?: number;
  /** The hawk's coloring. */
  look?: string;
  /** Tonight's homework by kind and difficulty. Missing from an older Talon or without a Flight. */
  work?: WorkProfile;
}
export interface Bird {
  name: string;
  /** "ready" has Talon open tonight and no Flight yet. */
  state: FlockState | "ready";
  /** 0 to 1: finished work blocks out of planned ones. */
  height: number;
  rating?: number;
  look?: string;
  you: boolean;
}
export interface Flock {
  you: { name: string; shown: boolean; look?: string } | null;
  birds: Bird[];
  /**
   * How a student who joined came to see these birds. An older Talon ignores this and what follows.
   * In their own flock: "matched" is similar to them, "few" is everyone because few are on, "mixed"
   * isn't similar, and "small" is two birds. Seeing everyone: "alone" is first in their flock,
   * "unmatched" has a Flight with nothing to match, and "waiting" has no Flight yet.
   */
  group?: "matched" | "few" | "mixed" | "small" | "alone" | "unmatched" | "waiting";
  /** Only with "matched". Never says anything about one other student. */
  common?: Common;
  /** How many more are flying tonight, out of this student's sight. */
  others?: number;
}
/** Up to this many birds are "few". */
const FEW_BIRDS = 5;

const HOUR = 3_600_000;
/** A flying bird with no news for this long is dropped. */
const QUIET_MS = 3 * HOUR;
const MAX_LOG_ROWS = 20_000;
/** More students than Flock looks at in one go. */
const MAX_FLOWN = 1000;
const DAY = 24 * HOUR;
/** A device that hasn't opened Talon for this long links its school again. */
const DEVICE_MS = 60 * DAY;
const MAX_DEVICES = 20;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const timeZone = "America/New_York";
// Making one of these is slow, so they're made once.
const hourOf = new Intl.DateTimeFormat("en-CA", { timeZone, hour: "2-digit", hourCycle: "h23" });
const dayOf = new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" });
/** The evening a moment belongs to, as a date. It changes at 8 AM in New York. */
export function nightOf(at: number): string {
  const early = Number(hourOf.format(at)) < 8;
  return dayOf.format(early ? at - 12 * HOUR : at);
}

/** Where one browser's alerts go. */
export interface PushAddress {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export interface Alert {
  at: number;
  text: string;
}
export interface DueAlert {
  to: PushAddress;
  text: string;
}
const MAX_ALERTS = 80;
/** An alert this late says something that's no longer true. */
const LATE_MS = 5 * 60_000;

/** The alerts a saved plan asks for. Anything odd is left out. */
function alertsIn(data: unknown): Alert[] {
  const list = (data as { alerts?: unknown } | null)?.alerts;
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_ALERTS).flatMap((v: { at?: unknown; text?: unknown } | null) => {
    const at = typeof v?.at === "string" ? Date.parse(v.at) : NaN;
    return Number.isFinite(at) && typeof v?.text === "string" && v.text
      ? [{ at, text: v.text.slice(0, 300) }]
      : [];
  });
}

interface FlownPlan {
  state?: Parameters<typeof workProfile>[1] & { flights?: Parameters<typeof tonightEntry>[0] };
  runner?: { flight?: Parameters<typeof tonightEntry>[1] } | null;
}
/** Tonight's Flight in a saved plan. A plan that doesn't read right has none. */
function flownIn(data: unknown, at: number): TonightEntry {
  const plan = data as FlownPlan | null;
  try {
    return tonightEntry(plan?.state?.flights ?? [], plan?.runner?.flight, at);
  } catch {
    return { done: 0, planned: 0 };
  }
}
/** The homework in that Flight, for a student whose own Talon is too old to send it. */
function workIn(data: unknown, at: number): WorkProfile | undefined {
  const plan = data as FlownPlan | null;
  try {
    const flight = tonightFlight(plan?.state?.flights ?? [], plan?.runner?.flight, at);
    const work = flight && plan?.state && workProfile(flight, plan.state);
    return isWorkProfile(work) ? work : undefined;
  } catch {
    return undefined;
  }
}

export function createStore(db: Database, now: () => number = Date.now) {
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS log (
      student TEXT NOT NULL, device TEXT NOT NULL, seq INTEGER NOT NULL,
      at TEXT NOT NULL, what TEXT NOT NULL, work TEXT NOT NULL, detail TEXT NOT NULL,
      PRIMARY KEY (student, device, seq)
    );
    CREATE TABLE IF NOT EXISTS plan (
      student TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL, saved INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS flock (
      student TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, shown INTEGER NOT NULL,
      state TEXT, done INTEGER NOT NULL, planned INTEGER NOT NULL, rating INTEGER,
      night TEXT NOT NULL, landed INTEGER, saved INTEGER NOT NULL, look TEXT
    );
    CREATE TABLE IF NOT EXISTS device (
      hash TEXT PRIMARY KEY, student TEXT NOT NULL, used INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push (
      endpoint TEXT PRIMARY KEY, device TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS alert (
      student TEXT NOT NULL, at INTEGER NOT NULL, text TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS alert_at ON alert (at);
    -- Which flock each student is in for one night. Apart from "flock", so older rows need no change.
    CREATE TABLE IF NOT EXISTS placement (
      student TEXT PRIMARY KEY, night TEXT NOT NULL, flock INTEGER NOT NULL, work TEXT NOT NULL
    );
    -- School accounts that share another account's plan. An account that isn't here has its own.
    CREATE TABLE IF NOT EXISTS joined (
      account TEXT PRIMARY KEY, student TEXT NOT NULL
    );
  `);
  /** 0 when nothing is saved. */
  const planRevision = (student: string): number =>
    db
      .query<{ revision: number }, [string]>("SELECT revision FROM plan WHERE student = ?")
      .get(student)?.revision ?? 0;
  const readPlan = (student: string): SavedPlan | null => {
    const row = db
      .query<{ revision: number; data: string }, [string]>(
        "SELECT revision, data FROM plan WHERE student = ?",
      )
      .get(student);
    return row && { revision: row.revision, data: JSON.parse(row.data) as unknown };
  };

  // Reading a whole plan is slow and Flock asks about everyone's, so each answer is kept until the
  // student saves again or the night changes.
  const flownPlans = new Map<string, { of: string; saved: number; entry: TonightEntry }>();
  const flownTonight = (student: string, night: string) => {
    const plan = db
      .query<{ revision: number; saved: number }, [string]>(
        "SELECT revision, saved FROM plan WHERE student = ?",
      )
      .get(student);
    if (!plan) return undefined;
    const of = `${night} ${plan.revision} ${plan.saved}`;
    const kept = flownPlans.get(student);
    if (kept?.of === of) return kept;
    const found = { of, saved: plan.saved, entry: flownIn(readPlan(student)?.data, now()) };
    if (flownPlans.size >= MAX_FLOWN) flownPlans.clear();
    flownPlans.set(student, found);
    return found;
  };

  /** Everyone others can see tonight: flying, then landed, then getting ready. */
  const tonightBirds = () => {
    const night = nightOf(now());
    return db
      .query<
        {
          student: string;
          name: string;
          state: FlockState | null;
          done: number;
          planned: number;
          rating: number | null;
          look: string | null;
          night: string;
          landed: number | null;
          saved: number;
        },
        []
      >(
        `SELECT student, name, state, done, planned, rating, look, night, landed, saved
         FROM flock WHERE shown = 1 ORDER BY saved DESC LIMIT 200`,
      )
      .all()
      .flatMap((r) => {
        const today = r.night === night;
        if (today && r.state) return [r];
        // Its device sent no Flight for tonight, but the saved plan may have one. An older Talon
        // forgets a finished Flight, and one that's closed can't send it.
        const plan = flownTonight(r.student, night);
        const own = plan?.entry;
        if (plan && own?.state)
          return [
            {
              ...r,
              ...own,
              rating: own.rating ?? null,
              landed: own.state === "landed" ? plan.saved : null,
              saved: plan.saved,
            },
          ];
        return today ? [{ ...r, landed: null }] : [];
      })
      .filter((r) => r.state === "landed" || r.saved > now() - QUIET_MS)
      .sort(
        (a, b) =>
          Number(!a.state) - Number(!b.state) ||
          (a.landed ?? 0) - (b.landed ?? 0) ||
          a.name.localeCompare(b.name),
      );
  };
  /** The flocks students were put in tonight. */
  const placements = () =>
    new Map(
      db
        .query<{ student: string; flock: number; work: string }, [string]>(
          "SELECT student, flock, work FROM placement WHERE night = ?",
        )
        .all(nightOf(now()))
        .map((p) => [p.student, { flock: p.flock, work: JSON.parse(p.work) as WorkProfile }]),
    );
  /**
   * Puts a student in a flock the first time tonight's homework is known, and leaves them there
   * until the next night. Only runs inside an immediate transaction, so two students arriving at
   * once are placed one after the other and each counts the other.
   */
  const place = (student: string, sent?: WorkProfile) => {
    const shown = db.query("SELECT 1 FROM flock WHERE student = ? AND shown = 1").get(student);
    if (!shown) return;
    const placed = placements();
    const mine = placed.get(student);
    if (mine && !sent) return;
    let work = sent;
    if (!work) {
      const plan = readPlan(student);
      work = plan ? workIn(plan.data, now()) : undefined;
    }
    if (!work) return;
    let flock = mine?.flock;
    if (flock === undefined) {
      const flocks = new Map<
        number,
        OpenFlock & { birds: { work: WorkProfile; flying: boolean }[] }
      >();
      for (const bird of tonightBirds()) {
        const p = placed.get(bird.student);
        if (!p || !bird.state) continue;
        const into = flocks.get(p.flock) ?? { id: p.flock, birds: [] };
        into.birds.push({ work: p.work, flying: bird.state === "flying" });
        flocks.set(p.flock, into);
      }
      flock =
        chooseFlock(work, [...flocks.values()]) ??
        Math.max(0, ...[...placed.values()].map((p) => p.flock)) + 1;
    }
    const night = nightOf(now());
    db.query("DELETE FROM placement WHERE night <> ?").run(night);
    db.query("INSERT OR REPLACE INTO placement VALUES (?, ?, ?, ?)").run(
      student,
      night,
      flock,
      JSON.stringify(work),
    );
  };

  const savePlan = db.transaction(
    (
      student: string,
      base: number,
      data: unknown,
    ): { saved: true; revision: number } | { saved: false; plan: SavedPlan } => {
      const kept = planRevision(student);
      if (kept && kept !== base) return { saved: false, plan: readPlan(student)! };
      const revision = kept + 1;
      db.query("INSERT OR REPLACE INTO plan VALUES (?, ?, ?, ?)").run(
        student,
        revision,
        JSON.stringify(data),
        now(),
      );
      // Ones already due are about to be sent, so only later ones are replaced.
      db.query("DELETE FROM alert WHERE student = ? AND at > ?").run(student, now());
      for (const { at, text } of alertsIn(data))
        if (at > now()) db.query("INSERT INTO alert VALUES (?, ?, ?)").run(student, at, text);
      // An older Talon only sends its Flight here.
      if (!placements().has(student)) place(student);
      return { saved: true, revision };
    },
  );
  const setFlock = db.transaction((student: string, e: FlockEntry) => {
    const taken = db
      .query("SELECT 1 FROM flock WHERE name = ? AND student <> ?")
      .get(e.name, student);
    if (taken) return false;
    const night = nightOf(now());
    const old = db
      .query<
        {
          landed: number | null;
          night: string;
          state: FlockState | null;
          done: number;
          planned: number;
          rating: number | null;
          saved: number;
        },
        [string]
      >("SELECT landed, night, state, done, planned, rating, saved FROM flock WHERE student = ?")
      .get(student);
    const tonight = old?.night === night ? old : undefined;
    // A device with no Flight of its own can't take back the one this student flew tonight.
    const flown = !e.state && tonight?.state ? tonight : undefined;
    const state = flown?.state ?? e.state ?? null;
    const landed =
      state === "landed" ? (tonight?.state === "landed" && tonight.landed) || now() : null;
    // A device that hasn't made the report can't take back the rating of the same Flight.
    const same =
      state === "landed" &&
      tonight?.state === "landed" &&
      tonight.done === e.done &&
      tonight.planned === e.planned;
    const rating = flown ? flown.rating : (e.rating ?? (same ? tonight.rating : null));
    db.query("INSERT OR REPLACE INTO flock VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
      student,
      e.name,
      e.shown ? 1 : 0,
      state,
      flown?.done ?? e.done,
      flown?.planned ?? e.planned,
      rating ?? null,
      night,
      landed,
      flown?.saved ?? now(),
      e.look ?? null,
    );
    if (e.shown) place(student, e.state && e.work);
    return true;
  });

  /** Whose plan a school account opens. */
  const studentOf = (account: string): string =>
    db
      .query<{ student: string }, [string]>("SELECT student FROM joined WHERE account = ?")
      .get(account)?.student ?? account;
  /** Only a hash of each device's login is kept, so this table can't sign anyone in. */
  const addDevice = (student: string, token: string) => {
    db.query("DELETE FROM device WHERE used < ?").run(now() - DEVICE_MS);
    db.query("INSERT INTO device VALUES (?, ?, ?)").run(hash(token), student, now());
    db.query(
      `DELETE FROM device WHERE student = ?1 AND hash NOT IN
       (SELECT hash FROM device WHERE student = ?1 ORDER BY used DESC, rowid DESC LIMIT ?2)`,
    ).run(student, MAX_DEVICES);
  };
  const deviceStudent = (token: string): string | null => {
    const key = hash(token);
    const row = db
      .query<{ student: string; used: number }, [string]>(
        "SELECT student, used FROM device WHERE hash = ?",
      )
      .get(key);
    if (!row || row.used < now() - DEVICE_MS) return null;
    if (row.used < now() - DAY)
      db.query("UPDATE device SET used = ? WHERE hash = ?").run(now(), key);
    return row.student;
  };
  const removeDevice = (token: string) => {
    db.query("DELETE FROM device WHERE hash = ?").run(hash(token));
    db.query("DELETE FROM push WHERE device = ?").run(hash(token));
  };
  /**
   * Makes two students one. A plan `from` saved stays in its row, which nothing reads any more, so
   * joining never destroys one.
   */
  const join = (from: string, into: string) => {
    db.query("UPDATE joined SET student = ? WHERE student = ?").run(into, from);
    db.query("INSERT OR REPLACE INTO joined VALUES (?, ?)").run(from, into);
    db.query("UPDATE device SET student = ? WHERE student = ?").run(into, from);
    for (const table of ["log", "flock", "placement"]) {
      db.query(`UPDATE OR IGNORE ${table} SET student = ? WHERE student = ?`).run(into, from);
      db.query(`DELETE FROM ${table} WHERE student = ?`).run(from);
    }
    db.query("DELETE FROM alert WHERE student = ?").run(from);
  };
  /**
   * Gives a device its login once a school account has vouched for it. `before` is the login the
   * device had until this account was linked. "same": it already opens this student's plan, so it
   * stays. "ask": it opens another student's, and only the person there knows if both are theirs.
   */
  const linkDevice = db.transaction(
    (
      account: string,
      token: string,
      before: string | undefined,
      may: { join: boolean; ask: boolean },
    ): "new" | "same" | "joined" | "ask" => {
      const student = studentOf(account);
      const last = before ? deviceStudent(before) : null;
      if (last === student) return "same";
      if (last && may.ask) return "ask";
      if (before) removeDevice(before);
      const both = !!last && may.join;
      // A plan stays where it is. When both have one, the device's own copy is compared with it.
      const kept = both && !planRevision(student) ? last : student;
      if (both) join(kept === last ? student : last, kept);
      addDevice(kept, token);
      return both ? "joined" : "new";
    },
  );

  return {
    studentOf,
    deviceStudent,
    removeDevice,
    linkDevice: (...asked: Parameters<typeof linkDevice>) => linkDevice.immediate(...asked),
    /** Alerts belong to a device's login, so they stop when it signs out or someone else signs in. */
    setPush: db.transaction((token: string, a: PushAddress) => {
      db.query("DELETE FROM push WHERE device = ?").run(hash(token));
      db.query("INSERT OR REPLACE INTO push VALUES (?, ?, ?, ?)").run(
        a.endpoint,
        hash(token),
        a.p256dh,
        a.auth,
      );
    }),
    removePush(endpoint: string) {
      db.query("DELETE FROM push WHERE endpoint = ?").run(endpoint);
    },
    /** Removes the alerts due by now and returns the ones still worth sending. */
    takeDueAlerts: db.transaction((): DueAlert[] => {
      const due = db
        .query<DueAlert["to"] & { text: string }, [number, number]>(
          `SELECT push.endpoint, push.p256dh, push.auth, alert.text FROM alert
           JOIN device ON device.student = alert.student
           JOIN push ON push.device = device.hash
           WHERE alert.at <= ? AND alert.at > ? ORDER BY alert.at`,
        )
        .all(now(), now() - LATE_MS);
      db.query("DELETE FROM alert WHERE at <= ?").run(now());
      return due.map(({ text, ...to }) => ({ to, text }));
    }),
    /** Whether a device is still owed an alert, so the service has to be up to send it. */
    alertWaiting: (): boolean =>
      !!db
        .query(
          `SELECT 1 FROM alert JOIN device ON device.student = alert.student
           JOIN push ON push.device = device.hash LIMIT 1`,
        )
        .get(),
    addLog: db.transaction((student: string, device: string, rows: LogRow[]) => {
      const kept = db
        .query<{ n: number }, [string]>("SELECT count(*) AS n FROM log WHERE student = ?")
        .get(student)!.n;
      if (kept + rows.length > MAX_LOG_ROWS) return false;
      const insert = db.query("INSERT OR IGNORE INTO log VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const r of rows) insert.run(student, device, r.seq, r.at, r.what, r.work, r.detail);
      return true;
    }),
    deleteLog(student: string) {
      db.query("DELETE FROM log WHERE student = ?").run(student);
    },
    readPlan,
    planRevision,
    /** Saves over revision `base`. Returns the saved copy instead when another device got there first. */
    savePlan: (student: string, base: number, data: unknown) =>
      savePlan.immediate(student, base, data),
    /** False when another student already has the name. */
    setFlock: (student: string, entry: FlockEntry) => setFlock.immediate(student, entry),
    readFlock(student?: string): Flock {
      const you = student
        ? db
            .query<{ name: string; shown: number; look: string | null }, [string]>(
              "SELECT name, shown, look FROM flock WHERE student = ?",
            )
            .get(student)
        : null;
      const everyone = tonightBirds();
      const placed = placements();
      const own = student && you?.shown ? placed.get(student) : undefined;
      const flock = own
        ? everyone.filter((r) => r.state && placed.get(r.student)?.flock === own.flock)
        : [];
      const mates = flock.filter((r) => r.student !== student);
      // Someone who has company sees their own flock, and who's getting ready and could still join
      // one. Everyone else sees everyone: before a Flight, with a Talon too old to be matched, first
      // in a new flock, hidden, or only looking.
      const seen = mates.length ? everyone.filter((r) => !r.state || flock.includes(r)) : everyone;
      const rows = seen.slice(0, 60);
      const others = everyone.filter((r) => r.state === "flying" && !rows.includes(r)).length;
      const common =
        own &&
        inCommon(
          own.work,
          mates.map((r) => placed.get(r.student)!.work),
        );
      const elsewhere = everyone.some((r) => r.state && !flock.includes(r));
      const flown = everyone.some((r) => r.student === student && r.state);
      const group: Flock["group"] = !you?.shown
        ? undefined
        : !own
          ? flown
            ? "unmatched"
            : "waiting"
          : !mates.length
            ? "alone"
            : common
              ? "matched"
              : !elsewhere && flock.length <= FEW_BIRDS
                ? "few"
                : mates.length === 1
                  ? "small"
                  : "mixed";
      return {
        you: you
          ? { name: you.name, shown: you.shown === 1, ...(you.look ? { look: you.look } : {}) }
          : null,
        birds: rows.map((r) => ({
          name: r.name,
          state: r.state ?? "ready",
          height: r.planned ? Math.min(1, r.done / r.planned) : 0,
          ...(r.state === "landed" && r.rating !== null ? { rating: r.rating } : {}),
          ...(r.look ? { look: r.look } : {}),
          you: r.student === student,
        })),
        ...(group ? { group } : {}),
        ...(common ? { common } : {}),
        ...(others ? { others } : {}),
      };
    },
  };
}
export type Store = ReturnType<typeof createStore>;
