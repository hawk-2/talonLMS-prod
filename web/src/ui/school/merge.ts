import type { SchoolHomework } from "../../core/live/index.ts";

/** Puts what each linked account sent into one list. A failed one only adds its own message. */
export const mergeHomework = (parts: SchoolHomework[]): SchoolHomework => ({
  sources: parts.flatMap((p) => p.sources),
  assignments: parts.flatMap((p) => p.assignments),
  announcements: parts.flatMap((p) => p.announcements),
  materials: parts.flatMap((p) => p.materials ?? []),
});
