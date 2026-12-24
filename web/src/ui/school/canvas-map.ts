// Turns what Canvas sends into the shapes Talon uses. Nothing here talks to Canvas.
import { localDue } from "@hawk2/osprey";
import type { SchoolHomework } from "../../core/live/index.ts";

type Raw = Record<string, any>;
type Assignment = SchoolHomework["assignments"][number];

const MAX_HTML = 200_000;
const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  bull: "•",
  times: "×",
  deg: "°",
};
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (whole, ten, hex, name) => {
    if (name) return NAMED[name] ?? whole;
    const code = ten ? Number(ten) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
const attribute = (tag: string, name: string) => {
  const found = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return decode(found?.[1] ?? found?.[2] ?? "");
};
const LINK = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
const bare = (html: string) =>
  decode(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/** What a teacher wrote, as plain text. A link keeps its address unless it leads back into Canvas. */
export function plainText(html: unknown): string {
  const text = String(html ?? "")
    .slice(0, MAX_HTML)
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(LINK, (_, tag: string, inside: string) => {
      const href = attribute(tag, "href");
      const outside =
        /^https?:\/\//i.test(href) && !/^https?:\/\/[^/]*instructure\.com\b/i.test(href);
      const shown = !outside || bare(inside).includes(href);
      return shown ? inside : `${inside} (${href.replace(/&/g, "&amp;").replace(/</g, "&lt;")})`;
    })
    // Canvas draws equations as pictures and keeps what was typed beside them.
    .replace(/<img\b[^>]*>/gi, (tag) =>
      attribute(tag, "data-equation-content").replace(/&/g, "&amp;").replace(/</g, "&lt;"),
    )
    .replace(/\s+/g, " ")
    .replace(/<(?:br|\/p|\/li|\/div|\/tr|\/h\d)\b[^>]*>/gi, "\n")
    .replace(/<\/t[dh]\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "");
  return decode(text)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .trim();
}

const FILE_ID = /^\d+(?:~\d+)?$/;
/** The files a teacher attached, or linked to in what they wrote, each listed once. */
export function filesOf(a: Raw, host: string): { id: string; name: string }[] {
  const files = new Map<string, string>();
  const add = (id: unknown, name: string) => {
    const key = String(id ?? "");
    if (FILE_ID.test(key) && !files.has(key)) files.set(key, name.trim() || "Attached file");
  };
  for (const list of [a.attachments, a.discussion_topic?.attachments])
    if (Array.isArray(list))
      for (const f of list) add(f?.id, String(f?.display_name ?? f?.filename ?? ""));
  for (const [, tag, inside] of String(a.description ?? "")
    .slice(0, MAX_HTML)
    .matchAll(LINK)) {
    try {
      const url = new URL(attribute(tag!, "href"), `https://${host}/`);
      if (url.hostname !== host) continue;
      const id = /\/files\/(\d+(?:~\d+)?)(?:\/|$)/.exec(url.pathname)?.[1];
      if (id) add(id, attribute(tag!, "title") || bare(inside!));
    } catch {
      /* A link that isn't an address. */
    }
  }
  return [...files].map(([id, name]) => ({ id: `canvas:file:${id}`, name }));
}

function statusOf(a: Raw): Assignment["status"] {
  const s = (a.submission ?? {}) as Raw;
  // The teacher sent it back to be done again.
  if (s.redo_request === true) return "open";
  if (s.excused === true) return "returned";
  // A zero that Canvas fills in for missing work still leaves the work to do.
  if (s.workflow_state === "graded") return s.missing && !s.submitted_at ? "open" : "returned";
  return s.submitted_at || ["submitted", "pending_review"].includes(s.workflow_state)
    ? "submitted"
    : "open";
}

/** Closed for good, as opposed to waiting for its opening day or for other work. */
const isOver = (a: Raw, now: Date) =>
  a.locked_for_user === true &&
  Date.parse(a.lock_at ?? a.lock_info?.lock_at ?? "") <= now.getTime();

function dueOf(at: unknown, timeZone: string): Assignment["due"] {
  return typeof at === "string" && Number.isFinite(Date.parse(at))
    ? localDue(at, timeZone)
    : undefined;
}

/** Nothing for work the student can't see or can no longer hand in. */
export function assignmentOf(
  a: Raw,
  course: { id: string; name: string },
  now: Date,
  timeZone: string,
): Assignment | undefined {
  if (!a?.id || !a.name || a.published === false || a.workflow_state === "unpublished")
    return undefined;
  const status = statusOf(a);
  if (status === "open" && isOver(a, now)) return undefined;
  const due = dueOf(a.due_at, timeZone);
  const instructions = plainText(a.description);
  return {
    id: `canvas:${course.id}:${a.id}`,
    title: String(a.name),
    course: course.name,
    status,
    ...(due ? { due } : {}),
    ...(instructions ? { instructions } : {}),
  };
}

export function announcementOf(
  n: Raw,
  courses: ReadonlyMap<string, string>,
): SchoolHomework["announcements"] {
  const course = courses.get(String(n?.context_code ?? "").replace(/^course_/, ""));
  const text = [String(n?.title ?? "").trim(), plainText(n?.message)].filter(Boolean).join(": ");
  if (!n?.id || !course || !text) return [];
  const posted = Date.parse(n.posted_at ?? "");
  return [
    {
      id: `canvas:announcement:${n.id}`,
      course,
      text,
      ...(Number.isFinite(posted) ? { postedAt: new Date(posted).toISOString() } : {}),
    },
  ];
}
