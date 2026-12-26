import type { Question, QuizAttempt } from "../records/index.ts";

/** Equation numbers in comments match docs/scoring.md. */

/** Weights of complexity and volume in difficulty (1). The spec says they may change. */
export const DIFFICULTY_WEIGHTS = Object.freeze({ complexity: 0.6, volume: 0.4 });
/** Starter curve (2): 5 minutes at D = 1, growing with D^1.4. */
export const STARTER_CURVE = Object.freeze({ base: 5, exponent: 1.4 });
/** The starter curve counts as this many finished assignments in the blend (7). */
export const STARTER_WEIGHT = 5;
/** The personal curve is used only from this many finished assignments. */
export const MIN_FIT_POINTS = 3;
/**
 * The least spread in ln D, as a sum of squares, that a slope is fitted to. Difficulties of 5, 5
 * and 6 pass. The spec asks for "meaningful variation" without a number, so this one is ours.
 */
export const MIN_FIT_SPREAD = 0.01;
/** The personal curve is held to half and twice the starter curve (6). */
export const PERSONAL_RANGE = Object.freeze({ low: 0.5, high: 2 });
export const FOCUS_FLOOR = 0.4;
export const FOCUS_STEP = 0.1;
export const PACE_RANGE = Object.freeze({ low: 0.5, high: 1.5 });
/** The most that difficulty and a full streak each add to a score (11). */
export const DIFFICULTY_BONUS = 0.27;
export const STREAK_BONUS = 0.18;
export const FULL_STREAK = 5;
/** Each unplanned break adds this many minutes to the time that's scored (10). */
export const BREAK_CHARGE = 2;
/** What keeps a streak going: this share of the quiz right, or this much of the predicted time. */
export const STREAK_QUIZ = 0.6;
export const STREAK_PACE = 1.25;
/** A rating is compared with others' after this many finished assignments of at least this long. */
export const RANKED_AFTER = 3;
export const RANKED_MINUTES = 10;
/** Shortest quiz that counts, since one lucky guess moves a shorter one too far. */
export const MIN_QUIZ_QUESTIONS = 3;
/** A quiz is extra credit only, so a weak one counts the same as skipping it. */
export const QUIZ_FLOOR = 1;
/** M_quiz = max(1, 0.775 + 0.375 Q): 1.0 up to Q = 0.6, then rising to 1.15 at Q = 1. */
export const QUIZ_LINE = Object.freeze({ intercept: 0.775, slope: 0.375 });

export interface HistoryPoint {
  difficulty: number;
  taskMinutes: number;
}
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

/** (1) D = 0.6 C + 0.4 V, rounded to one decimal. Out-of-range ratings are rejected. */
export function difficulty(complexity: number, volume: number): number {
  if (![complexity, volume].every((v) => Number.isFinite(v) && v >= 1 && v <= 10))
    throw new RangeError("Ratings must be from 1 to 10");
  return (
    Math.round(
      (DIFFICULTY_WEIGHTS.complexity * complexity + DIFFICULTY_WEIGHTS.volume * volume) * 10,
    ) / 10
  );
}
/** (2) The starter curve, 5 · D^1.4. */
export function defaultMinutes(d: number): number {
  if (!Number.isFinite(d) || d < 1 || d > 10) throw new RangeError("Invalid difficulty");
  return STARTER_CURVE.base * d ** STARTER_CURVE.exponent;
}
/** (2) backwards: the difficulty whose starter minutes are these, held to 1 to 10. */
export function difficultyFor(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 1;
  const d = (minutes / STARTER_CURVE.base) ** (1 / STARTER_CURVE.exponent);
  return Math.round(clamp(d, 1, 10) * 10) / 10;
}
/**
 * (3) to (7) Predicted minutes, T̂: the student's own curve, held to half and twice the starter
 * curve, then blended with it by n/(n+5). History is pure work time, once per finished assignment.
 */
export function scoringMinutes(d: number, history: readonly HistoryPoint[]): number {
  const starter = defaultMinutes(d);
  const points = history.filter(
    (p) =>
      Number.isFinite(p.difficulty) &&
      p.difficulty > 0 &&
      Number.isFinite(p.taskMinutes) &&
      p.taskMinutes > 0,
  );
  const n = points.length;
  if (n < MIN_FIT_POINTS) return starter;
  const xs = points.map((p) => Math.log(p.difficulty));
  const ys = points.map((p) => Math.log(p.taskMinutes));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const spread = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (spread < MIN_FIT_SPREAD) return starter;
  const scaling = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / spread;
  const logBase = my - scaling * mx;
  const personal = Math.exp(
    clamp(
      logBase + scaling * Math.log(d),
      Math.log(PERSONAL_RANGE.low * starter),
      Math.log(PERSONAL_RANGE.high * starter),
    ),
  );
  return (n * personal + STARTER_WEIGHT * starter) / (n + STARTER_WEIGHT);
}

export interface ScoredWork {
  assignmentId: string;
  /** Course of the assignment; M_quiz applies only to work in the quiz's course. */
  course?: string;
  /** T̂, the predicted minutes. */
  expectedMinutes: number;
  difficulty: number;
  /** T_task: pure work time, with every break taken out. */
  workMinutes: number;
  /** T_distracted: time spent in unplanned breaks. */
  unplannedBreakMinutes: number;
  /** #unlocks: the number of unplanned breaks. */
  unplannedBreakCount: number;
  finished: boolean;
  /** When it was finished, in milliseconds. The streak goes in this order, then in list order. */
  finishedAt?: number;
  /** When its deadline passed without it being finished, in milliseconds. This ends the streak. */
  missedAt?: number;
}
export interface QuizCourseResult {
  course: string;
  correct: number;
  counted: number;
}
/**
 * Counts correct and counted answers per course. A question whose course is unknown is left out,
 * and so is any unanswered question. A skipped or unfinished attempt gives no results. Disputed
 * questions are already gone from the attempt (see reportWrongEverywhere), so they are in neither
 * count.
 */
export function quizResults(
  attempt: QuizAttempt | undefined,
  courseOfQuestion: (question: Question) => string | undefined,
): QuizCourseResult[] {
  if (!attempt || attempt.skipped || !attempt.takenAt) return [];
  const byCourse = new Map<string, QuizCourseResult>();
  for (const [i, question] of attempt.questions.entries()) {
    const answer = attempt.answers[i];
    const course = courseOfQuestion(question);
    if (answer === null || answer === undefined || !course) continue;
    const entry = byCourse.get(course) ?? { course, correct: 0, counted: 0 };
    entry.counted += 1;
    if (answer === question.rightChoice) entry.correct += 1;
    byCourse.set(course, entry);
  }
  return [...byCourse.values()];
}
/** (13) M_quiz = max(1, 0.775 + 0.375 Q); 1.0 when there are fewer than 3 counted questions. */
export function quizMultiplier(result?: { correct: number; counted: number }): number {
  if (!result || !Number.isInteger(result.counted) || result.counted < MIN_QUIZ_QUESTIONS) return 1;
  if (!Number.isInteger(result.correct) || result.correct < 0 || result.correct > result.counted)
    throw new RangeError("Invalid quiz result");
  const q = result.correct / result.counted;
  return Math.max(QUIZ_FLOOR, QUIZ_LINE.intercept + QUIZ_LINE.slope * q);
}

/** (11) M_bonus = 1 + 0.27 (D - 1) / 9 + 0.18 min(5, streak) / 5. */
export function bonusMultiplier(d: number, streak: number): number {
  return (
    1 +
    DIFFICULTY_BONUS * ((d - 1) / 9) +
    STREAK_BONUS * (Math.min(FULL_STREAK, streak) / FULL_STREAK)
  );
}

export interface ScoreContext {
  /** The streak before the first of this work was finished. */
  streak?: number;
  attempt?: QuizAttempt;
  courseOfQuestion?: (question: Question) => string | undefined;
}
export interface AssignmentScore {
  assignmentId: string;
  /** T_default, the starter minutes every student is ranked against. */
  baselineMinutes: number;
  /** T̂. */
  expectedMinutes: number;
  /** The streak once this work counted. */
  streak: number;
  bonus: number;
  focus: number;
  /** Against T_default, for the rating (16). */
  pace: number;
  /** Against T̂, for feedback (14). */
  personalPace: number;
  quiz: number;
  /** Score_LB (17), which the rating adds up. */
  score: number;
  /** Score_personal (15). */
  personalScore: number;
}
export interface ScoreResult {
  rating: number | null;
  totalScore: number;
  totalBaselineMinutes: number;
  /** The streak after the last finished assignment. */
  streak: number;
  /** Finished work with time recorded, in the order given. */
  assignments: AssignmentScore[];
}
/**
 * (10) to (18) assignment scores, the streak and the rating. Unfinished work, and finished work
 * with no time recorded, earns nothing but stays in the rating's minutes.
 */
export function scoreFlight(work: readonly ScoredWork[], context: ScoreContext = {}): ScoreResult {
  let streak = context.streak ?? 0;
  if (!Number.isInteger(streak) || streak < 0) throw new RangeError("Invalid scoring input");
  streak = Math.min(FULL_STREAK, streak);
  for (const w of work) {
    if (!(
      Number.isFinite(w.expectedMinutes) &&
      w.expectedMinutes > 0 &&
      Number.isFinite(w.workMinutes) &&
      w.workMinutes >= 0 &&
      Number.isFinite(w.unplannedBreakMinutes) &&
      w.unplannedBreakMinutes >= 0 &&
      Number.isInteger(w.unplannedBreakCount) &&
      w.unplannedBreakCount >= 0
    ))
      throw new RangeError("Invalid scoring input");
  }
  const quiz = quizResults(context.attempt, context.courseOfQuestion ?? (() => undefined));
  const scored = work
    .filter((w) => w.finished && w.workMinutes > 0)
    .toSorted((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0));
  const misses = work.flatMap((w) => w.missedAt ?? []);
  const scores = new Map<ScoredWork, AssignmentScore>();
  let last = -Infinity;
  for (const w of scored) {
    const at = w.finishedAt ?? 0;
    if (misses.some((m) => m > last && m <= at)) streak = 0;
    last = at;
    // T_leaderboard = T_task + T_distracted + 2 #unlocks (10).
    const time = w.workMinutes + w.unplannedBreakMinutes + BREAK_CHARGE * w.unplannedBreakCount;
    const result = w.course ? quiz.find((q) => q.course === w.course) : undefined;
    // A good quiz keeps the streak of slow work. A weak one can't end a streak that skipping the
    // quiz would have kept, since a quiz never lowers a score.
    const quizPassed =
      result !== undefined &&
      result.counted >= MIN_QUIZ_QUESTIONS &&
      result.correct / result.counted >= STREAK_QUIZ;
    const passed =
      w.unplannedBreakCount === 0 && (quizPassed || time <= STREAK_PACE * w.expectedMinutes);
    streak = passed ? Math.min(FULL_STREAK, streak + 1) : 0;
    const baselineMinutes = defaultMinutes(w.difficulty);
    const bonus = bonusMultiplier(w.difficulty, streak);
    const focus = Math.max(FOCUS_FLOOR, 1 - FOCUS_STEP * w.unplannedBreakCount);
    const paceAgainst = (target: number) =>
      clamp(2 - time / target, PACE_RANGE.low, PACE_RANGE.high);
    const pace = paceAgainst(baselineMinutes);
    const personalPace = paceAgainst(w.expectedMinutes);
    const mQuiz = quizMultiplier(result);
    scores.set(w, {
      assignmentId: w.assignmentId,
      baselineMinutes,
      expectedMinutes: w.expectedMinutes,
      streak,
      bonus,
      focus,
      pace,
      personalPace,
      quiz: mQuiz,
      score: baselineMinutes * bonus * focus * pace * mQuiz,
      personalScore: w.expectedMinutes * bonus * focus * personalPace * mQuiz,
    });
  }
  const assignments = work.flatMap((w) => scores.get(w) ?? []);
  const totalScore = assignments.reduce((s, w) => s + w.score, 0);
  const totalBaselineMinutes = work.reduce((s, w) => s + defaultMinutes(w.difficulty), 0);
  return {
    rating: assignments.length ? (1000 * totalScore) / totalBaselineMinutes : null,
    totalScore,
    totalBaselineMinutes,
    streak,
    assignments,
  };
}
