// Tonight's Flight as Flock shows it, worked out from the plan so any device says the same.
import type { Flight } from "../core/records/index.ts";
import { parts } from "./time.ts";

export interface TonightEntry {
  state?: "flying" | "landed";
  done: number;
  planned: number;
  rating?: number;
}

/** The evening a moment belongs to. It changes at 8 AM in New York, as on the server. */
export function night(at: number): string {
  const early = Number(parts(new Date(at)).hour) < 8;
  const p = parts(new Date(early ? at - 12 * 3_600_000 : at));
  return `${p.year}-${p.month}-${p.day}`;
}

/** The Flight running tonight, or the last one finished tonight. */
export function tonightFlight(
  flights: readonly Flight[],
  running: Flight | undefined,
  now: number,
): Flight | undefined {
  const today = night(now);
  const tonight = (f?: Flight) => !!f?.confirmedAt && night(Date.parse(f.confirmedAt)) === today;
  return tonight(running) ? running : flights.findLast(tonight);
}

export function tonightEntry(
  flights: readonly Flight[],
  running: Flight | undefined,
  now: number,
): TonightEntry {
  const flight = tonightFlight(flights, running, now);
  if (!flight) return { done: 0, planned: 0 };
  const flying = flight === running;
  // A moved block carries on as a new one, so it isn't counted twice.
  const blocks = flight.blocks.filter((b) => b.state !== "moved");
  const done = blocks.filter((b) => b.state === "done").length;
  // Finishing the last block lands the bird, even before End Flight.
  const landed = !flying || (blocks.length > 0 && done === blocks.length);
  return {
    state: landed ? "landed" : "flying",
    done: Math.min(100, done),
    planned: Math.min(100, blocks.length),
    // Flights from before `ranked` was kept still show theirs.
    ...(landed && flight.rating !== undefined && flight.ranked !== false
      ? { rating: Math.max(0, Math.round(flight.rating)) }
      : {}),
  };
}
