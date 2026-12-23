// Each student's test log, plan and Flock entry. Students are known only by a scrambled id.
import type { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { tonightEntry, type TonightEntry } from "../../web/src/ui/tonight.ts";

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
}

const HOUR = 3_600_000;
/** A flying bird with no news for this long is dropped. */
const QUIET_MS = 3 * HOUR;
const MAX_LOG_ROWS = 20_000;
const DAY = 24 * HOUR;
/** A device that hasn't opened Talon for this long links its school again. */
const DEVICE_MS = 60 * DAY;
const MAX_DEVICES = 20;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** The evening a moment belongs to, as a date. It changes at 8 AM. */
export function nightOf(at: number, timeZone = "America/New_York"): string {
  const part = (options: Intl.DateTimeFormatOptions, when = at) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, ...options }).format(when);
  const early = Number(part({ hour: "2-digit", hourCycle: "h23" })) < 8;
  return part({ dateStyle: "short" }, early ? at - 12 * HOUR : at);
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

/** Tonight's Flight in a saved plan. A plan that doesn't read right has none. */
function flownIn(data: unknown, at: number): TonightEntry {
  const plan = data as {
    state?: { flights?: Parameters<typeof tonightEntry>[0] };
    runner?: { flight?: Parameters<typeof tonightEntry>[1] } | null;
  } | null;
  try {
    return tonightEntry(plan?.state?.flights ?? [], plan?.runner?.flight, at);
  } catch {
    return { done: 0, planned: 0 };
  }
}

export function createStore(db: Database, now: () => number = Date.now) {
  db.exec(`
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
  `);
  const readPlan = (student: string): SavedPlan | null => {
    const row = db
      .query<{ revision: number; data: string }, [string]>(
        "SELECT revision, data FROM plan WHERE student = ?",
      )
      .get(student);
    return row && { revision: row.revision, data: JSON.parse(row.data) as unknown };
  };

  return {
    /** Only a hash of each device's login is kept, so this table can't sign anyone in. */
    addDevice: db.transaction((student: string, token: string) => {
      db.query("DELETE FROM device WHERE used < ?").run(now() - DEVICE_MS);
      db.query("INSERT INTO device VALUES (?, ?, ?)").run(hash(token), student, now());
      db.query(
        `DELETE FROM device WHERE student = ?1 AND hash NOT IN
         (SELECT hash FROM device WHERE student = ?1 ORDER BY used DESC, rowid DESC LIMIT ?2)`,
      ).run(student, MAX_DEVICES);
    }),
    deviceStudent(token: string): string | null {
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
    },
    removeDevice(token: string) {
      db.query("DELETE FROM device WHERE hash = ?").run(hash(token));
      db.query("DELETE FROM push WHERE device = ?").run(hash(token));
    },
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
    /** Saves over revision `base`. Returns the saved copy instead when another device got there first. */
    savePlan: db.transaction(
      (
        student: string,
        base: number,
        data: unknown,
      ): { saved: true; revision: number } | { saved: false; plan: SavedPlan } => {
        const plan = readPlan(student);
        if (plan && plan.revision !== base) return { saved: false, plan };
        const revision = (plan?.revision ?? 0) + 1;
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
        return { saved: true, revision };
      },
    ),
    /** False when another student already has the name. */
    setFlock: db.transaction((student: string, e: FlockEntry) => {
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
      return true;
    }),
    readFlock(student?: string): Flock {
      const you = student
        ? db
            .query<{ name: string; shown: number; look: string | null }, [string]>(
              "SELECT name, shown, look FROM flock WHERE student = ?",
            )
            .get(student)
        : null;
      const rows = db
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
          const today = r.night === nightOf(now());
          if (today && r.state) return [r];
          // Its device sent no Flight for tonight, but the saved plan may have one. An older Talon
          // forgets a finished Flight, and one that's closed can't send it.
          const plan = db
            .query<{ data: string; saved: number }, [string]>(
              "SELECT data, saved FROM plan WHERE student = ?",
            )
            .get(r.student);
          const own = plan && flownIn(JSON.parse(plan.data), now());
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
        )
        .slice(0, 60);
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
      };
    },
  };
}
export type Store = ReturnType<typeof createStore>;
