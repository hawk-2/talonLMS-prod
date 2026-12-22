// Each student's test log, plan and Flock entry. Students are known only by a scrambled id.
import type { Database } from "bun:sqlite";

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
  state: FlockState;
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

/** The evening a moment belongs to, as a date. It changes at 8 AM. */
export function nightOf(at: number, timeZone = "America/New_York"): string {
  const part = (options: Intl.DateTimeFormatOptions, when = at) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, ...options }).format(when);
  const early = Number(part({ hour: "2-digit", hourCycle: "h23" })) < 8;
  return part({ dateStyle: "short" }, early ? at - 12 * HOUR : at);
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
        .query<{ landed: number | null; night: string; state: string | null }, [string]>(
          "SELECT landed, night, state FROM flock WHERE student = ?",
        )
        .get(student);
      const same = old?.night === night && old.state === "landed";
      const landed = e.state === "landed" ? (same && old.landed) || now() : null;
      db.query("INSERT OR REPLACE INTO flock VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
        student,
        e.name,
        e.shown ? 1 : 0,
        e.state ?? null,
        e.done,
        e.planned,
        e.rating ?? null,
        night,
        landed,
        now(),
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
            state: FlockState;
            done: number;
            planned: number;
            rating: number | null;
            look: string | null;
          },
          [string, number]
        >(
          `SELECT student, name, state, done, planned, rating, look FROM flock
           WHERE shown = 1 AND night = ? AND (state = 'landed' OR (state = 'flying' AND saved > ?))
           ORDER BY landed, name LIMIT 60`,
        )
        .all(nightOf(now()), now() - QUIET_MS);
      return {
        you: you
          ? { name: you.name, shown: you.shown === 1, ...(you.look ? { look: you.look } : {}) }
          : null,
        birds: rows.map((r) => ({
          name: r.name,
          state: r.state,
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
