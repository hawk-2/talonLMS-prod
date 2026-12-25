import type { Estimate } from "../core/records/index.ts";

/**
 * Made-up estimates for the sample's earlier work, so the report has a history to chart. They stay
 * out of the sample's records, where a plan would treat them as work that still needs a block.
 */
export const EARLIER_ESTIMATES: readonly Estimate[] = [
  { assignmentId: "past-1", finalMinutes: 20 },
  { assignmentId: "past-2", finalMinutes: 25 },
  { assignmentId: "past-3", finalMinutes: 35 },
  { assignmentId: "past-4", finalMinutes: 45 },
  { assignmentId: "past-5", finalMinutes: 25 },
  { assignmentId: "past-6", finalMinutes: 35 },
];
