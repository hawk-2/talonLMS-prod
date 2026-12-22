// Test days only. Keeps the choice log in this browser and sends a copy when a school is linked.
// To take it out: delete this file, views/choices.ts and core/choices, then follow the errors.
import {
  choicesBetween,
  choicesCsv,
  withChoices,
  type Choice,
  type ChoiceLog,
  type Moment,
} from "../core/choices/index.ts";
import { students } from "./students.ts";

const KEY = "talon-choice-log";
/** Goes up when the log keeps more than testers agreed to, so they're asked again. */
const AGREED = 2;
export type Recording = "" | "on" | "off";

interface Kept {
  recording: Recording;
  log: ChoiceLog;
  /** Names this browser, so two devices' rows don't mix. */
  device: string;
  /** The number of the oldest row still kept here. */
  first: number;
  /** Rows before this number have reached the server. */
  sent: number;
}
const nothing = (): Kept => ({
  recording: "",
  log: { rows: [] },
  device: crypto.randomUUID?.() ?? String(Math.random()),
  first: 0,
  sent: 0,
});

function read(): Kept {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as
      | ({
          recording?: Recording;
          agreed?: number;
        } & Partial<Kept>)
      | null;
    const on = v?.recording === "on" && v.agreed === AGREED;
    const start = nothing();
    return {
      device: v?.device ?? start.device,
      first: v?.first ?? 0,
      sent: v?.sent ?? 0,
      recording: on ? "on" : v?.recording === "off" ? "off" : "",
      log: Array.isArray(v?.log?.rows) ? { rows: v.log.rows } : { rows: [] },
    };
  } catch {
    return nothing();
  }
}
function write(value: Kept) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...value, agreed: AGREED }));
  } catch {
    /* A full browser loses the log before it loses the plan. */
  }
}

export const recording = (): Recording => read().recording;
export const choiceCount = () => read().log.rows.length;
export const setRecording = (on: boolean) => write({ ...read(), recording: on ? "on" : "off" });
export function deleteChoices() {
  const saved = read();
  const next = saved.first + saved.log.rows.length;
  write({ ...saved, log: { rows: [] }, first: next, sent: next });
}
/** Another student uses this browser now, so the last one's log and answer don't carry over. */
export const forgetChoices = () => write(nothing());

let sending = false;
/** Sends the rows the server doesn't have. A batch that fails goes again, and the server keeps each row once. */
export async function uploadChoices(closing = false): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    for (;;) {
      const saved = read();
      if (saved.recording !== "on") return;
      const from = Math.max(saved.sent, saved.first);
      const rows = saved.log.rows
        .slice(from - saved.first, from - saved.first + (closing ? 60 : 300))
        .map((r, i) => ({ seq: from + i, ...r, detail: r.detail.slice(0, 4000) }));
      if (!rows.length) return;
      const reply = await students("POST", "log", { device: saved.device, rows }, closing);
      if (reply.status !== 200) return;
      write({ ...read(), sent: from + rows.length });
    }
  } catch {
    /* The next minute tries again. */
  } finally {
    sending = false;
  }
}
export function keep(choices: Choice[], now: Date, nameOf: (id: string) => string) {
  const saved = read();
  if (saved.recording !== "on" || !choices.length) return;
  const log = withChoices(saved.log, choices, now, nameOf);
  const dropped = saved.log.rows.length + choices.length - log.rows.length;
  write({ ...saved, log, first: saved.first + dropped });
}

export function keepChoices(
  before: Moment,
  after: Moment,
  now: Date,
  nameOf: (id: string) => string,
) {
  keep(choicesBetween(before, after), now, nameOf);
}

/** Opens the phone's share sheet with the log, or downloads it. */
export async function shareChoices(): Promise<void> {
  const file = new File([choicesCsv(read().log)], "talon-test-log.csv", { type: "text/csv" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
