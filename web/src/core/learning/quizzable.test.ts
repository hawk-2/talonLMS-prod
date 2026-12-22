import { describe, expect, test } from "bun:test";
import { sampleState } from "../../sample/index.ts";
import type { Assignment, Source } from "../records/index.ts";
import { chooseSource, enoughText, validQuestion } from "./index.ts";
import { isDirection, studyText } from "./quizzable.ts";

const sample = sampleState("planning");
const reading = sample.assignments[0]!;
const ESSAY = `Write a five-paragraph essay about how Fitzgerald uses color in The Great Gatsby. Your essay should open with a clear thesis that names the color and explains its effect. Each body paragraph must include two quotations from the novel, and you should explain how each one supports your argument. Choose colors that change meaning as the story goes on, and avoid summarizing the plot.
Use MLA format, 12-point font and double spacing. Include a works cited page with the edition we read in class. The final draft is due on Friday at the start of class, and late work loses ten points a day. Submit it on Google Classroom before you come to class.
Before you turn it in, trade drafts with a partner and complete the peer review sheet. Check that every quotation has a page number. Make sure your conclusion does more than repeat your thesis. You will be graded with the rubric on the back, which covers thesis, evidence, organization and grammar. Remember to proofread your work out loud, since that is the fastest way to catch missing words and sentences that run on too long.`;
const as = (a: Partial<Assignment>): Assignment => ({ ...reading, source: "school", ...a });

describe("what can be quizzed", () => {
  test("essay directions never are, whatever the essay is called", () => {
    expect(enoughText(ESSAY)).toBe(true);
    for (const title of ["Gatsby essay", "Gatsby", "English homework"])
      expect(
        chooseSource(as({ title, type: "Homework", instructions: ESSAY }), []),
      ).toBeUndefined();
    // A copy saved by an earlier quiz doesn't bring it back.
    const old: Source = { id: "o", assignmentId: reading.id, kind: "assignment", text: ESSAY };
    const essay = as({ title: "Gatsby", type: "Homework", instructions: ESSAY });
    expect(chooseSource(essay, [old])).toBeUndefined();
  });
  test("a reading on the page is, even with directions around it", () => {
    const page = `Read the passage and take notes. ${reading.instructions} Submit your notes by Friday.`;
    const found = chooseSource(
      as({ title: "Titration", type: "Homework", instructions: page }),
      [],
    );
    expect(found?.kind).toBe("assignment");
    expect(studyText(page)).not.toMatch(/take notes|Submit/);
  });
  test("both sample readings still are", () => {
    for (const a of sample.assignments.slice(0, 2)) expect(chooseSource(a, [])).toBeDefined();
  });
  test("the student's own notes are, even for an essay", () => {
    const notes: Source = {
      id: "n",
      assignmentId: reading.id,
      kind: "pasted",
      text: reading.instructions,
    };
    expect(chooseSource(as({ title: "Gatsby essay", instructions: ESSAY }), [notes])).toBe(notes);
  });
  test("facts aren't mistaken for directions", () => {
    for (const fact of [
      "The boiling point of water falls as altitude rises.",
      "Many banks failed due to a loss of confidence.",
      "Paper money replaced coins in most colonies.",
    ])
      expect(isDirection(fact)).toBe(false);
  });
  test("a question about the assignment is refused, whatever the source", () => {
    const good = sample.questions[0]!;
    const source = sample.sources.find((s) => s.id === good.sourceId)!;
    expect(validQuestion(good, source)).toBe(true);
    for (const question of [
      "How many quotations must each body paragraph of your essay include?",
      "What should the final draft include?",
      "When is the assignment due?",
    ])
      expect(validQuestion({ ...good, question }, source)).toBe(false);
    const told = { ...source, text: `${source.text} Choose colors that change meaning.` };
    const sourceSentence = "Choose colors that change meaning.";
    expect(validQuestion({ ...good, sourceSentence }, told)).toBe(false);
  });
});
