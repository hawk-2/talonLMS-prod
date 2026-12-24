import { limiter, type Route } from "@hawk2/rook";
import {
  EXPLANATION_LIMIT,
  INSTRUCTIONS_LIMIT,
  MOST_TITLES,
  MOST_WORK,
  PAGE_LIMIT,
  type CheckInput,
  type CheckWork,
  type HomeworkChecker,
} from "../../web/src/core/homework-check/index.ts";
import { COURSE_LIMIT, TITLE_LIMIT } from "../../web/src/core/written-report/index.ts";

export const HOMEWORK_CHECK_PATH = "/homework-check";
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

export function readCheckRequest(body: string | undefined): CheckInput | null {
  try {
    const v = JSON.parse(body ?? "") as Record<string, unknown> | null;
    if (!v || !text(v.text, EXPLANATION_LIMIT) || !v.text.trim()) return null;
    if (!Array.isArray(v.titles) || v.titles.length > MOST_TITLES) return null;
    if (!v.titles.every((title) => text(title, PAGE_LIMIT))) return null;
    if (!Array.isArray(v.work) || !v.work.length || v.work.length > MOST_WORK) return null;
    const work = v.work.map((item: unknown): CheckWork => {
      const w = item as Record<string, unknown>;
      if (
        !text(w.id, 200) ||
        !text(w.title, TITLE_LIMIT) ||
        !text(w.course, COURSE_LIMIT) ||
        !text(w.instructions, INSTRUCTIONS_LIMIT)
      )
        throw new Error();
      return { id: w.id, title: w.title, course: w.course, instructions: w.instructions };
    });
    return { text: v.text, titles: v.titles, work };
  } catch {
    return null;
  }
}

export function homeworkCheckRoute(check: HomeworkChecker, perMinute = 60): Route {
  const allow = limiter({ max: perMinute, windowMs: 60_000 });
  return {
    method: "POST",
    path: HOMEWORK_CHECK_PATH,
    bodyLimit: 64_000,
    limiter: () => allow(),
    handler: async ({ body }) => {
      const input = readCheckRequest(body);
      if (!input) return { status: 400, body: { check: null } };
      return { status: 200, body: { check: await check(input).catch(() => null) } };
    },
  };
}
