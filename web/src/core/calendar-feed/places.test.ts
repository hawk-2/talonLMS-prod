import { describe, expect, test } from "bun:test";
import { minutesTo, placeIn, placeName, placesOf, tripsFor, type CalendarEvent } from "./places.ts";

/** Times are minutes after 4 PM. */
const four = Date.UTC(2026, 11, 21, 21);
const event = (id: string, start: number, end: number, place?: string): CalendarEvent => ({
  id: `cal-a-${id}`,
  title: id,
  start: new Date(four + start * 60_000).toISOString(),
  end: new Date(four + end * 60_000).toISOString(),
  ...(place ? { place } : {}),
});
const places = { pool: 20, gym: 10, kitchen: 0 };
const trips = (...events: CalendarEvent[]) =>
  tripsFor(events, places).map((t) => [
    t.title,
    (Date.parse(t.start) - four) / 60_000,
    (Date.parse(t.end) - four) / 60_000,
  ]);

describe("the place in a location", () => {
  test("keeps addresses and drops meeting links", () => {
    expect(placeIn("Kellerman Pool\n12 Lake St, Newton")).toBe(
      "Kellerman Pool, 12 Lake St, Newton",
    );
    expect(placeName("Kellerman Pool, 12 Lake St, Newton")).toBe("Kellerman Pool");
    expect(placeIn("Room 5; https://meet.google.com/abc-defg-hij")).toBe("Room 5");
    for (const online of [
      "",
      "  ",
      "https://us02web.zoom.us/j/123?pwd=x",
      "zoom.us/j/123",
      "Zoom: https://zoom.us/j/1",
      "Microsoft Teams Meeting",
      "Online",
      "Google Meet",
    ])
      expect(placeIn(online)).toBeUndefined();
  });
  test("is asked about once, however it's typed", () => {
    expect(
      placesOf([event("a", 0, 1, "Pool"), event("b", 2, 3, "pool"), event("c", 4, 5)]),
    ).toEqual(["Pool"]);
    expect(minutesTo(places, "POOL")).toBe(20);
    expect(minutesTo(places, "constructor")).toBeUndefined();
  });
});

describe("trips", () => {
  test("go there and back", () => {
    expect(trips(event("swim", 60, 120, "Pool"))).toEqual([
      ["Trip to swim", 40, 60],
      ["Trip home", 120, 140],
    ]);
  });
  test("aren't added without a place, at home, or before the student has answered", () => {
    expect(
      trips(event("a", 0, 30), event("b", 60, 90, "Kitchen"), event("c", 120, 150, "Library")),
    ).toEqual([]);
  });
  test("two events in a row at one place are one trip, and the time between stays free", () => {
    expect(trips(event("swim", 60, 120, "Pool"), event("dive", 150, 180, "Pool"))).toEqual([
      ["Trip to swim", 40, 60],
      ["Trip home", 180, 200],
    ]);
  });
  test("a long wait is time enough to go home", () => {
    expect(trips(event("swim", 60, 120, "Pool"), event("dive", 200, 230, "Pool"))).toEqual([
      ["Trip to swim", 40, 60],
      ["Trip home", 120, 140],
      ["Trip to dive", 180, 200],
      ["Trip home", 230, 250],
    ]);
  });
  test("between two places with no time to go home, the wait is the trip", () => {
    expect(trips(event("swim", 60, 120, "Pool"), event("judo", 145, 180, "Gym"))).toEqual([
      ["Trip to swim", 40, 60],
      ["Trip to judo", 120, 145],
      ["Trip home", 180, 190],
    ]);
    expect(trips(event("swim", 60, 120, "Pool"), event("judo", 110, 180, "Gym"))).toEqual([
      ["Trip to swim", 40, 60],
      ["Trip home", 180, 190],
    ]);
  });
  test("an event inside another doesn't bring the student home early", () => {
    expect(trips(event("swim", 60, 180, "Pool"), event("judo", 90, 120, "Gym"))).toEqual([
      ["Trip to swim", 40, 60],
      ["Trip home", 180, 200],
    ]);
  });
});
