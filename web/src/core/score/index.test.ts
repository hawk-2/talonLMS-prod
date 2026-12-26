import { describe, expect, test } from "bun:test";
import {
  bonusMultiplier,
  defaultMinutes,
  difficulty,
  quizMultiplier,
  quizResults,
  scoreFlight,
  scoringMinutes,
  type ScoreContext,
  type ScoredWork,
} from "./index.ts";
import { reportWrongEverywhere } from "../learning/index.ts";
import type { Assignment, Question, QuizAttempt, Source } from "../records/index.ts";

// Starter curve at D = 5: 5 * 5^1.4 = 47.59. The personal curve is held to 23.80 to 95.18.
const STARTER_5 = 47.59134846789696;

describe("difficulty (1)", () => {
  test("weights complexity 0.6 and volume 0.4, rounded to one decimal", () => {
    expect(difficulty(5, 5)).toBe(5);
    expect(difficulty(7, 3)).toBe(5.4); // 4.2 + 1.2
    expect(difficulty(1, 2)).toBe(1.4); // 0.6 + 0.8
    expect(difficulty(1, 1)).toBe(1);
    expect(difficulty(10, 10)).toBe(10);
    expect(difficulty(8, 3)).toBe(6); // 4.8 + 1.2
  });
  test("rejects ratings outside 1 to 10 and non-numbers instead of clamping", () => {
    for (const [c, v] of [
      [0, 5],
      [5, 11],
      [Number.NaN, 5],
      [5, Number.POSITIVE_INFINITY],
      [0.99, 5],
    ] as const)
      expect(() => difficulty(c, v)).toThrow(RangeError);
  });
});

describe("starter curve (2)", () => {
  test("matches the document's table", () => {
    expect(defaultMinutes(2)).toBeCloseTo(13.2, 1);
    expect(defaultMinutes(5)).toBeCloseTo(47.6, 1);
    expect(defaultMinutes(8)).toBeCloseTo(91.9, 1);
    expect(defaultMinutes(10)).toBeCloseTo(125.6, 1);
  });
  test("rejects difficulty outside 1 to 10", () => {
    expect(() => defaultMinutes(0.5)).toThrow(RangeError);
    expect(() => defaultMinutes(10.1)).toThrow(RangeError);
    expect(() => defaultMinutes(Number.NaN)).toThrow(RangeError);
  });
});

describe("predicted minutes (3 to 7)", () => {
  const at = (...points: [number, number][]) =>
    points.map(([difficulty, taskMinutes]) => ({ difficulty, taskMinutes }));
  test("is the starter curve until three assignments are finished", () => {
    expect(scoringMinutes(5, [])).toBe(STARTER_5);
    expect(scoringMinutes(5, at([2, 10], [8, 100]))).toBe(STARTER_5);
  });
  test("is the starter curve when the difficulties are the same or nearly so", () => {
    expect(scoringMinutes(5, at([5, 30], [5, 30], [5, 30], [5, 30]))).toBe(STARTER_5);
    // ln(5.2 / 5) = 0.039, so the spread is 0.001.
    expect(scoringMinutes(5, at([5, 30], [5, 30], [5.2, 60]))).toBe(STARTER_5);
  });
  test("fits a line through the logs and blends it at n/(n+5)", () => {
    // 10 D exactly: scaling 1 and base 10, so T_personal(5) = 50.
    // T-hat = (3 * 50 + 5 * 47.59) / 8 = 48.49.
    expect(scoringMinutes(5, at([2, 20], [4, 40], [8, 80]))).toBeCloseTo(48.4946, 3);
  });
  test("holds the personal curve to half and twice the starter curve before blending", () => {
    // (3 * 95.18 + 5 * 47.59) / 8 = 11/8 of the starter. Half gives 6.5/8.
    expect(scoringMinutes(5, at([2, 500], [4, 500], [8, 500]))).toBeCloseTo((STARTER_5 * 11) / 8);
    expect(scoringMinutes(5, at([2, 1], [4, 1], [8, 1]))).toBeCloseTo((STARTER_5 * 6.5) / 8);
  });
  test("leaves out sessions with no work time or no difficulty", () => {
    const bad = at([5, 0], [5, -10], [5, Number.NaN], [0, 30], [Number.NaN, 30]);
    expect(scoringMinutes(5, [...bad, ...at([2, 20], [8, 80])])).toBe(STARTER_5);
    expect(scoringMinutes(5, [...bad, ...at([2, 20], [4, 40], [8, 80])])).toBeCloseTo(48.4946, 3);
  });
  test("rejects a difficulty outside 1 to 10", () => {
    expect(() => scoringMinutes(0, [])).toThrow(RangeError);
  });
});

describe("bonus (11)", () => {
  test("difficulty adds up to 0.27 and a streak up to 0.18", () => {
    expect(bonusMultiplier(1, 0)).toBe(1);
    expect(bonusMultiplier(5, 0)).toBeCloseTo(1.12);
    expect(bonusMultiplier(10, 0)).toBeCloseTo(1.27);
    expect(bonusMultiplier(1, 1)).toBeCloseTo(1.036);
    expect(bonusMultiplier(10, 5)).toBeCloseTo(1.45);
    expect(bonusMultiplier(10, 50)).toBeCloseTo(1.45);
  });
});

// Three assignments at D = 5, each on the starter time.
const base = (): ScoredWork[] =>
  [0, 1, 2].map((i) => ({
    assignmentId: String(i),
    expectedMinutes: STARTER_5,
    difficulty: 5,
    workMinutes: STARTER_5,
    unplannedBreakMinutes: 0,
    unplannedBreakCount: 0,
    finished: true,
    finishedAt: i,
  }));
const streaks = (w: ScoredWork[], context: ScoreContext = {}) =>
  scoreFlight(w, context).assignments.map((a) => a.streak);

describe("assignment scores (10, 12, 14 to 17)", () => {
  const one = (change: Partial<ScoredWork> = {}, context: ScoreContext = {}) =>
    scoreFlight([{ ...base()[0]!, ...change }], context);
  const first = (change: Partial<ScoredWork> = {}) => one(change).assignments[0]!;
  test("focus drops 0.1 per unplanned break and floors at 0.4 from the sixth", () => {
    const focus = (n: number) => first({ unplannedBreakCount: n }).focus;
    expect([0, 1, 2, 3, 4, 5].map(focus)).toEqual([1, 0.9, 0.8, 0.7, 0.6, 0.5]);
    expect(focus(6)).toBeCloseTo(0.4);
    expect(focus(40)).toBe(0.4);
  });
  test("pace is 1 on time, 1.5 at half the time and 0.5 at 1.5x the time or more", () => {
    const pace = (part: number) => first({ workMinutes: STARTER_5 * part }).pace;
    expect(pace(1)).toBe(1);
    expect(pace(0.5)).toBe(1.5);
    expect(pace(0.1)).toBe(1.5);
    expect(pace(1.25)).toBeCloseTo(0.75);
    expect(pace(1.5)).toBeCloseTo(0.5);
    expect(pace(10)).toBe(0.5);
  });
  test("unplanned break minutes and 2 minutes for each break count against pace", () => {
    // 6 + 2 * 2 = 10 minutes over: pace 1 - 10 / 47.59 = 0.7899.
    expect(first({ unplannedBreakMinutes: 6, unplannedBreakCount: 2 }).pace).toBeCloseTo(0.7899, 4);
  });
  test("the rating uses the shared baseline, and the personal score the student's own time", () => {
    const slow = first({ expectedMinutes: 60, workMinutes: 60 });
    expect(slow.personalPace).toBe(1);
    expect(slow.pace).toBeCloseTo(2 - 60 / STARTER_5);
    expect(slow.score).toBeCloseTo(STARTER_5 * 1.156 * slow.pace);
    expect(slow.personalScore).toBeCloseTo(60 * 1.156);
    // A longer personal time can't raise the rating.
    expect(one({ expectedMinutes: 90, workMinutes: 60 }).rating).toBeCloseTo(
      one({ expectedMinutes: 60, workMinutes: 60 }).rating!,
    );
  });
  test("rejects inputs that would make the math meaningless", () => {
    for (const change of [
      { expectedMinutes: 0 },
      { expectedMinutes: -5 },
      { expectedMinutes: Number.NaN },
      { difficulty: 0 },
      { workMinutes: -1 },
      { workMinutes: Number.POSITIVE_INFINITY },
      { unplannedBreakMinutes: -1 },
      { unplannedBreakCount: 1.5 },
      { unplannedBreakCount: -1 },
    ])
      expect(() => one(change)).toThrow(RangeError);
    for (const streak of [-1, 1.5, Number.NaN])
      expect(() => one({}, { streak })).toThrow(RangeError);
  });
});

describe("streak", () => {
  test("goes up once per assignment, to five, and counts in that assignment's bonus", () => {
    expect(streaks(base())).toEqual([1, 2, 3]);
    expect(streaks(base(), { streak: 3 })).toEqual([4, 5, 5]);
    expect(scoreFlight(base(), { streak: 3 }).streak).toBe(5);
    expect(scoreFlight(base()).assignments[0]!.bonus).toBeCloseTo(1.156);
  });
  test("an unplanned break ends it", () => {
    const w = base();
    w[1]!.unplannedBreakCount = 1;
    expect(streaks(w, { streak: 4 })).toEqual([5, 0, 1]);
  });
  test("more than 1.25x the predicted time ends it", () => {
    const w = base();
    w[0]!.workMinutes = 1.25 * STARTER_5;
    w[1]!.workMinutes = 1.26 * STARTER_5;
    w[2]!.workMinutes = 1;
    expect(streaks(w)).toEqual([1, 0, 1]);
  });
  test("goes in the order work was finished", () => {
    const w = base();
    w[0]!.finishedAt = 9;
    expect(streaks(w)).toEqual([3, 1, 2]);
  });
  test("a deadline missed in between ends it", () => {
    const w = base();
    w[0]!.finished = false;
    w[0]!.missedAt = 1.5;
    expect(streaks(w)).toEqual([1, 1]);
    // One that passes after the last assignment doesn't change this evening.
    w[0]!.missedAt = 3;
    expect(streaks(w)).toEqual([1, 2]);
  });
  test("work with no time recorded holds it", () => {
    const w = base();
    w[1]!.workMinutes = 0;
    expect(streaks(w)).toEqual([1, 2]);
  });
});

describe("rating (18, 19)", () => {
  test("matches the spec's benchmark: difficulty 5, on time, no streak or quiz, is 1120", () => {
    // Pace and focus are 1 and the streak is taken out of each score.
    const { assignments, totalBaselineMinutes } = scoreFlight(base());
    const plain = assignments.reduce((s, a) => s + (a.score / a.bonus) * bonusMultiplier(5, 0), 0);
    expect((1000 * plain) / totalBaselineMinutes).toBeCloseTo(1120);
  });
  test("adds the streak to that: 1156, 1192 and 1228, so 1192", () => {
    expect(scoreFlight(base()).rating).toBeCloseTo(1192);
  });
  test("unfinished work earns nothing but stays in the minutes", () => {
    const w = base();
    w[2]!.finished = false;
    expect(scoreFlight(w).rating).toBeCloseTo((1156 + 1192) / 3);
  });
  test("work with no time recorded earns nothing either", () => {
    const w = base();
    w[2]!.workMinutes = 0;
    expect(scoreFlight(w).rating).toBeCloseTo((1156 + 1192) / 3);
  });
  test("an evening with nothing to score has no rating, not zero", () => {
    expect(scoreFlight([]).rating).toBeNull();
    expect(scoreFlight(base().map((w) => ({ ...w, finished: false }))).rating).toBeNull();
    expect(scoreFlight(base().map((w) => ({ ...w, workMinutes: 0 }))).rating).toBeNull();
  });
  test("runs from 200 to 2501.25", () => {
    const worst = { ...base()[0]!, difficulty: 1, workMinutes: 600, unplannedBreakCount: 9 };
    expect(scoreFlight([worst]).rating).toBeCloseTo(200);
    const best = { ...base()[0]!, difficulty: 10, workMinutes: 1, course: "Chemistry" };
    const question = { sourceId: "s", rightChoice: 0 } as Question;
    const attempt = {
      flightId: "f",
      questions: Array(5).fill(question),
      answers: [0, 0, 0, 0, 0],
      takenAt: "2026-12-20T20:00:00Z",
      skipped: false,
    };
    expect(
      scoreFlight([best], { streak: 5, attempt, courseOfQuestion: () => "Chemistry" }).rating,
    ).toBeCloseTo(2501.25);
  });
});

describe("quiz multiplier (13)", () => {
  test("is max(1, 0.775 + 0.375 Q) from three counted questions", () => {
    const m = (correct: number, counted: number) => quizMultiplier({ correct, counted });
    expect(m(5, 5)).toBeCloseTo(1.15); // Q 1
    expect(m(4, 5)).toBeCloseTo(1.075); // Q 0.8
    expect(m(3, 5)).toBeCloseTo(1.0); // Q 0.6
    expect(m(2, 5)).toBe(1); // Q 0.4 would give 0.925
    expect(m(0, 5)).toBe(1);
    expect(m(1, 3)).toBe(1);
    expect(m(3, 3)).toBeCloseTo(1.15);
    expect(m(8, 8)).toBeCloseTo(1.15);
  });
  test("never lowers a score, and never adds more than 15%", () => {
    for (let counted = 0; counted <= 30; counted++)
      for (let correct = 0; correct <= counted; correct++) {
        const m = quizMultiplier({ correct, counted });
        expect(m).toBeGreaterThanOrEqual(1);
        expect(m).toBeLessThanOrEqual(1.15 + 1e-9);
      }
  });
  test("is 1.0 with fewer than 3 counted questions or no quiz", () => {
    expect(quizMultiplier({ correct: 2, counted: 2 })).toBe(1);
    expect(quizMultiplier({ correct: 0, counted: 2 })).toBe(1);
    expect(quizMultiplier({ correct: 0, counted: 1 })).toBe(1);
    expect(quizMultiplier({ correct: 0, counted: 0 })).toBe(1);
    expect(quizMultiplier(undefined)).toBe(1);
  });
  test("rejects counts that can't happen", () => {
    expect(() => quizMultiplier({ correct: 4, counted: 3 })).toThrow(RangeError);
    expect(() => quizMultiplier({ correct: -1, counted: 3 })).toThrow(RangeError);
  });
});

describe("quiz results and which assignments they multiply", () => {
  const question = (id: string, sourceId: string, rightChoice = 0): Question => ({
    id,
    topic: "t",
    sourceId,
    sourceSentence: "A.",
    question: `Q ${id}?`,
    choices: ["a", "b", "c", "d"],
    rightChoice,
    explanation: "A.",
  });
  const attemptOf = (
    questions: Question[],
    answers: (number | null)[],
    change: Partial<QuizAttempt> = {},
  ): QuizAttempt => ({
    flightId: "f",
    questions,
    answers,
    takenAt: "2026-12-20T20:00:00Z",
    skipped: false,
    ...change,
  });
  const courseOf = (q: Question) => (q.sourceId === "chem" ? "Chemistry" : "History");
  // Five Chemistry questions, four right: Q = 0.8, M_quiz = 1.075.
  const five = attemptOf(
    ["1", "2", "3", "4", "5"].map((id) => question(id, "chem")),
    [0, 0, 0, 0, 1],
  );
  const chemWork = (): ScoredWork[] => base().map((w) => ({ ...w, course: "Chemistry" }));

  test("counts correct and counted answers per course", () => {
    expect(quizResults(five, courseOf)).toEqual([{ course: "Chemistry", correct: 4, counted: 5 }]);
    const mixed = attemptOf(
      [question("1", "chem"), question("2", "hist"), question("3", "chem")],
      [0, 1, 0],
    );
    expect(quizResults(mixed, courseOf)).toEqual([
      { course: "Chemistry", correct: 2, counted: 2 },
      { course: "History", correct: 0, counted: 1 },
    ]);
  });
  test("multiplies tonight's scores in the quiz's course and leaves other courses at 1.0", () => {
    // Every assignment in Chemistry: 1192 * 1.075 = 1281.4.
    expect(
      scoreFlight(chemWork(), { attempt: five, courseOfQuestion: courseOf }).rating,
    ).toBeCloseTo(1281.4, 6);
    // Assignment 2 is History: ((1156 + 1192) * 1.075 + 1228) / 3 = 1250.7.
    const split = chemWork();
    split[2]!.course = "History";
    const result = scoreFlight(split, { attempt: five, courseOfQuestion: courseOf });
    expect(result.rating).toBeCloseTo((2348 * 1.075 + 1228) / 3, 6);
    expect(result.assignments[0]!.quiz).toBeCloseTo(1.075, 10);
    expect(result.assignments[2]!.quiz).toBe(1);
  });
  test("work with no course gets 1.0", () => {
    const result = scoreFlight(base(), { attempt: five, courseOfQuestion: courseOf });
    expect(result.rating).toBeCloseTo(1192);
  });
  test("a quiz with no course resolver cannot change a score", () => {
    expect(scoreFlight(chemWork(), { attempt: five }).rating).toBeCloseTo(1192);
  });
  test("a poor quiz scores the same as skipping it, streak included", () => {
    // Two right of five: Q 0.4, held to 1.0. Skipping gives 1.0 too.
    const poor = attemptOf(five.questions, [0, 0, 1, 1, 1]);
    const skipped = attemptOf(five.questions, Array(5).fill(null), {
      skipped: true,
      takenAt: undefined,
    });
    const scored = (attempt: QuizAttempt) =>
      scoreFlight(chemWork(), { attempt, courseOfQuestion: courseOf });
    expect(scored(poor)).toEqual(scored(skipped));
    expect(scored(poor).rating).toBeCloseTo(1192);
  });
  test("a quiz with three of five right keeps the streak of slow work", () => {
    const slow = chemWork().map((w) => ({ ...w, workMinutes: 3 * STARTER_5 }));
    const fair = attemptOf(five.questions, [0, 0, 0, 1, 1]);
    expect(streaks(slow)).toEqual([0, 0, 0]);
    expect(streaks(slow, { attempt: fair, courseOfQuestion: courseOf })).toEqual([1, 2, 3]);
  });
  test("a skipped, unfinished or empty attempt is unavailable", () => {
    expect(
      quizResults(attemptOf(five.questions, five.answers, { skipped: true }), courseOf),
    ).toEqual([]);
    expect(
      quizResults(attemptOf(five.questions, five.answers, { takenAt: undefined }), courseOf),
    ).toEqual([]);
    expect(quizResults(attemptOf([], []), courseOf)).toEqual([]);
    expect(quizResults(undefined, courseOf)).toEqual([]);
  });
  test("unanswered questions and questions of unknown courses are not counted", () => {
    const attempt = attemptOf(
      [question("1", "chem"), question("2", "chem"), question("3", "unknown")],
      [0, null, 0],
    );
    const known = (q: Question) => (q.sourceId === "unknown" ? undefined : "Chemistry");
    expect(quizResults(attempt, known)).toEqual([{ course: "Chemistry", correct: 1, counted: 1 }]);
  });
  test("fewer than 3 counted questions leave the score alone", () => {
    const short = attemptOf(five.questions.slice(0, 2), [0, 0]);
    expect(
      scoreFlight(chemWork(), { attempt: short, courseOfQuestion: courseOf }).rating,
    ).toBeCloseTo(1192);
  });

  describe("disputed questions are removed from both counts", () => {
    const assignments: Assignment[] = [
      {
        id: "chem-1",
        title: "Reading",
        course: "Chemistry",
        type: "reading",
        dueAt: "2026-12-21T12:00:00Z",
        instructions: "Read.",
        schoolStatus: "open",
        source: "own",
      },
    ];
    const sources: Source[] = [
      { id: "chem", assignmentId: "chem-1", kind: "assignment", text: "A." },
    ];
    const dispute = (attempt: QuizAttempt, ...ids: string[]) =>
      ids.reduce(
        (current, questionId) =>
          reportWrongEverywhere({
            attempt: current,
            questionId,
            topics: [],
            flights: [],
            sources,
            assignments,
          }).attempt,
        attempt,
      );
    // Three right and two wrong: Q 0.6, M_quiz 1.0.
    const threeOfFive = attemptOf(five.questions, [0, 0, 0, 1, 1]);
    const multiplier = (attempt: QuizAttempt) =>
      scoreFlight(chemWork(), { attempt, courseOfQuestion: courseOf }).assignments[0]!.quiz;
    test("disputing the missed questions raises Q", () => {
      expect(multiplier(threeOfFive)).toBeCloseTo(1.0);
      // Two wrong questions removed: 3 of 3, Q = 1, M_quiz 1.15.
      expect(multiplier(dispute(threeOfFive, "4", "5"))).toBeCloseTo(1.15);
      // One removed: 3 of 4, Q 0.75, M_quiz 0.775 + 0.28125 = 1.05625.
      expect(multiplier(dispute(threeOfFive, "4"))).toBeCloseTo(1.05625);
    });
    test("disputing a right answer lowers Q but not below 1.0", () => {
      // Four of five is 1.075. Without one of the right ones it's 3 of 4, 1.05625.
      const four = attemptOf(five.questions, [0, 0, 0, 0, 1]);
      expect(multiplier(four)).toBeCloseTo(1.075);
      expect(multiplier(dispute(four, "1"))).toBeCloseTo(1.05625);
      expect(multiplier(dispute(threeOfFive, "1"))).toBe(1);
    });
    test("disputing down to two counted questions makes the quiz unavailable", () => {
      // Two right of two would be 1.15 if so short a quiz counted.
      const poor = attemptOf(five.questions, [1, 1, 1, 0, 0]);
      expect(multiplier(dispute(poor, "1", "2", "3"))).toBe(1);
    });
  });
});
