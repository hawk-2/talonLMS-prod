import ICAL from "ical.js";
import { MADE_BY_TALON } from "../calendar-file/index.ts";
import { FEED_ID } from "./address.ts";
import { placeIn, type CalendarEvent } from "./places.ts";

export { feedAddress, readFeed, type GetPage } from "./address.ts";

const DAY = 86_400_000;
/** A repeating event is followed for this many turns at most. */
const MAX_TURNS = 20_000;

/**
 * The timed events between two moments. All-day events, events marked free, canceled events and
 * the blocks Talon added to the calendar itself don't make the student busy, so they're left out.
 */
export function busyTimes(text: string, from: Date, to: Date): CalendarEvent[] {
  const calendar = new ICAL.Component(ICAL.parse(text));
  const events = calendar.getAllSubcomponents("vevent").map((c) => new ICAL.Event(c));
  const found = new Map<string, CalendarEvent>();
  const at = (time: ICAL.Time) => time.toJSDate().getTime();

  /** Turns of a repeating event that were moved or changed. Each of those is an event of its own. */
  const changed = new Set<string>();
  for (const e of events) if (e.recurrenceId) changed.add(`${e.uid}|${at(e.recurrenceId)}`);

  const add = (event: ICAL.Event, start: number, length: number) => {
    const end = start + length;
    // A trip that lasts a day or more would leave no evening to plan.
    if (length <= 0 || length >= DAY || end <= from.getTime() || start >= to.getTime()) return;
    const id = `${FEED_ID}${event.uid}-${start}`;
    const place = placeIn(event.location ?? "");
    found.set(id, {
      id,
      title: (event.summary ?? "").trim().slice(0, 100) || "Busy",
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      ...(place ? { place } : {}),
    });
  };
  for (const event of events) {
    try {
      const value = (name: string) => String(event.component.getFirstPropertyValue(name) ?? "");
      if (!event.startDate || event.startDate.isDate) continue;
      if (value("status").toUpperCase() === "CANCELLED") continue;
      if (value("transp").toUpperCase() === "TRANSPARENT") continue;
      if (event.uid?.endsWith("@talon") || value("description").includes(MADE_BY_TALON)) continue;
      const length = at(event.endDate) - at(event.startDate);
      if (event.recurrenceId || !event.isRecurring()) {
        add(event, at(event.startDate), length);
        continue;
      }
      const turns = event.iterator();
      for (let n = 0; n < MAX_TURNS; n++) {
        const next = turns.next();
        if (!next) break;
        const start = at(next);
        if (start >= to.getTime()) break;
        if (!changed.has(`${event.uid}|${start}`)) add(event, start, length);
      }
    } catch {
      /* One event Talon can't read doesn't stop the rest. */
    }
  }
  return [...found.values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

/** The calendar's own name, which sits above its events. */
export function calendarName(text: string): string {
  const top = (text.split(/^BEGIN:VEVENT/im, 1)[0] ?? "").replace(/\r?\n[ \t]/g, "");
  const name = /^X-WR-CALNAME(?:;[^:\r\n]*)?:(.*)$/im.exec(top)?.[1] ?? "";
  return name.replace(/\\n/gi, " ").replace(/\\(.)/g, "$1").trim().slice(0, 60);
}
