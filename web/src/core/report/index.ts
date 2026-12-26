import type { FlightState } from "../flight/index.ts";
import type { Estimate, Flight, Question, State } from "../records/index.ts";
import { kindOfAssignment } from "../estimates/kinds.ts";
import {
  RANKED_AFTER,
  RANKED_MINUTES,
  defaultMinutes,
  difficulty,
  difficultyFor,
  scoringMinutes,
  scoreFlight,
  type HistoryPoint,
} from "../score/index.ts";

/** References identify the exact array entries used in a calculation. */
export interface NumberWithSources {
  value: number;
  sources: string[];
}
export interface AssignmentReport {
  assignmentId: string;
  title: string;
  plannedMinutes: NumberWithSources;
  actualMinutes: NumberWithSources;
  /** What each part multiplied this work's own score by. Finished work with time recorded only. */
  parts?: { focus: number; pace: number; quiz: number };
}
export interface Report {
  flightId: string;
  rating: NumberWithSources | null;
  /** Enough work is finished to compare the rating with other students'. */
  ranked: boolean;
  /** Assignments in a row, up to 5, that kept the streak. The next Flight starts from it. */
  streak: number;
  assignments: AssignmentReport[];
  holding: { course: string; name: string; source: string }[];
  needsWork: { course: string; name: string; source: string }[];
  worked: string;
  tryTonight: string;
}
export type ReportWriter = (input: {
  comparableAssignments: number;
  assignments: AssignmentReport[];
}) => Promise<{ worked: string; tryTonight: string }>;
const duration = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 60_000;
/** A Flight's rating covers the work in its plan that's due within this long of confirming it. */
const PERIOD = 24 * 3_600_000;

/** Talon's rating, or the difficulty its estimated minutes imply for work it couldn't rate. */
function difficultyOf(estimate: Estimate | undefined, minutes: number): number {
  return estimate?.complexity != null && estimate.volume != null
    ? difficulty(estimate.complexity, estimate.volume)
    : difficultyFor(estimate?.talonMinutes ?? minutes);
}
const homework = (flight: Flight) =>
  (flight.confirmedPlan ?? flight).blocks.flatMap((b) =>
    b.kind === "homework" && b.assignmentId ? [b.assignmentId] : [],
  );
/** The streak a Flight starts from: the last Flight's, unless a planned deadline was missed since. */
function streakBefore(state: State, confirmedAt: string): number {
  const now = Date.parse(confirmedAt);
  const earlier = state.flights
    .filter((f) => Date.parse(f.confirmedAt ?? "") < now)
    .toSorted((a, b) => Date.parse(a.confirmedAt!) - Date.parse(b.confirmedAt!));
  const last = earlier.findLast((f) => f.streak !== undefined);
  if (!last?.streak) return 0;
  const done = earlier.flatMap((f) =>
    f.blocks.flatMap((b) =>
      b.kind === "homework" && b.state === "done"
        ? [{ id: b.assignmentId, at: Date.parse(b.end) }]
        : [],
    ),
  );
  const own = new Set(homework(last));
  // A deadline missed before the last Flight's final assignment is already in its streak.
  const since = Math.max(
    Date.parse(last.confirmedAt!),
    ...done.filter((d) => own.has(d.id ?? "")).map((d) => d.at),
  );
  const missed = [...new Set(earlier.flatMap(homework))].some((id) => {
    const finished = state.finishedWork.find((w) => w.assignmentId === id);
    const assignment = state.assignments.find((a) => a.id === id) ?? finished?.assignment;
    const due = Date.parse(assignment?.dueAt ?? "");
    if (!(due > since && due <= now)) return false;
    return (
      !(Date.parse(finished?.doneAt ?? "") <= due) && !done.some((d) => d.id === id && d.at <= due)
    );
  });
  return missed ? 0 : last.streak;
}
/** The caller explicitly associates each unplanned break with the assignment it interrupted. */
export async function makeReport(input: {
  state: State;
  flight: FlightState;
  breakAssignments: Record<string, string>;
  write?: ReportWriter;
}): Promise<Report> {
  const { state, flight, breakAssignments } = input;
  const plan = flight.flight.confirmedPlan;
  if (!plan || !flight.flight.confirmedAt) throw new Error("A confirmed plan is required");
  const id = flight.flight.roundId;
  const ids = [
    ...new Set(
      plan.blocks
        .filter((b) => b.kind === "homework" && b.assignmentId)
        .map((b) => b.assignmentId!),
    ),
  ];
  const assignments: AssignmentReport[] = [];
  const confirmed = Date.parse(flight.flight.confirmedAt);
  // Work finished before tonight's plan was confirmed shapes predicted minutes.
  const history: HistoryPoint[] = [];
  const historySeen = new Set<string>();
  const historySources: string[] = [];
  let longEnough = 0;
  for (const [index, work] of state.finishedWork.entries()) {
    if (
      ids.includes(work.assignmentId) ||
      historySeen.has(work.assignmentId) ||
      Date.parse(work.doneAt) >= confirmed ||
      !work.reportedMinutes
    )
      continue;
    historySeen.add(work.assignmentId);
    const e = state.estimates.find((item) => item.assignmentId === work.assignmentId);
    if (defaultMinutes(difficultyOf(e, work.reportedMinutes)) >= RANKED_MINUTES) longEnough++;
    if (e?.complexity == null || e.volume == null) continue;
    history.push({
      difficulty: difficulty(e.complexity, e.volume),
      taskMinutes: work.reportedMinutes,
    });
    historySources.push(`finishedWork[${index}]`, `estimates[${work.assignmentId}]`);
  }
  const scoring: Parameters<typeof scoreFlight>[0][number][] = [];
  const ratingSources: string[] = [`flights[${id}].confirmedPlan`];
  for (const assignmentId of ids) {
    const assignment = state.assignments.find((a) => a.id === assignmentId);
    if (!assignment) throw new Error(`Missing assignment ${assignmentId}`);
    const planned = plan.blocks.filter(
      (b) => b.kind === "homework" && b.assignmentId === assignmentId,
    );
    const actualBlocks = flight.flight.blocks.filter(
      (b) => b.kind === "homework" && b.assignmentId === assignmentId,
    );
    const intervals = flight.intervals.filter((i) => actualBlocks.some((b) => b.id === i.blockId));
    const plannedMinutes = planned.reduce((sum, b) => sum + duration(b.start, b.end), 0);
    const actualMinutes = intervals.reduce((sum, i) => sum + duration(i.start, i.end), 0);
    if (![plannedMinutes, actualMinutes].every((v) => Number.isFinite(v) && v >= 0))
      throw new RangeError("Invalid interval");
    const intervalSources = intervals.map(
      (i) => `flightState[${id}].intervals[${flight.intervals.indexOf(i)}]`,
    );
    assignments.push({
      assignmentId,
      title: assignment.title,
      plannedMinutes: {
        value: plannedMinutes,
        sources: planned.map((b) => `flights[${id}].confirmedPlan.blocks[${b.id}]`),
      },
      actualMinutes: {
        value: actualMinutes,
        sources: intervalSources.length ? intervalSources : [`flightState[${id}].intervals`],
      },
    });
    const estimate = state.estimates.find((e) => e.assignmentId === assignmentId);
    const hard = difficultyOf(estimate, plannedMinutes);
    const pauses = flight.breaks.filter(
      (b) => b.kind === "unplanned" && breakAssignments[b.id] === assignmentId,
    );
    const breakMinutes = pauses.reduce((sum, b) => sum + duration(b.start, b.end), 0);
    const finished = actualBlocks.some((b) => b.state === "done");
    const due = Date.parse(assignment.dueAt);
    // Work that isn't due yet can still be finished in time, so it isn't in this rating.
    if (!finished && due > confirmed + PERIOD) continue;
    const doneAt = Date.parse(
      state.finishedWork.find((w) => w.assignmentId === assignmentId)?.doneAt ?? "",
    );
    // A student may only say it's done the next day, so the end of the work comes first.
    const finishedAt = intervals.length
      ? Math.max(...intervals.map((i) => Date.parse(i.end)))
      : doneAt || confirmed;
    const inTime = finished && (!intervals.length || finishedAt <= due);
    const late = due > confirmed && !inTime;
    scoring.push({
      assignmentId,
      course: assignment.course,
      difficulty: hard,
      expectedMinutes: scoringMinutes(hard, history),
      workMinutes: actualMinutes,
      unplannedBreakMinutes: breakMinutes,
      unplannedBreakCount: pauses.length,
      finished,
      finishedAt,
      ...(late ? { missedAt: due } : {}),
    });
    ratingSources.push(
      `estimates[${assignmentId}]`,
      ...intervalSources,
      ...actualBlocks.map((b) => `flights[${id}].blocks[${b.id}]`),
      ...pauses.map((b) => `flightState[${id}].breaks[${b.id}]`),
    );
  }
  const attemptIndex = state.quizAttempts.findIndex(
    (a) => a.flightId === id && !a.skipped && !!a.takenAt,
  );
  const attempt = attemptIndex < 0 ? undefined : state.quizAttempts[attemptIndex];
  if (attempt) ratingSources.push(`quizAttempts[${attemptIndex}]`);
  // A question belongs to the course of the assignment its source came from.
  const courseOfQuestion = (question: Question) => {
    const assignmentId =
      state.sources.find((s) => s.id === question.sourceId)?.assignmentId ??
      (question.sourceId.startsWith("assignment:")
        ? question.sourceId.slice("assignment:".length)
        : undefined);
    return (
      state.assignments.find((a) => a.id === assignmentId)?.course ??
      state.finishedWork.find((w) => w.assignmentId === assignmentId)?.assignment?.course
    );
  };
  ratingSources.push(...historySources);
  const score = scoreFlight(scoring, {
    streak: streakBefore(state, flight.flight.confirmedAt),
    attempt,
    courseOfQuestion,
  });
  for (const { assignmentId, baselineMinutes, focus, personalPace, quiz } of score.assignments) {
    if (baselineMinutes >= RANKED_MINUTES) longEnough++;
    const item = assignments.find((a) => a.assignmentId === assignmentId);
    if (item) item.parts = { focus, pace: personalPace, quiz };
  }
  const traced = (value: number | null | undefined): NumberWithSources | null =>
    value == null ? null : { value, sources: [...new Set(ratingSources)] };
  const holding: Report["holding"] = [],
    needsWork: Report["needsWork"] = [];
  for (const [index, topic] of state.topics.entries()) {
    const last = topic.history.at(-1);
    if (last)
      (last.correct ? holding : needsWork).push({
        course: topic.course,
        name: topic.name,
        source: `topics[${index}].history[${topic.history.length - 1}]`,
      });
  }
  let worked = "You made time for your work.";
  let tryTonight = "Choose a small first step for tonight.";
  // Only supply comparative evidence, and request pattern language, after three similar completions.
  const comparableAssignments = Math.max(
    0,
    ...state.assignments.map(
      (a) =>
        state.finishedWork.filter(
          (w) =>
            w.assignment &&
            w.reportedMinutes !== undefined &&
            kindOfAssignment(w.assignment) === kindOfAssignment(a),
        ).length,
    ),
  );
  if (input.write && comparableAssignments >= 3) {
    try {
      const written = await input.write({ comparableAssignments, assignments });
      if (
        typeof written.worked === "string" &&
        written.worked.trim() &&
        typeof written.tryTonight === "string" &&
        written.tryTonight.trim()
      ) {
        worked = written.worked.trim();
        tryTonight = written.tryTonight.trim();
      }
    } catch {
      /* The plain sentences remain available. */
    }
  }
  return {
    flightId: id,
    rating: traced(score.rating),
    ranked: score.rating !== null && longEnough >= RANKED_AFTER,
    streak: score.streak,
    assignments,
    holding,
    needsWork,
    worked,
    tryTonight,
  };
}
