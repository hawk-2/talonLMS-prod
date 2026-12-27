import { describe, expect, test } from "bun:test";
import { calendarName } from "./index.ts";
import {
  MAX_CALENDARS,
  allBusy,
  calendarEvents,
  calendarLabels,
  eventsOf,
  parseCalendars,
  withRead,
  withoutCalendar,
  withEvent,
  withPlace,
  type Calendars,
} from "./links.ts";

const GOOGLE = "https://calendar.google.com/calendar/ical/me/private-1/basic.ics";
const APPLE = "https://p01-caldav.icloud.com/published/2/abc";
const event = (uid: string, hour: number) => {
  const start = Date.UTC(2026, 11, 22, hour);
  return {
    id: `cal-${uid}-${start}`,
    title: uid,
    start: new Date(start).toISOString(),
    end: new Date(start + 3_600_000).toISOString(),
  };
};
const typed = { ...event("dinner", 1), id: "busy-1" };
const swim = event("swim", 3);
const choir = event("choir", 2);
const club = event("club", 4);

const linked = (): Calendars => {
  const links = [
    { key: "aaaa", url: GOOGLE, name: "", events: [] },
    { key: "bbbb", url: APPLE, name: "", events: [] },
  ];
  const one = withRead({ links, removed: [], places: {} }, "aaaa", {
    name: "",
    events: [swim, club],
  });
  return withRead(one, "bbbb", { name: "Family", events: [choir, swim] });
};
const titles = (c: Calendars) => allBusy([typed], c).map((e) => e.title);

describe("what's saved", () => {
  test("comes back as it was", () => {
    expect(parseCalendars(JSON.stringify(linked()))).toEqual(linked());
  });
  test("the single link from an earlier version keeps its events and removals", () => {
    const old = JSON.stringify({ url: GOOGLE, removed: [club.id] });
    const calendars = parseCalendars(old, [typed, swim]);
    expect(calendars.links).toHaveLength(1);
    expect(titles(calendars)).toEqual(["dinner", "swim"]);
    const again = withRead(calendars, calendars.links[0]!.key, { name: "", events: [swim, club] });
    expect(titles(again)).toEqual(["dinner", "swim"]);
    expect(parseCalendars(JSON.stringify(again))).toEqual(again);
  });
  test("anything unreadable is left out", () => {
    const none = { links: [], removed: [], places: {} };
    for (const raw of [null, "", "{", "3", "[]", '{"url":"https://example.com/a.ics"}'])
      expect(parseCalendars(raw)).toEqual(none);
    const good = { key: "aaaa", url: GOOGLE, name: "", events: [] };
    const links = [
      null,
      { ...good, url: "https://example.com/a.ics" },
      { ...good, key: "a-b" },
      { ...good, events: [null, { id: "busy-1" }, swim] },
      { ...good, key: "cccc" },
    ];
    expect(parseCalendars(JSON.stringify({ links }))).toEqual({
      links: [good],
      removed: [],
      places: {},
    });
  });
  test("the list has a limit", () => {
    const links = Array.from({ length: 9 }, (_, i) => ({ key: `k${i}`, url: `${APPLE}${i}` }));
    expect(parseCalendars(JSON.stringify({ links })).links).toHaveLength(MAX_CALENDARS);
  });
});

describe("busy times from several calendars", () => {
  test("a shared event shows once, and typed ones stay first", () => {
    expect(titles(linked())).toEqual(["dinner", "choir", "swim", "club"]);
    expect(allBusy([typed], linked())[0]).toBe(typed);
  });
  test("ids name the calendar and never hold its link", () => {
    const ids = allBusy([], linked()).map((e) => e.id);
    expect(ids).toEqual(
      [choir, swim, club].map((e, i) => e.id.replace("cal-", i ? "cal-aaaa-" : "cal-bbbb-")),
    );
    expect(ids.join()).not.toMatch(/google|icloud|private/);
  });
  test("a new read replaces only that calendar's events", () => {
    const next = withRead(linked(), "aaaa", { name: "", events: [] });
    expect(titles(next)).toEqual(["dinner", "choir", "swim"]);
  });
  test("unlinking takes only its own events, and a shared one stays", () => {
    expect(titles(withoutCalendar(linked(), "aaaa"))).toEqual(["dinner", "choir", "swim"]);
    expect(titles(withoutCalendar(linked(), "bbbb"))).toEqual(["dinner", "swim", "club"]);
  });
  test("a read that ends after its calendar was unlinked changes nothing", () => {
    const left = withoutCalendar(linked(), "aaaa");
    expect(withRead(left, "aaaa", { name: "", events: [club] })).toEqual(left);
  });
  test("a switched off event comes back when it's switched on", () => {
    const { id } = allBusy([], linked()).find((e) => e.title === "swim")!;
    const off = withEvent(linked(), id, false);
    expect(calendarEvents(off).map((e) => [e.title, e.on])).toEqual([
      ["choir", true],
      ["swim", false],
      ["club", true],
    ]);
    expect(withEvent(off, id, true)).toEqual(linked());
  });
  test("a trip follows its event, and no place is handed on", () => {
    const away = withRead(linked(), "aaaa", { name: "", events: [{ ...swim, place: "Pool" }] });
    const calendars = withPlace(away, "Pool", 15);
    expect(parseCalendars(JSON.stringify(calendars))).toEqual(calendars);
    expect(titles(calendars)).toEqual(["dinner", "choir", "Trip to swim", "swim", "Trip home"]);
    expect(JSON.stringify(allBusy([], calendars))).not.toContain("Pool");
    const { id } = allBusy([], calendars).find((e) => e.title === "swim")!;
    expect(titles(withEvent(calendars, id, false))).toEqual(["dinner", "choir"]);
    // Typed busy times and trips from an earlier look aren't doubled.
    const again = allBusy(allBusy([typed], calendars), calendars);
    expect(again).toEqual(allBusy([typed], calendars));
    const wrong = JSON.stringify({ ...calendars, places: { pool: -1, gym: "9", far: 9999 } });
    expect(parseCalendars(wrong).places).toEqual({});
  });
  test("a switched off event stays out of every calendar, and through an unlink", () => {
    const shown = allBusy([], linked()).find((e) => e.title === "swim")!;
    const calendars = withEvent(linked(), shown.id, false);
    expect(titles(calendars)).toEqual(["dinner", "choir", "club"]);
    expect(eventsOf(calendars, calendars.links[1]!).map((e) => e.title)).toEqual(["choir"]);
    expect(titles(withoutCalendar(calendars, "aaaa"))).toEqual(["dinner", "choir"]);
    const again = withRead(calendars, "bbbb", { name: "", events: [swim] });
    expect(titles(again)).toEqual(["dinner", "club"]);
  });
});

test("each calendar gets a name of its own", () => {
  const { links } = linked();
  expect(calendarLabels([...links, links[0]!])).toEqual([
    "Google calendar",
    "iPhone: Family",
    "Google calendar (2)",
  ]);
});
test("the calendar's name is read from the top of its file", () => {
  const file = (top: string) => `BEGIN:VCALENDAR\r\n${top}BEGIN:VEVENT\r\nX-WR-CALNAME:No\r\n`;
  expect(calendarName(file("X-WR-CALNAME;VALUE=TEXT:Home\\, sch\r\n ool\r\n"))).toBe(
    "Home, school",
  );
  expect(calendarName(file(""))).toBe("");
});
