/** Turns planned blocks into an .ics file, which Apple Calendar and others can add. */
export interface CalendarEntry {
  id: string;
  title: string;
  start: string;
  end: string;
}

/** Written into each event, so a calendar that's read back in skips Talon's own blocks. */
export const MADE_BY_TALON = "Planned in Talon";

const stamp = (iso: string) => `${new Date(iso).toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
const escape = (text: string) =>
  text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n|\r|\n/g, "\\n");

/** Lines may hold 75 bytes. The rest goes on lines that start with a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 74) {
      parts.push(part);
      part = "";
      size = 0;
    }
    part += char;
    size += bytes;
  }
  return [...parts, part].join("\r\n ");
}

/** Each entry alerts at its start. Its id stays the same, so adding a plan twice adds it once. */
export function calendarFile(entries: readonly CalendarEntry[], now: Date): string {
  const lines = entries.flatMap((e) => [
    "BEGIN:VEVENT",
    `UID:${escape(e.id)}@talon`,
    `DTSTAMP:${stamp(now.toISOString())}`,
    `DTSTART:${stamp(e.start)}`,
    `DTEND:${stamp(e.end)}`,
    `SUMMARY:${escape(e.title)}`,
    `DESCRIPTION:${MADE_BY_TALON}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(e.title)}`,
    "TRIGGER:PT0S",
    "END:VALARM",
    "END:VEVENT",
  ]);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Talon//Flight//EN",
    ...lines,
    "END:VCALENDAR",
  ]
    .map((line) => `${fold(line)}\r\n`)
    .join("");
}

/** Opens Google Calendar with the event filled in, ready to save. It takes one event at a time. */
export function googleLink(entry: CalendarEntry): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: entry.title,
    dates: `${stamp(entry.start)}/${stamp(entry.end)}`,
    details: MADE_BY_TALON,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}
