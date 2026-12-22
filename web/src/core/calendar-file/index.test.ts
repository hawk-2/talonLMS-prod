import { expect, test } from "bun:test";
import { calendarFile, googleLink } from "./index.ts";

const now = new Date("2026-12-21T23:00:00Z");
const entry = {
  id: "night-1:b1",
  title: "Read; then write, twice",
  start: "2026-12-21T23:30:00.000Z",
  end: "2026-12-22T00:05:00.000Z",
};

test("writes each block with its times, a safe title and an alert at the start", () => {
  const file = calendarFile([entry, { ...entry, id: "night-1:b2" }], now);
  expect(file).toContain("DTSTART:20261221T233000Z\r\nDTEND:20261222T000500Z\r\n");
  expect(file).toContain("SUMMARY:Read\\; then write\\, twice\r\n");
  expect(file.match(/TRIGGER:PT0S/g)).toHaveLength(2);
  expect(file).toContain("UID:night-1:b2@talon");
});
test("long titles are folded without breaking a character", () => {
  const title = "é漢".repeat(60);
  const file = calendarFile([{ ...entry, title }], now);
  for (const line of file.split("\r\n"))
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(file.replaceAll("\r\n ", "")).toContain(`SUMMARY:${title}`);
});
test("a line break in a title can't add lines of its own", () => {
  expect(calendarFile([{ ...entry, title: "a\r\nEND:VCALENDAR" }], now)).toContain(
    "SUMMARY:a\\nEND:VCALENDAR",
  );
});
test("Google Calendar opens with the block filled in", () => {
  const url = new URL(googleLink(entry));
  expect(url.host).toBe("calendar.google.com");
  expect(url.searchParams.get("text")).toBe("Read; then write, twice");
  expect(url.searchParams.get("dates")).toBe("20261221T233000Z/20261222T000500Z");
});
