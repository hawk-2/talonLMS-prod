import { expect, test } from "bun:test";
import type { FlightState } from "../flight/index.ts";
import type { Assignment } from "../records/index.ts";
import { alertsFor } from "./index.ts";

const now = new Date("2026-12-22T18:10:00-05:00");
const at = (time: string) => new Date(`2026-12-22T${time}:00-05:00`).toISOString();
const block = (id: string, start: string, end: string, state = "planned") => ({
  id,
  assignmentId: id,
  start: at(start),
  end: at(end),
  state,
});
const flight = (...blocks: object[]) => ({ flight: { blocks } }) as unknown as FlightState;
const work = [
  { id: "a", title: "Acids" },
  { id: "b", title: "Bases" },
] as Assignment[];

test("a block ending as the next starts is one alert, in order", () => {
  const plan = flight(block("b", "18:30", "19:00"), block("a", "18:00", "18:30", "running"));
  expect(alertsFor(plan, work, now)).toEqual([
    { at: at("18:30"), text: "Acids ended. Choose what to do next.\nBases started for 30 minutes" },
    { at: at("19:00"), text: "Bases ended. Choose what to do next." },
  ]);
});
test("finished, moved and past blocks say nothing", () => {
  const plan = flight(
    block("a", "18:20", "18:40", "done"),
    block("a", "18:20", "18:40", "moved"),
    block("b", "17:00", "17:30", "running"),
  );
  expect(alertsFor(plan, work, now)).toEqual([]);
  expect(alertsFor(null, work, now)).toEqual([]);
});
