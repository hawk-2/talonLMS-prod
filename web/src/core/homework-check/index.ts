// Whether a visit to a listed site could have been for homework. The student says what they were
// doing, and the model picks one of three answers. Only a clear mismatch is a no.
import { COURSE_LIMIT, TITLE_LIMIT, tidy } from "../written-report/index.ts";

/** The longest explanation that's sent. */
export const EXPLANATION_LIMIT = 300;
export const INSTRUCTIONS_LIMIT = 600;
export const REASON_LIMIT = 160;
export const MOST_WORK = 20;
export const MOST_TITLES = 6;
/** Short enough that the box can show every title in full. */
export const PAGE_LIMIT = 70;

export interface CheckWork {
  id: string;
  title: string;
  course: string;
  instructions: string;
}
export interface CheckInput {
  text: string;
  /** Page titles from the visit, as the student saw them before sending. */
  titles: string[];
  work: CheckWork[];
}
export type HomeworkAnswer =
  { answer: "yes" | "unsure"; assignmentId?: string } | { answer: "no"; reason: string };
/** Null when there's no usable answer, and the student's word counts. */
export type HomeworkChecker = (input: CheckInput) => Promise<HomeworkAnswer | null>;

export function readHomeworkAnswer(
  value: unknown,
  work: readonly Pick<CheckWork, "id">[],
): HomeworkAnswer | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.answer === "no") {
    const reason = typeof v.reason === "string" ? tidy(v.reason, REASON_LIMIT + 1) : "";
    // A no has to say why, in a sentence that fits.
    return reason && reason.length <= REASON_LIMIT ? { answer: "no", reason } : null;
  }
  if (v.answer !== "yes" && v.answer !== "unsure") return null;
  const match = work.find((w) => w.id === v.assignmentId);
  return { answer: v.answer, ...(match ? { assignmentId: match.id } : {}) };
}

/** One entry for each assignment, cut to what the check needs. */
export function checkWork(
  assignments: readonly CheckWork[],
  ids: readonly (string | undefined)[],
): CheckWork[] {
  return assignments
    .filter((a) => ids.includes(a.id))
    .slice(0, MOST_WORK)
    .map((a) => ({
      id: a.id,
      title: tidy(a.title, TITLE_LIMIT) || "Untitled work",
      course: tidy(a.course, COURSE_LIMIT),
      instructions: tidy(a.instructions, INSTRUCTIONS_LIMIT),
    }));
}

export function httpHomeworkChecker(send: typeof fetch, url: string): HomeworkChecker {
  return async (input) => {
    try {
      const response = await send(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return null;
      const reply = (await response.json()) as { check?: unknown } | null;
      return readHomeworkAnswer(reply?.check, input.work);
    } catch {
      return null;
    }
  };
}
