// The student's own calendar, read from a link they paste once. The link stays in this browser.
import { feedAddress, readFeed } from "../core/calendar-feed/address.ts";
import {
  MAX_CALENDARS,
  ownEvents,
  parseCalendars,
  withRead,
  withoutCalendar,
  withoutEvent,
  type Calendars,
  type LinkedCalendar,
} from "../core/calendar-feed/links.ts";
import type { FixedEvent } from "../core/records/index.ts";

export const CALENDAR_KEY = "talon-calendar";
const AHEAD_MS = 36 * 3_600_000;
/** Kept on this device so the report can tell how work goes after a practice or a class. */
const BEHIND_MS = 14 * 24 * 3_600_000;

export function savedCalendars(): Calendars {
  try {
    return parseCalendars(localStorage.getItem(CALENDAR_KEY));
  } catch {
    return parseCalendars(null);
  }
}
const save = (value: Calendars) =>
  value.links.length
    ? localStorage.setItem(CALENDAR_KEY, JSON.stringify(value))
    : localStorage.removeItem(CALENDAR_KEY);
/** Moves a calendar saved by an earlier version into the list, along with its events. */
export function openCalendars(current: FixedEvent[]): Calendars {
  try {
    const value = parseCalendars(localStorage.getItem(CALENDAR_KEY), current);
    if (value.links.length) save(value);
    return value;
  } catch {
    return savedCalendars();
  }
}
export const forgetCalendar = (key: string) => save(withoutCalendar(savedCalendars(), key));
export const leaveOut = (id: string) => save(withoutEvent(savedCalendars(), id));

let starting: Promise<void> = Promise.resolve();
/**
 * Google and Apple don't let a web page read these links. On the website the request goes through
 * the same relay as the sign-in, encrypted here, so the relay never sees the link or the events.
 */
async function throughRelay(url: string): Promise<string> {
  const config = await fetch("/signin/config.json", { signal: AbortSignal.timeout(5000) });
  const { relay } = (await config.json()) as { relay?: string };
  if (!relay) throw new Error("This copy of Talon can't read calendars yet.");
  const { default: Epoxy } = await import("@mercuryworkshop/epoxy-transport");
  const transport = new Epoxy({ wisp: relay });
  // Two first starts at once would each load the engine and break the other's, so they queue.
  const start = starting.then(() => transport.init());
  starting = start.catch(() => {});
  await start;
  return readFeed(url, async (address, signal) => {
    const late = new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(new Error("Too slow")), { once: true }),
    );
    const reply = await Promise.race([
      transport.request(new URL(address), "GET", null, [["accept", "text/calendar"]], signal),
      late,
    ]);
    const headers = new Headers(reply.headers as [string, string][]);
    return {
      status: reply.status,
      headers,
      body: reply.body as ReadableStream<Uint8Array> | null,
    } as Response;
  });
}
async function throughHelper(url: string): Promise<string> {
  const reply = await fetch("/live/calendar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(25_000),
  });
  const value = (await reply.json()) as { text?: string; error?: string };
  if (typeof value.text !== "string") throw new Error(value.error ?? "");
  return value.text;
}

const OWN = /^(That|This copy)/;
async function read(url: string, now: Date): Promise<{ name: string; events: FixedEvent[] }> {
  try {
    const local = ["127.0.0.1", "localhost"].includes(location.hostname);
    const text = await (local ? throughHelper(url) : throughRelay(url));
    const { busyTimes, calendarName } = await import("../core/calendar-feed/index.ts");
    const events = busyTimes(
      text,
      new Date(now.getTime() - BEHIND_MS),
      new Date(now.getTime() + AHEAD_MS),
    );
    return { name: calendarName(text), events };
  } catch (error) {
    if (error instanceof Error && OWN.test(error.message)) throw error;
    throw new Error("Your calendar didn't load. Try again.");
  }
}

/** Reads a linked calendar again. What's saved is looked up after the read, since it can change. */
export async function refreshCalendar(link: LinkedCalendar, now: Date): Promise<void> {
  const found = await read(link.url, now);
  save(withRead(savedCalendars(), link.key, found));
}

/** The address in what the student pasted, and its calendar if that's linked already. */
export function checkLink(text: string): { url: string; linked?: LinkedCalendar } {
  const url = feedAddress(text);
  if (!url) throw new Error("That isn't a calendar link. Copy it again with the steps here.");
  const { links } = savedCalendars();
  const linked = links.find((l) => l.url === url);
  if (!linked && links.length >= MAX_CALENDARS)
    throw new Error(`Talon reads up to ${MAX_CALENDARS} calendars. Unlink one first.`);
  return { url, linked };
}
/** Links a new calendar once it has been read. */
export async function addCalendar(url: string, now: Date): Promise<void> {
  const { name, events } = await read(url, now);
  // Another tab may have linked it, or filled the list, during the read.
  if (checkLink(url).linked) return;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const saved = savedCalendars();
  save({ ...saved, links: [...saved.links, { key, url, name, events: ownEvents(key, events) }] });
}
