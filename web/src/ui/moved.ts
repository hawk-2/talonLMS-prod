// Says what else moved when Talon AI made a change the student asked for.
import { REST_MINUTES } from "../core/burnout/index.ts";
import type { Assignment, Block, FixedEvent } from "../core/records/index.ts";
import { clock } from "./time.ts";
import { title } from "./views/shared.ts";

interface Evening {
  flight: { blocks: readonly Block[] };
  fixedEvents: readonly FixedEvent[];
  breaks: readonly { start: string; end: string }[];
}
/** More than this is a list nobody reads before it's gone. The schedule has the rest. */
const MOST_NAMED = 3;

/** Whole minutes with nothing planned just before a block. */
function restBefore(block: Block, blocks: readonly Block[], around: Evening): number {
  const ends = [
    ...blocks.filter((b) => b.id !== block.id && b.state !== "moved" && b.state !== "done"),
    ...around.fixedEvents,
    ...around.breaks,
  ]
    .filter((x) => Date.parse(x.start) < Date.parse(block.start))
    .map((x) => Date.parse(x.end));
  if (!ends.length) return 0;
  return Math.max(0, Math.round((Date.parse(block.start) - Math.max(...ends)) / 60_000));
}

/** One sentence naming each block that starts at a new time, or nothing if none does. */
export function movedText(
  before: readonly Block[],
  after: Evening,
  /** The block that was asked about, which gets a sentence of its own. */
  asked: string | undefined,
  assignments: Assignment[],
): string {
  const blocks = after.flight.blocks;
  const moved = blocks
    .filter((b) => b.state === "planned" && b.id !== asked)
    .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .flatMap((block) => {
      const old = before.find((b) => b.id === block.id);
      if (old && clock(old.start) === clock(block.start)) return [];
      const name = `${old ? "" : "the rest of "}${title(block, assignments)}`;
      const rest = restBefore(block, blocks, after);
      const added =
        rest >= REST_MINUTES && !(old && restBefore(old, before, after) >= REST_MINUTES);
      return [`${name} to ${clock(block.start)}${added ? ` after a ${rest}-minute break` : ""}`];
    });
  if (!moved.length) return "";
  const more = moved.length - MOST_NAMED;
  return `Moved ${moved.slice(0, MOST_NAMED).join(", ")}${more > 0 ? `, and ${more} more` : ""}.`;
}
