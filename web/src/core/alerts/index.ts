import type { FlightState } from "../flight/index.ts";
import type { Assignment, Block } from "../records/index.ts";

export interface Alert {
  at: string;
  text: string;
}
const name = (b: Block, assignments: readonly Assignment[]) =>
  assignments.find((a) => a.id === b.assignmentId)?.title ?? b.topic ?? "Work";
const minutes = (b: Block) => Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000);

export const startText = (b: Block, assignments: readonly Assignment[]) =>
  `${name(b, assignments)} started for ${minutes(b)} minutes`;
export const endText = (b: Block, assignments: readonly Assignment[]) =>
  `${name(b, assignments)} ended. Choose what to do next.`;

/** What a closed Talon should still say tonight. A block ending as the next starts is one alert. */
export function alertsFor(
  flight: FlightState | null,
  assignments: readonly Assignment[],
  now: Date,
): Alert[] {
  const said = new Map<number, string[]>();
  const say = (at: string, text: string) => {
    const t = Date.parse(at);
    if (t > now.getTime()) said.set(t, [...(said.get(t) ?? []), text]);
  };
  const blocks = (flight?.flight.blocks ?? [])
    .filter((b) => b.state === "planned" || b.state === "running")
    .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start));
  for (const b of blocks) {
    if (b.state === "planned") say(b.start, startText(b, assignments));
    say(b.end, endText(b, assignments));
  }
  return [...said]
    .toSorted(([a], [b]) => a - b)
    .map(([at, texts]) => ({ at: new Date(at).toISOString(), text: texts.join("\n") }));
}
