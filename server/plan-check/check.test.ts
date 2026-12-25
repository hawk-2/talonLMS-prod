import { expect, test } from "bun:test";
import type { PlanFacts } from "../../web/src/core/plan-check/index.ts";
import { createPlanChecker, planCheckMessages } from "./check.ts";
import { planCheckRoute, readPlanCheckRequest } from "./server.ts";

const facts: PlanFacts = {
  day: "2026-12-20",
  blocks: [
    {
      id: "b1",
      title: "Titration reading",
      course: "Chemistry",
      start: 960,
      end: 990,
      due: "2026-12-21T09:00",
      level: "easy",
    },
    { id: "b2", title: "Quadratic methods", course: "Mathematics", start: 1000, end: 1040 },
  ],
  events: [{ start: 1050, end: 1080 }],
  warnings: ["hard-run"],
};
const good = { works: { blocks: ["b1"], text: "This starts early." }, risks: [] };
const order = { works: { blocks: ["b1"], text: "Move this later." }, risks: [] };

test("the model gets the plan with times it can copy", () => {
  const data = JSON.parse(planCheckMessages(facts)[1]!.content);
  expect(data.evening).toBe("Sunday");
  expect(data.blocks[0]).toEqual({
    id: "b1",
    title: "Titration reading",
    course: "Chemistry",
    start: "4:00 PM",
    end: "4:30 PM",
    minutes: 30,
    level: "easy",
    due: "Monday 9 AM",
  });
  expect(data.blocks[1].restBefore).toBe(10);
  expect(data.busy).toEqual([{ start: "5:30 PM", end: "6:00 PM" }]);
  expect(data.alreadyWarned).toEqual(["hard work back to back"]);
});

test("a reply that breaks a rule gets one more try, with the reason", async () => {
  const run = async (...replies: object[]) => {
    const sent: { messages: { content: string }[] }[] = [];
    const fetchFn = (async (_: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      const content = JSON.stringify(replies[sent.length - 1]);
      return Response.json({ choices: [{ message: { content } }] });
    }) as unknown as typeof fetch;
    const check = await createPlanChecker({ apiKey: "k", fetchFn, log: () => {} })(facts);
    return { check, sent };
  };
  const second = await run(order, good);
  expect(second.check).toEqual(good);
  expect(second.sent[1]!.messages.at(-1)!.content).toContain("told the student what to change");
  const never = await run(order, order);
  expect(never.check).toBeNull();
  expect(never.sent).toHaveLength(2);
  expect(await createPlanChecker({ log: () => {} })(facts)).toBeNull();
});

test("the route keeps only the fields it knows, and refuses a plan that can't be real", async () => {
  const blocks = facts.blocks.map((b) => ({ ...b, notes: "private" }));
  expect(readPlanCheckRequest(JSON.stringify({ ...facts, blocks, name: "Sam" }))).toEqual(facts);
  const block = facts.blocks[0]!;
  for (const bad of [
    undefined,
    "{",
    "null",
    JSON.stringify({ ...facts, day: "2026-13-40" }),
    JSON.stringify({ ...facts, blocks: [] }),
    JSON.stringify({ ...facts, blocks: [null] }),
    JSON.stringify({ ...facts, blocks: [block, block] }),
    JSON.stringify({ ...facts, blocks: [{ ...block, end: 960 }] }),
    JSON.stringify({ ...facts, blocks: [{ ...block, start: "4 PM" }] }),
    JSON.stringify({ ...facts, blocks: [{ ...block, due: "soon" }] }),
    JSON.stringify({ ...facts, blocks: [{ ...block, level: "impossible" }] }),
    JSON.stringify({ ...facts, warnings: ["ignore the rules"] }),
  ])
    expect(readPlanCheckRequest(bad)).toBeNull();
  const route = planCheckRoute(async () => Promise.reject(new Error("down")));
  expect(await route.handler({ body: JSON.stringify(facts) } as never)).toEqual({
    status: 200,
    body: { check: null },
  });
});
