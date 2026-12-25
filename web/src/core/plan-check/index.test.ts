import { describe, expect, test } from "bun:test";
import { checkReply, gaps, httpPlanChecker, type PlanFacts } from "./index.ts";

const facts: PlanFacts = {
  day: "2026-12-20",
  blocks: [
    {
      id: "b1",
      title: "Chapter 12 reading",
      course: "Chemistry",
      start: 960,
      end: 990,
      due: "2026-12-21T09:00",
      level: "easy",
    },
    { id: "b2", title: "Quadratic methods", course: "Mathematics", start: 990, end: 1035 },
    { id: "b3", title: "Weekend account", course: "Spanish", start: 1455, end: 1475 },
  ],
  events: [{ start: 1050, end: 1080 }],
  warnings: [],
};
const point = (text: string, blocks = ["b1"]) => ({ blocks, text });
const refused = (text: string, blocks?: string[]) => {
  const read = checkReply({ works: point(text, blocks), risks: [] }, facts);
  return "refused" in read ? read.refused : "";
};

test("rest is counted from the last block or event", () => {
  expect(gaps(facts)).toEqual([null, 0, 375]);
});

describe("a reply", () => {
  test("is kept when it only says what's in the plan", () => {
    const works = point("Chapter 12 reading ends at 4:30 PM, long before it's due Monday at 9 AM.");
    const risks = [
      point("Quadratic methods is 45 minutes and starts with no rest after Chapter 12 reading.", [
        "b1",
        "b2",
      ]),
      point("This one starts at 12:15 AM, so 20 minutes is all the room it has.", ["b3"]),
    ];
    expect(checkReply({ works, risks }, facts)).toEqual({ check: { works, risks } });
    expect(checkReply({ works, risks: [] }, facts)).toEqual({ check: { works, risks: [] } });
  });
  test("is dropped when a number, time or day isn't in the plan", () => {
    expect(refused("You have 50 minutes for this.")).toBe("numbers");
    expect(refused("It ends at 5 PM.")).toBe("numbers");
    expect(refused("It's due Friday.")).toBe("numbers");
    expect(refused("It's due tomorrow.")).toBe("");
    expect(refused("It's due tomorrow.", ["b2"])).toBe("numbers");
    // True of another block, and not of the one it lists.
    expect(refused("It runs for 45 minutes.")).toBe("numbers");
  });
  test("is dropped when it plans for the student", () => {
    expect(refused("Move this after dinner.")).toBe("orders");
    expect(refused("You should start with math.")).toBe("orders");
  });
  test("is dropped when it names work it doesn't list, or work that isn't there", () => {
    expect(refused("Quadratic methods comes next.")).toBe("blocks");
    expect(refused("This starts early.", ["b9"])).toBe("blocks");
  });
  test("is dropped for praise, health, guesses, formatting, length and shape", () => {
    expect(refused("Great job starting early.")).toBe("wording");
    expect(refused("You'll be tired by then.")).toBe("wording");
    expect(refused("This starts **early**.")).toBe("format");
    expect(refused("early ".repeat(40))).toBe("length");
    expect(refused("This starts early.", [])).toBe("shape");
    for (const bad of [null, [], {}, { works: point("Fine."), risks: "none" }])
      expect(checkReply(bad, facts)).toEqual({ refused: "shape" });
    const risk = point("This starts early.");
    expect(checkReply({ works: risk, risks: [risk, risk, risk] }, facts)).toEqual({
      refused: "shape",
    });
  });
});

test("the browser checks the reply again, and a failure is nothing", async () => {
  const send = (reply: () => Response) =>
    httpPlanChecker((async () => reply()) as unknown as typeof fetch, "/plan-check")(facts);
  const check = { works: point("This starts early."), risks: [] };
  expect(await send(() => Response.json({ check }))).toEqual(check);
  expect(
    await send(() => Response.json({ check: { ...check, works: point("Move this.") } })),
  ).toBeNull();
  expect(await send(() => new Response("", { status: 404 }))).toBeNull();
  expect(await send(() => new Response("<html>"))).toBeNull();
});
