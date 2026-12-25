import { limiter, type Route } from "@hawk2/rook";
import {
  LEVELS,
  MOST_BLOCKS,
  MOST_EVENTS,
  WARNINGS,
  blockCourse,
  blockTitle,
  type PlanChecker,
  type PlanFacts,
} from "../../web/src/core/plan-check/index.ts";

export const PLAN_CHECK_PATH = "/plan-check";

type Fields = Record<string, unknown>;
const list = <T>(v: unknown, max: number, read: (item: Fields) => T): T[] => {
  if (!Array.isArray(v) || v.length > max) throw new Error();
  return v.map((item) => read(item as Fields));
};
const text = (v: unknown, max: number): string => {
  if (typeof v !== "string" || !v || v.length > max) throw new Error();
  return v;
};
const one = <T extends string>(v: unknown, of: readonly T[]): T => {
  if (!of.includes(v as T)) throw new Error();
  return v as T;
};
/** An evening runs into the next morning, and never past two days. */
const span = (v: Fields) => {
  const { start, end } = v as { start: number; end: number };
  if (![start, end].every((n) => Number.isInteger(n) && n >= 0 && n <= 2880) || end <= start)
    throw new Error();
  return { start, end };
};
const due = (v: unknown): string => {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(v))
    throw new Error();
  if (Number.isNaN(Date.parse(`${v}:00Z`))) throw new Error();
  return v;
};

/** The plan rebuilt field by field, so nothing else in a request reaches the model. */
export function readPlanCheckRequest(body: string | undefined): PlanFacts | null {
  try {
    const v = JSON.parse(body ?? "") as Fields;
    const blocks = list(v.blocks, MOST_BLOCKS, (b) => ({
      id: text(b.id, 10),
      title: blockTitle(text(b.title, 300)),
      course: blockCourse(text(b.course, 100)),
      ...span(b),
      ...(b.due === undefined ? {} : { due: due(b.due) }),
      ...(b.level === undefined ? {} : { level: one(b.level, LEVELS) }),
    }));
    if (!blocks.length || new Set(blocks.map((b) => b.id)).size !== blocks.length) return null;
    return {
      day: due(`${v.day}T00:00`).slice(0, 10),
      blocks,
      events: list(v.events, MOST_EVENTS, span),
      warnings: list(v.warnings, WARNINGS.length, (w) => one(w, WARNINGS)),
    };
  } catch {
    return null;
  }
}

export function planCheckRoute(check: PlanChecker, perMinute = 60): Route {
  const allow = limiter({ max: perMinute, windowMs: 60_000 });
  return {
    method: "POST",
    path: PLAN_CHECK_PATH,
    bodyLimit: 32_000,
    limiter: () => allow(),
    handler: async ({ body }) => {
      const facts = readPlanCheckRequest(body);
      if (!facts) return { status: 400, body: { check: null } };
      return { status: 200, body: { check: await check(facts).catch(() => null) } };
    },
  };
}
