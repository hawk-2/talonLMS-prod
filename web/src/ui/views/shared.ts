import type { Assignment, Block } from "../../core/records/index.ts";

export const title = (b: Block, assignments: Assignment[]) =>
  assignments.find((a) => a.id === b.assignmentId)?.title ?? b.topic ?? "Work";

const joined = new Intl.ListFormat("en-US");
/** "Blackbaud", "Blackbaud and Canvas", or all three with commas. */
export const list = (names: string[]) => joined.format(names);
