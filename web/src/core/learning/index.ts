import type { Clock } from "../clock/index.ts";
import type {
  Assignment,
  Block,
  Flight,
  Question,
  QuizAttempt,
  Source,
  State,
  Topic,
} from "../records/index.ts";
import { aboutTheTask, isDirection, pageCanTeach, studyText } from "./quizzable.ts";

export const REVIEW_RULES = Object.freeze({
  missedDays: 1,
  missedMinutes: 10,
  repeatedMinutes: 20,
  rightDays: 3,
  rightMinutes: 10,
});
export const MIN_WORDS = 150;
const words = (s: string) => s.trim().match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
export const wordsShort = (text: string) => Math.max(0, MIN_WORDS - words(text));
export const enoughText = (text: string) => words(text) >= MIN_WORDS;

/**
 * Sources are tried individually, in priority order; short unrelated texts are never combined.
 * The assignment's page counts only when enough of it is study text. Notes always count.
 */
export function chooseSource(assignment: Assignment, sources: Source[]): Source | undefined {
  // A reading or notes the teacher attached come ahead of the page they're attached to.
  const attached = (assignment.files ?? []).flatMap((file, i): Source[] =>
    file.text
      ? [
          {
            id: `file:${assignment.id}:${i}`,
            assignmentId: assignment.id,
            kind: "assignment",
            text: file.text,
          },
        ]
      : [],
  );
  const own: Source = {
    id: `assignment:${assignment.id}`,
    assignmentId: assignment.id,
    kind: "assignment",
    text: assignment.instructions,
  };
  const matching = sources.filter((s) => s.assignmentId === assignment.id);
  return [
    ...matching.filter((s) => s.kind === "assignment"),
    ...attached,
    own,
    ...matching.filter((s) => s.kind === "pasted"),
    ...matching.filter((s) => s.kind === "wikipedia" && !!s.link && !!s.credit),
  ].find((s) =>
    s.kind === "assignment"
      ? pageCanTeach(assignment) && enoughText(studyText(s.text))
      : enoughText(s.text),
  );
}

/** Conservative extraction of explicit questions from the assignment. */
export function assignmentQuestions(instructions: string): string[] {
  return (instructions.match(/[^\n.!?]*\?/g) ?? []).map((s) => s.trim()).filter(Boolean);
}
export function assignmentTasks(instructions: string): string[] {
  return (instructions.match(/[^\n.!?]+[.!?]?/g) ?? []).map((s) => s.trim()).filter(Boolean);
}
const normalized = (s: string) =>
  s
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const STOP_WORDS = new Set(
  "a an and are as at be by do does for from how in is it of on or that the their these this to was were what when where which who why with your".split(
    " ",
  ),
);
const contentWords = (s: string) =>
  new Set(
    normalized(s)
      .split(" ")
      .filter((w) => w && !STOP_WORDS.has(w)),
  );
export const QUESTION_OVERLAP_THRESHOLD = 0.7;
function overlapsTask(question: string, task: string): boolean {
  if (normalized(question) === normalized(task)) return true;
  const a = contentWords(question),
    b = contentWords(task);
  const shared = [...a].filter((word) => b.has(word)).length;
  return shared >= 2 && shared / new Set([...a, ...b]).size >= QUESTION_OVERLAP_THRESHOLD;
}
/** Recognize explicitly labeled answers; unlabelled or implied answers cannot be inferred reliably. */
export function expectedAnswers(instructions: string): string[] {
  return [
    ...instructions.matchAll(
      /\b(?:expected|correct|right)?\s*answer\s*(?::|=|\bis\b)\s*([^\n.!?;()]+)/giu,
    ),
  ]
    .map((match) => normalized(match[1] ?? ""))
    .filter(Boolean);
}
export function validQuestion(
  value: unknown,
  source: Source,
  avoid: string[] = [],
  assignmentText = "",
): value is Question {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const q = value as Record<string, unknown>;
  const nonempty = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
  if (![q.id, q.topic, q.sourceSentence, q.sourceId, q.question, q.explanation].every(nonempty))
    return false;
  if (q.sourceId !== source.id || !source.text.includes(q.sourceSentence as string)) return false;
  if (isDirection(q.sourceSentence as string) || aboutTheTask(q.question as string)) return false;
  if (
    !Array.isArray(q.choices) ||
    q.choices.length !== 4 ||
    !q.choices.every(nonempty) ||
    new Set(q.choices.map(normalized)).size !== 4
  )
    return false;
  if ("rightChoices" in q || "answers" in q || "correctChoices" in q) return false;
  if (
    !Number.isInteger(q.rightChoice) ||
    (q.rightChoice as number) < 0 ||
    (q.rightChoice as number) > 3
  )
    return false;
  if (
    [...avoid, ...assignmentTasks(assignmentText)].some((a) =>
      overlapsTask(q.question as string, a),
    )
  )
    return false;
  const right = normalized(q.choices[q.rightChoice as number]);
  return !expectedAnswers(assignmentText).some((answer) => ` ${right} `.includes(` ${answer} `));
}

export interface QuizInput {
  flight: Flight;
  assignments: Assignment[];
  sources: Source[];
  sampleQuestions: Question[];
  finishedAssignmentIds: string[];
}
export type GenerateQuestions = (input: {
  assignment: Assignment;
  source: Source;
  avoid: string[];
  count: number;
  previous: Question[];
}) => Promise<unknown[]>;
/** Finds an article on what an assignment covers, or null when there isn't a clear one. */
export type FindArticle = (
  assignment: Pick<Assignment, "id" | "title" | "course" | "type" | "instructions">,
) => Promise<Source | null>;
const ARTICLE = "https://en.wikipedia.org/wiki/";

/** Asks a Talon server for the article. Any failure counts as not finding one. */
export function httpArticle(send: typeof fetch, url: string): FindArticle {
  return async ({ id, title, course, type, instructions }) => {
    try {
      const response = await send(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // The server reads no further than this.
        body: JSON.stringify({
          id,
          title,
          course,
          type,
          instructions: instructions.slice(0, 4000),
        }),
        // Wikipedia can ask the server to wait up to a minute first.
        signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) return null;
      const { source: s } = (await response.json()) as { source?: Partial<Source> | null };
      return s?.kind === "wikipedia" &&
        s.assignmentId === id &&
        typeof s.id === "string" &&
        typeof s.text === "string" &&
        typeof s.credit === "string" &&
        typeof s.link === "string" &&
        s.link.startsWith(ARTICLE)
        ? (s as Source)
        : null;
    } catch {
      return null;
    }
  };
}
/** Whether to look up an article: only for class subjects, and never for an essay or a project. */
export const needsArticle = (assignment: Assignment, sources: Source[]) =>
  pageCanTeach(assignment) && !chooseSource(assignment, sources);
export interface QuizOffer {
  questions: Question[];
  sources: Source[];
  notEnough: string[];
}
/** Call only after the Flight ends; only explicitly finished work can enter the offer. */
export async function makeQuiz(
  input: QuizInput,
  generate: GenerateQuestions,
  clock: Clock,
): Promise<QuizOffer> {
  if (clock.now().getTime() < Date.parse(input.flight.stopTime))
    throw new RangeError("Flight has not ended");
  const result: QuizOffer = { questions: [], sources: [], notEnough: [] };
  const eligible = new Set(
    input.flight.blocks
      .filter(
        (b) =>
          b.kind === "homework" &&
          b.state === "done" &&
          b.assignmentId &&
          input.finishedAssignmentIds.includes(b.assignmentId),
      )
      .map((b) => b.assignmentId),
  );
  for (const { files = [], ...assignment } of input.assignments.filter((a) => eligible.has(a.id))) {
    const source = chooseSource({ ...assignment, files }, input.sources);
    if (!source) {
      result.notEnough.push(assignment.id);
      continue;
    }
    result.sources.push(source);
    const count = Math.min(3, 8 - result.questions.length);
    if (!count) continue;
    // The work an attached file asks for is the student's to do, like the work on the page.
    const given = files.map((file) => file.text ?? "").join("\n");
    const avoid = [
      ...assignmentQuestions(assignment.instructions),
      ...assignmentQuestions(given),
      ...assignmentTasks(given).filter(isDirection),
    ];
    const answers = `${assignment.instructions}\n${expectedAnswers(given)
      .map((answer) => `Answer: ${answer}.`)
      .join("\n")}`;
    const accepted: Question[] = [];
    for (let attempt = 0; attempt < 2 && accepted.length < count; attempt++) {
      let candidates: unknown[] = [];
      try {
        const response = await generate({
          assignment,
          source,
          avoid,
          count: count - accepted.length,
          previous: [...accepted],
        });
        if (Array.isArray(response)) candidates = response;
      } catch {
        /* An unavailable generator leaves the offer usable. */
      }
      for (const candidate of candidates)
        if (
          accepted.length < count &&
          validQuestion(candidate, source, avoid, answers) &&
          ![...result.questions, ...accepted].some(
            (q) =>
              q.id === candidate.id || normalized(q.question) === normalized(candidate.question),
          )
        )
          accepted.push(candidate);
    }
    if (!accepted.length && assignment.source === "sample") {
      for (const q of input.sampleQuestions)
        if (
          accepted.length < count &&
          validQuestion(q, source, avoid, assignment.instructions) &&
          !result.questions.some((p) => p.id === q.id)
        )
          accepted.push(structuredClone(q));
    }
    result.questions.push(...accepted);
  }
  return result;
}

export function skipQuiz(flightId: string, clock: Clock, questions: Question[] = []): QuizAttempt {
  return {
    flightId,
    questions: structuredClone(questions),
    answers: questions.map(() => null),
    skipped: true,
    takenAt: clock.now().toISOString(),
  };
}
export function startQuiz(flightId: string, questions: Question[]): QuizAttempt {
  return {
    flightId,
    questions: structuredClone(questions),
    answers: questions.map(() => null),
    skipped: false,
  };
}
export function answerQuiz(
  attempt: QuizAttempt,
  index: number,
  answer: number,
  clock: Clock,
): QuizAttempt {
  if (
    attempt.skipped ||
    attempt.takenAt ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= attempt.questions.length ||
    !Number.isInteger(answer) ||
    answer < 0 ||
    answer > 3
  )
    throw new RangeError("Invalid answer");
  const next = structuredClone(attempt);
  next.answers[index] = answer;
  if (next.answers.every((a) => a !== null)) next.takenAt = clock.now().toISOString();
  return next;
}
export function results(attempt: QuizAttempt) {
  if (
    attempt.skipped ||
    !attempt.takenAt ||
    !attempt.questions.length ||
    attempt.answers.length !== attempt.questions.length ||
    attempt.answers.some((a) => a === null)
  )
    return undefined;
  return attempt.questions.map((question, i) => ({
    question,
    answer: attempt.answers[i]!,
    correct: attempt.answers[i] === question.rightChoice,
  }));
}
function removeQuestion(attempt: QuizAttempt, questionId: string): QuizAttempt {
  const next = structuredClone(attempt);
  const i = next.questions.findIndex((q) => q.id === questionId);
  if (i >= 0) {
    next.questions.splice(i, 1);
    next.answers.splice(i, 1);
  }
  return next;
}
type TrackedResult = Topic["history"][number] & { learningFlightId?: string };
type TrackedBlock = Block & { learningReviewCourse?: string; learningReviewTopic?: string };

/** Apply a dispute to the attempt, its recorded history and generated review blocks. */
export function reportWrongEverywhere(input: {
  attempt: QuizAttempt;
  questionId: string;
  topics: Topic[];
  flights: Flight[];
  sources: Source[];
  assignments: Assignment[];
}): { attempt: QuizAttempt; topics: Topic[]; flights: Flight[] } {
  const { attempt, questionId, sources, assignments } = input;
  const question = attempt.questions.find((q) => q.id === questionId);
  const next = {
    attempt: removeQuestion(attempt, questionId),
    topics: structuredClone(input.topics),
    flights: structuredClone(input.flights),
  };
  if (!question || !attempt.takenAt || attempt.skipped) return next;
  const source = sources.find((s) => s.id === question.sourceId);
  const course = assignments.find((a) => a.id === source?.assignmentId)?.course;
  if (!course) throw new Error("Cannot identify the question's course");
  const topic = next.topics.find((t) => t.course === course && t.name === question.topic);
  if (!topic) return next;
  let index = topic.history.findIndex(
    (entry) =>
      (entry as TrackedResult).learningFlightId === attempt.flightId &&
      entry.askedAt === attempt.takenAt,
  );
  if (index < 0) {
    const legacy = topic.history
      .map((entry, i) => ({ entry, i }))
      .filter(
        ({ entry }) =>
          !(entry as TrackedResult).learningFlightId && entry.askedAt === attempt.takenAt,
      );
    if (legacy.length === 1) index = legacy[0]!.i;
  }
  if (index < 0) {
    if (!topic.history.some((entry) => entry.askedAt === attempt.takenAt)) return next;
    throw new Error("Cannot identify the recorded topic result");
  }
  const remaining =
    results(next.attempt)?.filter((r) => {
      const source = sources.find((s) => s.id === r.question.sourceId);
      return (
        r.question.topic === question.topic &&
        assignments.find((a) => a.id === source?.assignmentId)?.course === course
      );
    }) ?? [];
  if (remaining.length)
    topic.history[index] = { ...topic.history[index]!, correct: remaining.every((r) => r.correct) };
  else topic.history.splice(index, 1);
  if (!topic.history.length) next.topics = next.topics.filter((t) => t !== topic);
  const unambiguousTopic = input.topics.filter((t) => t.name === question.topic).length === 1;
  for (const flight of next.flights) {
    flight.blocks = flight.blocks.filter((block) => {
      const tracked = block as TrackedBlock;
      const linked =
        tracked.learningReviewCourse === course && tracked.learningReviewTopic === question.topic;
      const legacy =
        !tracked.learningReviewCourse &&
        !tracked.learningReviewTopic &&
        unambiguousTopic &&
        block.topic === question.topic;
      return !(block.kind === "review" && (linked || legacy));
    });
  }
  return next;
}
export function learningCredit(attempt: QuizAttempt): number | undefined {
  if (!attempt.questions.length) return undefined;
  if (attempt.skipped) return 0;
  const completed = results(attempt);
  if (!completed) return undefined;
  // A topic contributes once even when several questions ask about it.
  const byTopic = new Map<string, boolean>();
  for (const r of completed)
    byTopic.set(r.question.topic, (byTopic.get(r.question.topic) ?? true) && r.correct);
  return (
    [...byTopic.values()].reduce((sum, correct) => sum + (correct ? 1 : 0.5), 0) / byTopic.size
  );
}
export function recordResults(
  topics: Topic[],
  attempt: QuizAttempt,
  sources: Source[],
  assignments: Assignment[],
): Topic[] {
  const completed = results(attempt);
  if (!completed || !attempt.takenAt) return structuredClone(topics);
  const next = structuredClone(topics);
  const grouped = new Map<string, { course: string; name: string; correct: boolean }>();
  for (const r of completed) {
    const source = sources.find((s) => s.id === r.question.sourceId);
    const assignment = assignments.find((a) => a.id === source?.assignmentId);
    if (!assignment) continue;
    const key = JSON.stringify([assignment.course, r.question.topic]);
    const previous = grouped.get(key);
    grouped.set(key, {
      course: assignment.course,
      name: r.question.topic,
      correct: (previous?.correct ?? true) && r.correct,
    });
  }
  for (const item of grouped.values()) {
    let topic = next.find((t) => t.course === item.course && t.name === item.name);
    if (!topic) {
      topic = { course: item.course, name: item.name, history: [] };
      next.push(topic);
    }
    const entry: TrackedResult = {
      askedAt: attempt.takenAt,
      correct: item.correct,
      learningFlightId: attempt.flightId,
    };
    topic.history.push(entry);
  }
  return next;
}
export function weakTopics(topics: Topic[], hard: readonly string[] = []): Topic[] {
  return topics
    .filter((t) => t.history.length > 0 && !t.history.at(-1)!.correct)
    .slice()
    .sort((a, b) => Number(hard.includes(b.course)) - Number(hard.includes(a.course)));
}
/** Whether a question came from directions. Quizzes made by earlier versions of Talon had some. */
function asksAboutTask(
  q: Question,
  state: Pick<State, "sources"> & Parameters<typeof knownWork>[0],
) {
  if (isDirection(q.sourceSentence) || aboutTheTask(q.question)) return true;
  const source = state.sources.find((s) => s.id === q.sourceId);
  const work = knownWork(state).find((a) => a.id === source?.assignmentId);
  return source?.kind === "assignment" && !!work && !pageCanTeach(work);
}
/** Leaves out topics that were only ever asked about through an assignment's directions. */
export function studyTopics(
  state: Pick<State, "quizAttempts" | "sources" | "assignments" | "finishedWork" | "topics">,
): Topic[] {
  const work = knownWork(state);
  const asked = state.quizAttempts.flatMap((a) => (a.skipped ? [] : a.questions));
  return state.topics.filter((topic) => {
    const mine = asked.filter((q) => {
      const id = state.sources.find((s) => s.id === q.sourceId)?.assignmentId;
      return q.topic === topic.name && work.find((a) => a.id === id)?.course === topic.course;
    });
    return !mine.length || mine.some((q) => !asksAboutTask(q, state));
  });
}
/** Every question the student has answered for a class, with the topics they missed last first. */
export function practiceFor(
  state: Pick<State, "quizAttempts" | "sources" | "assignments" | "finishedWork" | "topics">,
  course: string,
): Question[] {
  const work = knownWork(state);
  const missed = new Set(
    weakTopics(state.topics)
      .filter((t) => t.course === course)
      .map((t) => t.name),
  );
  const asked = new Map<string, Question>();
  for (const attempt of state.quizAttempts)
    for (const q of results(attempt) ? attempt.questions : []) {
      const source = state.sources.find((s) => s.id === q.sourceId);
      if (
        work.find((a) => a.id === source?.assignmentId)?.course === course &&
        !asksAboutTask(q, state)
      )
        asked.set(q.id, q);
    }
  return [...asked.values()].sort(
    (a, b) => Number(missed.has(b.topic)) - Number(missed.has(a.topic)),
  );
}
/** Assignments still listed, and the ones kept only with the finished work. */
export const knownWork = ({
  assignments,
  finishedWork,
}: Pick<State, "assignments" | "finishedWork">): Assignment[] => [
  ...assignments,
  ...finishedWork.flatMap((w) => w.assignment ?? []),
];
export interface Review {
  topic: Topic;
  dueAt: string;
  minutes: number;
  askTeacher: boolean;
  instruction: string;
}
export function reviewFor(topic: Topic): Review | undefined {
  const last = topic.history.at(-1);
  if (!last) return undefined;
  if (last.correct && topic.history.at(-2)?.correct) return undefined;
  const repeated = !last.correct && topic.history.length > 1 && !topic.history.at(-2)!.correct;
  const due = new Date(last.askedAt);
  due.setDate(due.getDate() + (last.correct ? REVIEW_RULES.rightDays : REVIEW_RULES.missedDays));
  return {
    topic,
    dueAt: due.toISOString(),
    minutes: last.correct
      ? REVIEW_RULES.rightMinutes
      : repeated
        ? REVIEW_RULES.repeatedMinutes
        : REVIEW_RULES.missedMinutes,
    askTeacher: repeated,
    instruction: `Explain ${topic.name} from memory, then check your answer.`,
  };
}
export function dueReviews(topics: Topic[], clock: Clock, hard: readonly string[] = []): Review[] {
  const reviews = topics
    .map(reviewFor)
    .filter((r): r is Review => !!r && Date.parse(r.dueAt) <= clock.now().getTime());
  reviews.sort(
    (a, b) =>
      Number(hard.includes(b.topic.course)) - Number(hard.includes(a.topic.course)) ||
      Date.parse(a.dueAt) - Date.parse(b.dueAt),
  );
  const courses = new Set<string>();
  return reviews
    .filter((r) => {
      if (courses.has(r.topic.course)) return false;
      courses.add(r.topic.course);
      return true;
    })
    .slice(0, 2);
}
export function reviewBlock(review: Review, id: string, start: string): Block {
  const at = Date.parse(start);
  if (!Number.isFinite(at)) throw new RangeError("Invalid start");
  const block: TrackedBlock = {
    id,
    kind: "review",
    topic: review.topic.name,
    start,
    end: new Date(at + review.minutes * 60_000).toISOString(),
    locked: false,
    state: "planned",
    learningReviewCourse: review.topic.course,
    learningReviewTopic: review.topic.name,
  };
  return block;
}
export function differentReviewQuestion(
  topic: Topic,
  candidates: Question[],
  lastQuestionId?: string,
): Question | undefined {
  return candidates.find((q) => q.topic === topic.name && q.id !== lastQuestionId);
}
