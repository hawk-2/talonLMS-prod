import { describe, expect, test } from "bun:test";
import { calendarFile } from "../calendar-file/index.ts";
import { busyTimes, feedAddress, readFeed } from "./index.ts";

const from = new Date("2026-12-21T23:00:00Z"); // 6 pm in New York
const to = new Date("2026-12-23T11:00:00Z");
const ZONE = `BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE`;
const calendar = (...events: string[]) =>
  `BEGIN:VCALENDAR\nVERSION:2.0\n${ZONE}\n${events
    .map((e) => `BEGIN:VEVENT\n${e}\nEND:VEVENT`)
    .join("\n")}\nEND:VCALENDAR\n`.replaceAll("\n", "\r\n");
const ny = (name: string, value: string) => `${name};TZID=America/New_York:${value}`;
const times = (text: string) => busyTimes(text, from, to).map((e) => [e.title, e.start, e.end]);

describe("busy times from a calendar", () => {
  test("reads one event in its own time zone", () => {
    expect(
      times(
        calendar(
          `UID:a\nSUMMARY:Dinner\\, late\n${ny("DTSTART", "20261221T190000")}\n${ny("DTEND", "20261221T194500")}`,
        ),
      ),
    ).toEqual([["Dinner, late", "2026-12-22T00:00:00.000Z", "2026-12-22T00:45:00.000Z"]]);
  });
  test("a weekly event keeps its local time across the clock change", () => {
    const weekly = `UID:w\nSUMMARY:Practice\n${ny("DTSTART", "20260907T190000")}\n${ny("DTEND", "20260907T203000")}\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU`;
    expect(times(calendar(weekly))).toEqual([
      ["Practice", "2026-12-22T00:00:00.000Z", "2026-12-22T01:30:00.000Z"],
      ["Practice", "2026-12-23T00:00:00.000Z", "2026-12-23T01:30:00.000Z"],
    ]);
  });
  test("skipped, moved and canceled turns of a repeating event", () => {
    const base = `UID:d\nSUMMARY:Piano\n${ny("DTSTART", "20261201T190000")}\nDURATION:PT30M\nRRULE:FREQ=DAILY`;
    expect(times(calendar(`${base}\n${ny("EXDATE", "20261221T190000")}`))).toHaveLength(1);
    const moved = `UID:d\nSUMMARY:Piano\n${ny("RECURRENCE-ID", "20261221T190000")}\n${ny("DTSTART", "20261221T210000")}\n${ny("DTEND", "20261221T213000")}`;
    expect(times(calendar(base, moved)).map((x) => x[1])).toEqual([
      "2026-12-22T02:00:00.000Z",
      "2026-12-23T00:00:00.000Z",
    ]);
    expect(times(calendar(base, `${moved}\nSTATUS:CANCELLED`))).toHaveLength(1);
  });
  test("leaves out all-day, free, past and day-long events, and Talon's own blocks", () => {
    const own = calendarFile(
      [{ id: "x", title: "Essay", start: "2026-12-22T00:00:00Z", end: "2026-12-22T01:00:00Z" }],
      from,
    );
    expect(times(own)).toEqual([]);
    expect(
      times(
        calendar(
          "UID:1\nSUMMARY:Holiday\nDTSTART;VALUE=DATE:20261222\nDTEND;VALUE=DATE:20261223",
          "UID:2\nSUMMARY:Free\nTRANSP:TRANSPARENT\nDTSTART:20261222T000000Z\nDTEND:20261222T010000Z",
          "UID:3\nSUMMARY:Past\nDTSTART:20261221T200000Z\nDTEND:20261221T210000Z",
          "UID:4\nSUMMARY:Trip\nDTSTART:20261221T200000Z\nDTEND:20261224T210000Z",
        ),
      ),
    ).toEqual([]);
  });
  test("one broken event doesn't hide the others", () => {
    const good = "UID:g\nSUMMARY:Good\nDTSTART:20261222T000000Z\nDTEND:20261222T010000Z";
    expect(times(calendar("UID:b\nSUMMARY:No start", good))).toHaveLength(1);
  });
});

describe("calendar links", () => {
  const google = "https://calendar.google.com/calendar/ical/me%40example.com/private-1/basic.ics";
  test("takes Google and iCloud links and nothing else", () => {
    expect(feedAddress(` ${google}\n`)).toBe(google);
    expect(feedAddress("webcal://p01-caldav.icloud.com/published/2/abc")).toBe(
      "https://p01-caldav.icloud.com/published/2/abc",
    );
    for (const bad of [
      "",
      "http://calendar.google.com/calendar/ical/a/basic.ics",
      "https://calendar.google.com/calendar/u/0?cid=abc",
      "https://calendar.google.com.example.com/calendar/ical/a/basic.ics",
      "https://icloud.com.example.com/published/2/abc",
      "https://calendar.google.com:8443/calendar/ical/a/basic.ics",
      "https://user@calendar.google.com/calendar/ical/a/basic.ics",
    ])
      expect(feedAddress(bad)).toBeUndefined();
  });
  test("a redirect can't leave the allowed addresses", async () => {
    const asked: string[] = [];
    const away = async (url: string) => {
      asked.push(url);
      return new Response(null, { status: 302, headers: { location: "https://example.com/" } });
    };
    await expect(readFeed(google, away)).rejects.toThrow("somewhere else");
    expect(asked).toEqual([google]);
  });
  test("a page that isn't a calendar is refused", async () => {
    await expect(readFeed(google, async () => new Response("<html>"))).rejects.toThrow(
      "isn't a calendar",
    );
  });
});
