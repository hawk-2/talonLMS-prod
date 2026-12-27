import { describe, expect, test } from "bun:test";
import {
  addFiles,
  FILE_CHARS,
  UNREAD,
  filesWaiting,
  joinLines,
  officeText,
  shareSpace,
  withFiles,
} from "./index.ts";
import { chooseSource, makeQuiz } from "../learning/index.ts";
import { finishWork, importHomework } from "../live/index.ts";
import { fixedEstimate, talonNumber, thinInstructions } from "../estimates/index.ts";
import { emptyState, readState, serializeState, type Assignment } from "../records/index.ts";

const NONE = "No instructions were posted.";
const work = (over: Partial<Assignment> = {}): Assignment => ({
  id: "corvus:1",
  title: "Limits",
  course: "Calculus",
  type: "Homework",
  dueAt: "2026-12-23T13:00:00Z",
  instructions: NONE,
  schoolStatus: "open",
  source: "school",
  ...over,
});
const now = new Date("2026-12-22T20:00:00Z");

describe("attached files", () => {
  test("a file's words follow the teacher's own, with its real length", () => {
    const text = withFiles(
      work({
        instructions: "Do the odd ones.",
        files: [{ name: "limits.pdf", pages: 2, words: 3, text: "1. Find x." }],
      }),
      NONE,
    ).instructions;
    expect(text).toBe(
      "Do the odd ones.\n\nAttached file: limits.pdf (2 pages, 3 words)\n1. Find x.",
    );
    expect(withFiles(work(), NONE).instructions).toBe(NONE);
    expect(withFiles(work({ files: [] }), NONE).instructions).toBe(NONE);
  });
  test("an unread file is said to be unread, and widens the range", () => {
    const read = withFiles(
      work({
        instructions:
          "Finish the whole packet that we started together in class on Monday morning.",
        files: [{ name: "packet.pdf", pages: 9, unreadable: true }],
      }),
      NONE,
    );
    expect(read.instructions).toContain(`packet.pdf (9 pages). ${UNREAD}`);
    expect(thinInstructions(read.instructions)).toBe(true);
    const rating = { complexity: 4, volume: 5, reason: "The packet's length isn't known." };
    expect(talonNumber(read, rating, emptyState()).rangeNote).toContain("couldn't read");
    expect(fixedEstimate(read).thin).toBe(true);
  });
  test("a long first file leaves room for the others", () => {
    const [a, b] = shareSpace([
      { name: "a", text: "x".repeat(50_000) },
      { name: "b", text: "short" },
    ]);
    expect(a!.text!.length).toBe(FILE_CHARS / 2);
    expect(b!.text).toBe("short");
  });
  test("only a file that was never tried, or lost its connection, is waiting", () => {
    expect(filesWaiting(work())).toBe(true);
    expect(filesWaiting(work({ files: [] }))).toBe(false);
    expect(filesWaiting(work({ files: [{ name: "a" }] }))).toBe(true);
    expect(
      filesWaiting(
        work({
          files: [
            { name: "a", unreadable: true },
            { name: "b", text: "x" },
          ],
        }),
      ),
    ).toBe(false);
  });
  test("a file the student adds stands in for the teacher's unread copy, and stays", () => {
    const teacher = [{ name: "Cell notes" }, { name: "Lab.pdf", text: "Wear goggles." }];
    const notes = { name: "cell notes (1).docx", text: "Two kinds of cell.", added: true };
    const files = addFiles(teacher, [notes]);
    expect(files).toEqual([notes, teacher[1]!]);
    expect(filesWaiting(work({ files }))).toBe(false);
    // One Talon already read isn't replaced, and adding the same file twice keeps the newer one.
    const lab = { name: "Lab.pdf", text: "My answers.", added: true };
    expect(addFiles(teacher, [lab])).toHaveLength(3);
    expect(addFiles([lab], [{ ...lab, text: "Better scan." }])).toEqual([
      { ...lab, text: "Better scan." },
    ]);
    // The teacher's own page still has to be read when only the student's files are there.
    expect(filesWaiting(work({ files: [notes] }))).toBe(true);
    const state = { ...emptyState(), assignments: [work({ files })] };
    expect(readState(JSON.parse(serializeState(state))).assignments[0]!.files).toEqual(files);
  });
  test("a scan that was read partway says how far", () => {
    const file = {
      name: "ch4.pdf",
      pages: 30,
      words: 4,
      read: 6,
      text: "Pirates took many ships.",
    };
    expect(withFiles(work({ files: [file] }), NONE).instructions).toEndWith(
      "[Only the first 6 pages could be read.]",
    );
  });
  test("broken lines become sentences and numbered items stay apart", () => {
    expect(
      joinLines([
        "An acid gives away a pro-",
        "ton when it reacts",
        "with a base.",
        "1. Name one",
        "(b) Why?",
      ]),
    ).toBe("An acid gives away a proton when it reacts with a base.\n1. Name one\n(b) Why?");
  });
  test("Word and PowerPoint text keeps its paragraphs", () => {
    expect(
      officeText(
        "<w:p><w:r><w:t>Salt &amp; ice &#x2013; 5</w:t></w:r></w:p><w:p/><w:p><w:t>Next</w:t><w:tab/><w:t>one</w:t></w:p>",
      ),
    ).toBe("Salt & ice – 5\nNext one");
  });
  test("files survive a save and a refresh, then go once the work is old or finished", () => {
    const files = [{ name: "limits.pdf", pages: 2, words: 3, text: "1. Find x." }];
    const state = { ...emptyState(), assignments: [work({ files })] };
    expect(readState(JSON.parse(serializeState(state))).assignments[0]!.files).toEqual(files);
    const school = (date: string) => ({
      sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
      assignments: [
        {
          id: "corvus:1",
          title: "Limits",
          course: "Calculus",
          status: "open" as const,
          due: { date },
        },
      ],
      announcements: [],
    });
    const at = (local: string) => new Date(`${local}:00Z`).toISOString();
    expect(
      importHomework(state, school("2026-12-23"), now, at).state.assignments[0]!.files,
    ).toEqual(files);
    expect(
      importHomework(state, school("2026-12-01"), now, at).state.assignments[0]!.files,
    ).toBeUndefined();
    expect(finishWork(state, "corvus:1", now).finishedWork[0]!.assignment!.files).toBeUndefined();
    expect(state.assignments[0]!.files).toEqual(files);
  });
});

describe("quizzes on attached files", () => {
  const FACT = "An enzyme lowers the energy that a chemical reaction needs to begin.";
  const reading = `${FACT} ${"Each enzyme fits one kind of molecule, much as a key fits a lock. ".repeat(14)}\nWhat does pepsin break down?`;
  const files = [{ name: "enzymes.pdf", pages: 2, words: 200, text: reading }];
  const assignment = work({ title: "Enzymes reading", files });

  test("a reading teaches, but an essay's attachment and a sheet of problems don't", () => {
    expect(chooseSource(assignment, [])?.text).toBe(reading);
    expect(chooseSource({ ...assignment, title: "Enzymes essay" }, [])).toBeUndefined();
    const sheet = "Solve for x and show every step of your work. ".repeat(40);
    expect(chooseSource(work({ files: [{ name: "a.pdf", text: sheet }] }), [])).toBeUndefined();
  });
  test("the file is the source, and its own questions aren't given away", async () => {
    const block = {
      id: "b",
      kind: "homework" as const,
      assignmentId: "corvus:1",
      start: "",
      end: "",
      locked: false,
      state: "done" as const,
    };
    const flight = { roundId: "r", stopTime: "2026-12-22T19:00:00Z", blocks: [block], breaks: [] };
    const question = (id: string, text: string) => ({
      id,
      topic: "enzymes",
      sourceSentence: FACT,
      sourceId: "file:corvus:1:0",
      question: text,
      choices: ["Activation energy", "Mass", "Color", "Volume"],
      rightChoice: 0,
      explanation: "It says so.",
    });
    const offer = await makeQuiz(
      {
        flight,
        assignments: [assignment],
        sources: [],
        sampleQuestions: [],
        finishedAssignmentIds: ["corvus:1"],
      },
      async (input) => {
        expect(input.source.text).toBe(reading);
        expect(input.avoid).toContain("What does pepsin break down?");
        expect(input.assignment.files).toBeUndefined();
        return [
          question("1", "What does pepsin break down?"),
          question("2", "Which quantity is reduced by enzymes?"),
        ];
      },
      { now: () => now } as never,
    );
    expect(offer.questions.map((q) => q.id)).toEqual(["2"]);
  });
});
