import type { AssignmentContent } from "@hawk2/osprey";
import type { SchoolHomework } from "../../core/live/index.ts";

/** A school service the hosted site reads straight from the browser, beside Blackbaud. */
export interface SchoolReader {
  /** Also the start of every id it gives, such as "canvas:123". */
  source: { id: string; name: string };
  /** False when this copy of Talon hasn't been set up for it. */
  ready(): Promise<boolean>;
  linked(): boolean;
  unlink(): Promise<void>;
  /** Never throws: a failed read says so in `sources`. */
  read(): Promise<SchoolHomework>;
  assignment(id: string): Promise<AssignmentContent>;
  /** Nothing when the file can't be read. */
  file(id: string): Promise<Uint8Array | undefined>;
}
