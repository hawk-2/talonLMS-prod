// What Talon AI is told about a Flight. Names, schools, notes, files and calendar events stay out.
import { estimateView } from "../estimates/index.ts";
import { kindOfAssignment } from "../estimates/kinds.ts";
import type { FlightState } from "../flight/index.ts";
import { openWork } from "../live/index.ts";
import { findPatterns, type Stretch } from "../patterns/index.ts";
import type { State } from "../records/index.ts";
import type { Report } from "../report/index.ts";
import { difficulty } from "../score/index.ts";
import {
  COURSE_LIMIT,
  TITLE_LIMIT,
  tidy,
  type HoursFact,
  type NextFact,
  type ReportFacts,
} from "./index.ts";

/** The longest list of work, and of work that's due next, that's sent. */
export const MOST_WORK = 20;
export const MOST_NEXT = 6;
const MOST_TOPICS = 10;
const RECENT = 5;
const WEEK = 7 * 86_400_000;

// A name made only of brackets has nothing left once it's tidied.
const title = (text: string) => tidy(text, TITLE_LIMIT) || "Untitled work";
const course = (text: string) => tidy(text, COURSE_LIMIT) || "No class";
const minutes = (b: { start: string; end: string }) =>
  (Date.parse(b.end) - Date.parse(b.start)) / 60_000;
const percent = (n: number) => Math.round(n * 100);
const hours = ({ from, to, focus }: Stretch): HoursFact => ({ from, to, focus: percent(focus) });

/** "2026-12-22T08:00" on the student's clock. */
function local(at: string, zone: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function nextWork(state: State, now: Date, zone: string): NextFact[] {
  const due = openWork(state, now)
    .filter((a) => Date.parse(a.dueAt) <= now.getTime() + WEEK)
    .slice(0, MOST_NEXT)
    .map((a) => {
      const { talon, finalMinutes } = estimateView(state, a.id);
      const length = Math.round(finalMinutes ?? talon?.shownMinutes ?? 0);
      return {
        rated:
          talon?.complexity != null && talon.volume != null
            ? difficulty(talon.complexity, talon.volume)
            : 0,
        fact: {
          title: title(a.title),
          course: course(a.course),
          ...(length > 0 ? { minutes: length } : {}),
          due: local(a.dueAt, zone),
          late: Date.parse(a.dueAt) < now.getTime(),
          hardest: false,
        },
      };
    });
  const rated = due.filter((d) => d.rated).toSorted((a, b) => b.rated - a.rated);
  if (rated.length > 1 && rated[0]!.rated > rated[1]!.rated) rated[0]!.fact.hardest = true;
  return due.map((d) => d.fact);
}

export function reportFacts(input: {
  state: State;
  report: Report;
  flight: FlightState;
  breakAssignments: Record<string, string>;
  now: Date;
  zone: string;
}): ReportFacts {
  const { state, report, flight, breakAssignments, now, zone } = input;
  const reported = report.assignments.slice(0, MOST_WORK);
  const breaks = flight.breaks.filter((b) => b.kind === "unplanned");
  const during = (id: string) => breaks.filter((b) => breakAssignments[b.id] === id);
  const tally = (list: typeof breaks) => ({
    count: list.length,
    minutes: Math.round(list.reduce((n, b) => n + minutes(b), 0)),
  });
  const work = reported.map((a) => {
    const assignment = state.assignments.find((x) => x.id === a.assignmentId)!;
    const blocks = flight.flight.blocks.filter((b) => b.assignmentId === a.assignmentId);
    const recorded = flight.intervals.some((i) => blocks.some((b) => b.id === i.blockId));
    const { count, minutes: away } = tally(during(a.assignmentId));
    return {
      title: title(a.title),
      course: course(assignment.course),
      kind: kindOfAssignment(assignment),
      planned: Math.round(a.plannedMinutes.value),
      worked: recorded ? Math.round(a.actualMinutes.value) : null,
      finished: blocks.some((b) => b.state === "done"),
      breaks: count,
      breakMinutes: away,
      ...(a.parts
        ? {
            moved: {
              focus: percent(a.parts.focus - 1),
              pace: percent(a.parts.pace - 1),
              quiz: percent(a.parts.quiz - 1),
            },
          }
        : {}),
    };
  });
  const ids = new Set(reported.map((a) => a.assignmentId));

  const attempt = state.quizAttempts.find(
    (a) => a.flightId === report.flightId && !a.skipped && a.takenAt,
  );
  const quiz = new Map<string, ReportFacts["quiz"][number]>();
  for (const [i, question] of (attempt?.questions ?? []).entries()) {
    const answer = attempt!.answers[i];
    if (answer === null || answer === undefined) continue;
    const topic = tidy(question.topic, COURSE_LIMIT) || "Quiz";
    const entry = quiz.get(topic) ?? { topic, correct: 0, total: 0 };
    entry.total++;
    if (answer === question.rightChoice) entry.correct++;
    quiz.set(topic, entry);
  }

  const started = Date.parse(flight.flight.confirmedAt ?? "");
  const recent = state.flights
    .filter((f) => f.rating !== undefined && Date.parse(f.confirmedAt ?? "") < started)
    .toSorted((a, b) => Date.parse(b.confirmedAt!) - Date.parse(a.confirmedAt!))
    .slice(0, RECENT)
    .map((f) => Math.round(f.rating!));

  const { best, worst, evenings, tips } = findPatterns(state, zone, now);
  return {
    work,
    otherBreaks: tally(breaks.filter((b) => !ids.has(breakAssignments[b.id] ?? ""))),
    rating: report.rating ? Math.round(report.rating.value) : null,
    ...(recent.length
      ? {
          recent: {
            flights: recent.length,
            averageRating: Math.round(recent.reduce((a, b) => a + b, 0) / recent.length),
            lastRating: recent[0]!,
          },
        }
      : {}),
    quiz: [...quiz.values()].slice(0, MOST_TOPICS),
    ...(best && worst ? { hours: { evenings, best: hours(best), worst: hours(worst) } } : {}),
    // The event's own title is from the student's calendar, so it isn't sent.
    tips: tips.map((tip) => {
      const name = tip.course && course(tip.course);
      return tip.kind === "move-class"
        ? { kind: tip.kind, course: name! }
        : { kind: tip.kind, ...(name ? { course: name } : {}) };
    }),
    next: nextWork(state, now, zone),
  };
}

/**
 * A short name for what happened in a Flight. The text is written again only when this changes: a
 * quiz is taken or a block is settled. New homework or another evening's hours don't count.
 */
export function factsKey({ work, otherBreaks, quiz }: ReportFacts): string {
  const text = JSON.stringify([
    work.map((w) => [w.title, w.planned, w.worked, w.finished, w.breaks, w.breakMinutes]),
    [otherBreaks.count, otherBreaks.minutes],
    quiz.map((q) => [q.topic, q.correct, q.total]),
  ]);
  let hash = 0xcbf29ce484222325n;
  for (const letter of text)
    hash = BigInt.asUintN(64, (hash ^ BigInt(letter.codePointAt(0)!)) * 0x100000001b3n);
  return hash.toString(36);
}
