import { limiter, type Route } from "@hawk2/rook";
import { FIXED_MINUTES, type KindOfWork } from "../../web/src/core/estimates/kinds.ts";
import {
  COURSE_LIMIT,
  TITLE_LIMIT,
  tidy,
  type HoursFact,
  type ReportAsker,
  type ReportFacts,
} from "../../web/src/core/written-report/index.ts";

export const REPORT_PATH = "/report";

type Fields = Record<string, unknown>;
const fields = (v: unknown): Fields => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error();
  return v as Fields;
};
const list = <T>(v: unknown, max: number, read: (item: Fields) => T): T[] => {
  if (!Array.isArray(v) || v.length > max) throw new Error();
  return v.map((item) => read(fields(item)));
};
const whole = (v: unknown, low: number, high: number): number => {
  if (!Number.isInteger(v) || (v as number) < low || (v as number) > high) throw new Error();
  return v as number;
};
const count = (v: unknown) => whole(v, 0, 1000);
const minutes = (v: unknown) => whole(v, 0, 1440);
const rating = (v: unknown) => whole(v, 0, 10_000);
const flag = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw new Error();
  return v;
};
const text = (max: number) => (v: unknown) => {
  if (typeof v !== "string" || v.length > max || !tidy(v, max)) throw new Error();
  return tidy(v, max);
};
const title = text(TITLE_LIMIT);
const course = text(COURSE_LIMIT);
const hours = (v: unknown): HoursFact => {
  const h = fields(v);
  const from = whole(h.from, 0, 28);
  return { from, to: whole(h.to, from + 1, 29), focus: whole(h.focus, 0, 100) };
};
const due = (v: unknown): string => {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(v))
    throw new Error();
  if (Number.isNaN(Date.parse(`${v}:00Z`))) throw new Error();
  return v;
};

/** The facts rebuilt field by field, so nothing else in a request reaches the model. */
export function readReportRequest(body: string | undefined): ReportFacts | null {
  try {
    const v = fields(JSON.parse(body ?? ""));
    const work = list(v.work, 20, (w) => {
      if (typeof w.kind !== "string" || !Object.hasOwn(FIXED_MINUTES, w.kind)) throw new Error();
      const moved = w.moved === undefined ? undefined : fields(w.moved);
      return {
        title: title(w.title),
        course: course(w.course),
        kind: w.kind as KindOfWork,
        planned: minutes(w.planned),
        worked: w.worked === null ? null : minutes(w.worked),
        finished: flag(w.finished),
        breaks: count(w.breaks),
        breakMinutes: minutes(w.breakMinutes),
        ...(moved
          ? {
              moved: {
                focus: whole(moved.focus, -100, 100),
                pace: whole(moved.pace, -100, 100),
                quiz: whole(moved.quiz, -100, 100),
              },
            }
          : {}),
      };
    });
    if (!work.length) return null;
    const others = fields(v.otherBreaks);
    const recent = v.recent === undefined ? undefined : fields(v.recent);
    const habits = v.hours === undefined ? undefined : fields(v.hours);
    return {
      work,
      otherBreaks: { count: count(others.count), minutes: minutes(others.minutes) },
      rating: v.rating === null ? null : rating(v.rating),
      ...(recent
        ? {
            recent: {
              flights: whole(recent.flights, 1, 5),
              averageRating: rating(recent.averageRating),
              lastRating: rating(recent.lastRating),
            },
          }
        : {}),
      quiz: list(v.quiz, 10, (q) => {
        const total = whole(q.total, 1, 100);
        return { topic: course(q.topic), correct: whole(q.correct, 0, total), total };
      }),
      ...(habits
        ? {
            hours: {
              evenings: count(habits.evenings),
              best: hours(habits.best),
              worst: hours(habits.worst),
            },
          }
        : {}),
      tips: list(v.tips, 2, (tip) => {
        if (tip.kind === "move-class") return { kind: tip.kind, course: course(tip.course) };
        if (tip.kind !== "after-event") throw new Error();
        return {
          kind: tip.kind,
          ...(tip.course === undefined ? {} : { course: course(tip.course) }),
        };
      }),
      next: list(v.next, 6, (n) => ({
        title: title(n.title),
        course: course(n.course),
        ...(n.minutes === undefined ? {} : { minutes: whole(n.minutes, 1, 10_000) }),
        due: due(n.due),
        late: flag(n.late),
        hardest: flag(n.hardest),
      })),
    };
  } catch {
    return null;
  }
}

export function reportRoute(write: ReportAsker, perMinute = 60): Route {
  const allow = limiter({ max: perMinute, windowMs: 60_000 });
  return {
    method: "POST",
    path: REPORT_PATH,
    bodyLimit: 32_000,
    limiter: () => allow(),
    handler: async ({ body }) => {
      const facts = readReportRequest(body);
      if (!facts) return { status: 400, body: { report: null } };
      return { status: 200, body: { report: await write(facts).catch(() => null) } };
    },
  };
}
