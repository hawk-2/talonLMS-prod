import { expect, test } from "bun:test";
import { makeReport } from "../core/report/index.ts";
import { factsKey, reportFacts } from "../core/written-report/facts.ts";
import { checkWritten } from "../core/written-report/index.ts";
import { sampleEvening } from "./evening.ts";
import { sampleState } from "./index.ts";
import { SAMPLE_REPORT, sampleRater } from "./written.ts";

test("every sample assignment has a saved rating, and nothing else does", async () => {
  for (const assignment of sampleState().assignments)
    expect(await sampleRater(assignment)).not.toBeNull();
  expect(
    await sampleRater({ title: "My own work", course: "Art", type: "Homework", instructions: "" }),
  ).toBeNull();
});

test("the saved report still fits the sample evening and passes the live checks", async () => {
  const sample = await sampleEvening();
  const facts = reportFacts({
    ...sample,
    report: await makeReport(sample),
    now: new Date("2026-12-21T15:00:00-05:00"),
    zone: "America/New_York",
  });
  expect(factsKey(facts)).toBe(SAMPLE_REPORT.facts);
  const { summary, worked, today } = SAMPLE_REPORT;
  expect(checkWritten({ summary, worked, today }, facts)).toEqual({
    written: { summary, worked, today },
  });
});
