// What Talon AI answered for the made-up homework on December 25, 2026, saved word for word. Mock
// data shows these replies when Talon AI is turned off there, and whenever the model doesn't answer.
import type { Rater, Rating } from "../core/estimates/index.ts";
import type { WrittenReport } from "../core/records/index.ts";
import { sampleState } from "./index.ts";

const RATINGS: Record<string, Rating> = {
  "chem-reading": {
    complexity: 3,
    volume: 3,
    reason:
      "A short four-paragraph reading on titration with no questions attached, about 25 minutes of careful reading.",
  },
  "history-reading": {
    complexity: 2,
    volume: 2,
    reason:
      "The assignment is only a short invented reading passage about 'The Marrowick river fees' with no questions or written response attached, so it requires just a careful read of a few paragraphs.",
  },
  algebra: {
    complexity: 5,
    volume: 5,
    reason:
      "Solving six quadratic equations with shown steps, checking two solutions by substitution, and explaining the chosen method amounts to a moderate practice set of about 40 minutes.",
  },
  literature: {
    complexity: 4,
    volume: 4,
    reason:
      "A short written response analyzing how a scene's setting shapes a character's decision, with two supporting details, is a modest one-paragraph analysis task.",
  },
  spanish: {
    complexity: 3,
    volume: 3,
    reason:
      "Writing eight past-tense sentences with at least three verbs, a time expression, and a feeling sentence is a short, moderately simple Spanish writing task.",
  },
};

/** The saved rating for a sample assignment, and nothing for any other work. */
export const sampleRater: Rater = async ({ title, instructions }) => {
  const work = sampleState().assignments.find(
    (a) => a.title === title && a.instructions === instructions,
  );
  return (work && RATINGS[work.id]) ?? null;
};

/** Whether a rating's reason is one of the saved ones. */
export const isSavedReason = (reason: string) =>
  Object.values(RATINGS).some((rating) => rating.reason === reason);

/** The report on the sample evening. `facts` names that evening, so it never shows on another one. */
export const SAMPLE_REPORT: WrittenReport = {
  facts: "1okx1976by7nt",
  times: 1,
  summary:
    "You planned 140 minutes across 5 assignments and worked 155, finishing all 5. Quadratic methods went 15 minutes over its plan, and there was 1 unplanned break of 10 minutes during The Marrowick river fees.",
  worked:
    "Titration reading finished in its planned 30 minutes and the quiz on titration got 2 of 3 correct.",
  today: [
    "Review titration reading for 10 minutes, since the quiz on titration was 2 of 3 correct.",
    "Rework 3 problems from Quadratic methods, which took 45 minutes instead of the planned 30.",
    "Reread The Marrowick river fees for 10 minutes, the same length as the unplanned break.",
  ],
};
