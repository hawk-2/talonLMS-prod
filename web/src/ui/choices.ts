// Test days only. Keeps the choice log in this browser until the student shares or deletes it.
// To take it out: delete this file, views/choices.ts and core/choices, then follow the errors.
import {
  choicesBetween,
  choicesCsv,
  withChoices,
  type ChoiceLog,
  type Moment,
} from "../core/choices/index.ts";

const KEY = "talon-choice-log";
export type Recording = "" | "on" | "off";

function read(): { recording: Recording; log: ChoiceLog } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      recording?: Recording;
      log?: ChoiceLog;
    } | null;
    return {
      recording: v?.recording === "on" || v?.recording === "off" ? v.recording : "",
      log:
        Array.isArray(v?.log?.rows) && Array.isArray(v.log.works) ? v.log : { rows: [], works: [] },
    };
  } catch {
    return { recording: "", log: { rows: [], works: [] } };
  }
}
function write(value: { recording: Recording; log: ChoiceLog }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* A full browser loses the log before it loses the plan. */
  }
}

export const recording = (): Recording => read().recording;
export const choiceCount = () => read().log.rows.length;
export const setRecording = (on: boolean) => write({ ...read(), recording: on ? "on" : "off" });
export const deleteChoices = () => write({ ...read(), log: { rows: [], works: [] } });

export function keepChoices(
  before: Moment,
  after: Moment,
  now: Date,
  kindOf: (id: string) => string,
) {
  const saved = read();
  if (saved.recording !== "on") return;
  const choices = choicesBetween(before, after);
  if (choices.length) write({ ...saved, log: withChoices(saved.log, choices, now, kindOf) });
}

/** Opens the phone's share sheet with the log, or downloads it. Nothing is sent before that. */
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
