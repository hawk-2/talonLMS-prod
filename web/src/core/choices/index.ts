/**
 * Test days only. Works out what a student chose by comparing Talon before and after each save.
 * Homework is numbered, so titles, classes and instructions never reach the log.
 */
export interface MomentBlock {
  id: string;
  work?: string;
  kind: string;
  start: string;
  end: string;
  state: string;
}
export interface Moment {
  screen: string;
  roundId: string;
  tonight: string[];
  /** Minutes per assignment: Talon's number and the student's. */
  times: Record<string, { talon?: number; student?: number }>;
  blocks: MomentBlock[];
  finished: string[];
  difficultClasses: number;
  calendars: number;
  busyTimes: number;
  quizzes: { score: number; total: number; skipped: boolean }[];
}
export interface Choice {
  what: string;
  /** An assignment's id. The log swaps it for a number. */
  work?: string;
  detail?: string;
}

const clock = (at: string) =>
  new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const minutes = (b: MomentBlock) => Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000);

export function choicesBetween(before: Moment, after: Moment): Choice[] {
  const found: Choice[] = [];
  const add = (what: string, detail?: string, work?: string) => found.push({ what, detail, work });
  const gone = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));

  for (const id of gone(after.tonight, before.tonight)) add("Picked for tonight", undefined, id);
  for (const id of gone(before.tonight, after.tonight)) add("Unpicked", undefined, id);
  for (const [id, time] of Object.entries(after.times))
    if (time.student !== undefined && time.student !== before.times[id]?.student)
      add("Set time", `Talon ${time.talon ?? "?"} min, student ${time.student} min`, id);

  // A new evening starts with an empty plan, which nobody chose block by block.
  if (before.roundId === after.roundId) {
    for (const b of after.blocks) {
      const old = before.blocks.find((x) => x.id === b.id);
      if (!old) add(`Placed ${b.kind}`, `${clock(b.start)}, ${minutes(b)} min`, b.work);
      else {
        if (old.start !== b.start)
          add(`Moved ${b.kind}`, `${clock(old.start)} to ${clock(b.start)}`, b.work);
        if (minutes(old) !== minutes(b))
          add(`Resized ${b.kind}`, `${minutes(old)} to ${minutes(b)} min`, b.work);
        if (old.state !== b.state) add(`Block ${b.state}`, undefined, b.work);
      }
    }
    for (const b of before.blocks)
      if (!after.blocks.some((x) => x.id === b.id)) add(`Took off ${b.kind}`, undefined, b.work);
  }
  for (const id of gone(after.finished, before.finished)) add("Marked done", undefined, id);
  for (const id of gone(before.finished, after.finished)) add("Marked not done", undefined, id);
  const count = (what: string, from: number, to: number) =>
    from !== to && add(what, `${from} to ${to}`);
  count("Difficult classes", before.difficultClasses, after.difficultClasses);
  count("Linked calendars", before.calendars, after.calendars);
  count("Busy times", before.busyTimes, after.busyTimes);
  for (const q of after.quizzes.slice(before.quizzes.length))
    add(q.skipped ? "Skipped quiz" : "Took quiz", q.skipped ? undefined : `${q.score}/${q.total}`);
  if (before.screen !== after.screen) add("Went to", after.screen);
  return found;
}

export interface ChoiceLog {
  rows: { at: string; what: string; work: string; detail: string }[];
  /** Assignment ids in the order they were first seen, which gives each its number. */
  works: string[];
}
const MAX_ROWS = 4000;

export function withChoices(
  log: ChoiceLog,
  choices: Choice[],
  at: Date,
  kindOf: (id: string) => string,
): ChoiceLog {
  const works = [...log.works];
  const rows = choices.map((c) => {
    if (c.work && !works.includes(c.work)) works.push(c.work);
    const work = c.work ? `Work ${works.indexOf(c.work) + 1}, ${kindOf(c.work)}` : "";
    return { at: at.toISOString(), what: c.what, work, detail: c.detail ?? "" };
  });
  return { works, rows: [...log.rows, ...rows].slice(-MAX_ROWS) };
}

export function choicesCsv(log: ChoiceLog): string {
  const cell = (text: string) => `"${text.replaceAll('"', '""')}"`;
  return [
    ["time", "choice", "work", "detail"],
    ...log.rows.map((r) => [r.at, r.what, r.work, r.detail]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
