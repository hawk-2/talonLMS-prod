/**
 * Where events are, and the time to keep free for getting there. The student says how far each
 * place is from home, so Talon never needs their address.
 */
import type { FixedEvent } from "../records/index.ts";

/** A calendar event, with where it is if the calendar says. The place never leaves the browser. */
export interface CalendarEvent extends FixedEvent {
  place?: string;
}
/** Minutes from home by place. 0 means it's at home. */
export type Places = Record<string, number>;

export const MOST_TRIP_MINUTES = 180;
const minute = 60_000;

const WEB = /\b(?:https?:\/\/|www\.)\S+|\b(?:[\w-]+\.)*(?:zoom\.us|meet\.google\.com)\S*/gi;
const ONLINE =
  /^(?:online|virtual|remote|zoom|google meet|google hangouts|microsoft teams|teams|webex|skype|facetime|discord|phone)(?: (?:meeting|call|video|class))*$/i;

/** The real place in an event's location. Nothing for a meeting link or an online call. */
export function placeIn(location: string): string | undefined {
  const lines = location
    .replace(WEB, "")
    .split(/[\r\n;]+/)
    .map((line) => line.replace(/\s+/g, " ").replace(/^[\s,:-]+|[\s,:(-]+$/g, ""))
    .filter((line) => /[\p{L}\p{N}]/u.test(line) && !ONLINE.test(line));
  return lines.join(", ").slice(0, 200) || undefined;
}
/** The short name on screen, which is the part before the street and town. */
export const placeName = (place: string) => (place.split(",")[0] ?? place).trim();
export const placeKey = (place: string) => place.toLowerCase();

/** Nothing until the student has said how far the place is. */
export const minutesTo = (places: Places, place: string): number | undefined =>
  Object.hasOwn(places, placeKey(place)) ? places[placeKey(place)] : undefined;

/** Each different place among these events, in the order they come up. */
export function placesOf(events: readonly CalendarEvent[]): string[] {
  const found = new Map<string, string>();
  for (const { place } of events)
    if (place && !found.has(placeKey(place))) found.set(placeKey(place), place);
  return [...found.values()];
}

interface Visit {
  key: string;
  minutes: number;
  start: number;
  end: number;
  first: CalendarEvent;
  last: CalendarEvent;
}
const TRIP = /-(?:there|back)$/;
export const isTrip = (event: FixedEvent) => TRIP.test(event.id);

/**
 * The trips from home and back around these events. A student with no time to go home between two
 * events stays out: at the same place that time is theirs, and between two places it's the trip.
 */
export function tripsFor(events: readonly CalendarEvent[], places: Places): FixedEvent[] {
  const visits: Visit[] = [];
  for (const event of events.toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    const minutes = event.place && minutesTo(places, event.place);
    if (!event.place || !minutes) continue;
    const key = placeKey(event.place);
    const start = Date.parse(event.start),
      end = Date.parse(event.end);
    const before = visits.at(-1);
    const stays = before?.key === key && start - before.end <= 2 * minutes * minute;
    if (before && (stays || end <= before.end)) {
      if (end > before.end) Object.assign(before, { end, last: event });
    } else visits.push({ key, minutes, start, end, first: event, last: event });
  }
  const trips: FixedEvent[] = [];
  const add = (id: string, title: string, start: number, end: number) =>
    trips.push({
      id,
      title,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    });
  for (const [i, visit] of visits.entries()) {
    const before = visits[i - 1];
    const gap = before ? visit.start - before.end : Infinity;
    const there = `${visit.first.id}-there`;
    const title = `Trip to ${visit.first.title}`;
    if (before && gap <= (before.minutes + visit.minutes) * minute) {
      if (gap > 0) add(there, title, before.end, visit.start);
    } else {
      if (before)
        add(
          `${before.last.id}-back`,
          "Trip home",
          before.end,
          before.end + before.minutes * minute,
        );
      add(there, title, visit.start - visit.minutes * minute, visit.start);
    }
  }
  const last = visits.at(-1);
  if (last) add(`${last.last.id}-back`, "Trip home", last.end, last.end + last.minutes * minute);
  return trips;
}
