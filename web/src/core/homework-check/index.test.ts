import { expect, test } from "bun:test";
import { checkWork, httpHomeworkChecker, readHomeworkAnswer, type CheckInput } from "./index.ts";

const work = [{ id: "a", title: "Titration reading", course: "Chemistry", instructions: "" }];

test("only the three answers count, and a no needs a reason", () => {
  expect(readHomeworkAnswer({ answer: "yes", assignmentId: "a", reason: "x" }, work)).toEqual({
    answer: "yes",
    assignmentId: "a",
  });
  expect(readHomeworkAnswer({ answer: "unsure" }, work)).toEqual({ answer: "unsure" });
  expect(readHomeworkAnswer({ answer: "yes", assignmentId: "other" }, work)).toEqual({
    answer: "yes",
  });
  expect(readHomeworkAnswer({ answer: "no", reason: " It's a\n<b>game</b>. " }, work)).toEqual({
    answer: "no",
    reason: "It's a b game /b .",
  });
  for (const bad of [
    null,
    "yes",
    {},
    { answer: "YES" },
    { answer: "maybe" },
    { answer: "no" },
    { answer: "no", reason: " " },
    { answer: "no", reason: "x".repeat(161) },
  ])
    expect(readHomeworkAnswer(bad, work)).toBeNull();
});

test("only tonight's work goes along, cut to size", () => {
  const long = { ...work[0]!, id: "b", title: "", instructions: "x".repeat(5000), dueAt: "never" };
  const sent = checkWork([...work, long, { ...long, id: "c" }], ["a", "b", undefined]);
  expect(sent.map((w) => w.id)).toEqual(["a", "b"]);
  expect(sent[1]).toEqual({
    id: "b",
    title: "Untitled work",
    course: "Chemistry",
    instructions: "x".repeat(600),
  });
});

test("a service that's down, over its limit or confused gives no answer", async () => {
  const input: CheckInput = { text: "A video", titles: [], work };
  const ask = (reply: () => Promise<Response>) =>
    httpHomeworkChecker(reply as unknown as typeof fetch, "/homework-check")(input);
  expect(await ask(async () => Response.json({ check: { answer: "unsure" } }))).toEqual({
    answer: "unsure",
  });
  expect(await ask(async () => new Response("", { status: 429 }))).toBeNull();
  expect(await ask(async () => Response.json(null))).toBeNull();
  expect(await ask(async () => Promise.reject(new Error("offline")))).toBeNull();
});
