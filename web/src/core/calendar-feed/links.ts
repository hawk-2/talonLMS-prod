/** The calendars a student linked and the events each one last brought in. */
import type { FixedEvent } from "../records/index.ts";
import { FEED_ID, feedAddress } from "./address.ts";

export const MAX_CALENDARS = 5;
/** The key of a calendar saved by an earlier version, which could only hold one. */
const FIRST = "first";

export interface LinkedCalendar {
  /** Short and random. It marks this calendar's events without giving the link away. */
  key: string;
  /** Secret: anyone who has it can read the calendar. Never put it on screen. */
  url: string;
  /** What the student called it, if the calendar says. */
  name: string;
  /** From the last read that worked. */
  events: FixedEvent[];
}
export interface Calendars {
  links: LinkedCalendar[];
  /** Events the student took out of Talon, which later reads leave out too. */
  removed: string[];
}

const prefix = (key: string) => `${FEED_ID}${key}-`;
/** Marks events from busyTimes as this calendar's. */
export const ownEvents = (key: string, events: FixedEvent[]): FixedEvent[] =>
  events.map((e) => ({ ...e, id: prefix(key) + e.id.slice(FEED_ID.length) }));

/** The event's own id and start, which are the same in every calendar that has it. */
function eventIn(links: LinkedCalendar[], id: string): string {
  const link = links.find((l) => id.startsWith(prefix(l.key)));
  return id.slice(link ? prefix(link.key).length : FEED_ID.length);
}

const isEvent = (e: Partial<FixedEvent> | null, key: string): e is FixedEvent =>
  typeof e?.id === "string" &&
  e.id.startsWith(prefix(key)) &&
  typeof e.title === "string" &&
  Date.parse(e.end ?? "") > Date.parse(e.start ?? "");

/** Reads what was saved. `current` holds the events an earlier version kept outside the list. */
export function parseCalendars(raw: string | null, current: FixedEvent[] = []): Calendars {
  let saved: Record<string, unknown> | null;
  try {
    saved = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
  } catch {
    saved = null;
  }
  const texts = (value: unknown) =>
    Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
  if (typeof saved?.url === "string") {
    const url = feedAddress(saved.url);
    if (!url) return { links: [], removed: [] };
    const events = ownEvents(
      FIRST,
      current.filter((e) => e.id.startsWith(FEED_ID)),
    );
    return {
      links: [{ key: FIRST, url, name: "", events }],
      removed: texts(saved.removed).map((id) => id.slice(FEED_ID.length)),
    };
  }
  const links: LinkedCalendar[] = [];
  for (const item of Array.isArray(saved?.links) ? saved.links : []) {
    const link = item as Partial<LinkedCalendar> | null;
    const url = typeof link?.url === "string" ? feedAddress(link.url) : undefined;
    const key = link?.key;
    if (!url || typeof key !== "string" || !/^\w{1,20}$/.test(key)) continue;
    if (links.length >= MAX_CALENDARS || links.some((l) => l.url === url || l.key === key))
      continue;
    links.push({
      key,
      url,
      name: typeof link?.name === "string" ? link.name : "",
      events: Array.isArray(link?.events) ? link.events.filter((e) => isEvent(e, key)) : [],
    });
  }
  return { links, removed: links.length ? texts(saved?.removed) : [] };
}

/** Keeps what a read brought in. A calendar unlinked during the read stays unlinked. */
export function withRead(
  calendars: Calendars,
  key: string,
  read: { name: string; events: FixedEvent[] },
): Calendars {
  return {
    ...calendars,
    links: calendars.links.map((l) =>
      l.key === key ? { ...l, name: read.name, events: ownEvents(key, read.events) } : l,
    ),
  };
}
export function withoutCalendar({ links, removed }: Calendars, key: string): Calendars {
  const left = links.filter((l) => l.key !== key);
  return { links: left, removed: left.length ? removed : [] };
}
export function withoutEvent(calendars: Calendars, id: string): Calendars {
  const event = eventIn(calendars.links, id);
  return { ...calendars, removed: [...calendars.removed, event].slice(-200) };
}

/** What one calendar holds, less what the student took out. */
export const eventsOf = ({ links, removed }: Calendars, link: LinkedCalendar): FixedEvent[] =>
  link.events.filter((e) => !removed.includes(eventIn(links, e.id)));

/** Every busy time: the ones the student typed, then each calendar event once. */
export function allBusy(current: FixedEvent[], calendars: Calendars): FixedEvent[] {
  const found = new Map<string, FixedEvent>();
  for (const link of calendars.links)
    for (const e of eventsOf(calendars, link)) {
      const event = eventIn(calendars.links, e.id);
      if (!found.has(event)) found.set(event, e);
    }
  return [
    ...current.filter((e) => !e.id.startsWith(FEED_ID)),
    ...[...found.values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
  ];
}

export const calendarKind = (link: LinkedCalendar): "iPhone" | "Google" =>
  new URL(link.url).hostname.endsWith(".icloud.com") ? "iPhone" : "Google";
/** One name per calendar, numbered when two would read the same. */
export function calendarLabels(links: LinkedCalendar[]): string[] {
  const names = links.map((l) => `${calendarKind(l)}${l.name ? `: ${l.name}` : " calendar"}`);
  return names.map((name, i) => {
    const before = names.slice(0, i).filter((n) => n === name).length;
    return before ? `${name} (${before + 1})` : name;
  });
}
