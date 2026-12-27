import { expect, test } from "bun:test";
import { importHomework } from "../../core/live/index.ts";
import type { State } from "../../core/records/index.ts";
import { createGoogleReader, dueOf, readAnswer } from "./google.ts";

const NOW = Date.parse("2026-12-24T18:00:00Z");
const SCOPES = ["courses.readonly", "coursework.me.readonly", "announcements.readonly"].map(
  (name) => `https://www.googleapis.com/auth/classroom.${name}`,
);
type Reply = { status?: number; json?: unknown };
type Answer = (path: string, query: URLSearchParams) => Reply | undefined;

/** A reader with a pretend Google. Anything `answer` leaves out is an empty list. */
function setUp(answer: Answer, { linked = true, until = NOW + 1000, google = "id" } = {}) {
  const kept = new Map<string, string>();
  if (linked) kept.set("talon-google", JSON.stringify({ token: "tok", until }));
  const calls: { url: URL; init?: RequestInit }[] = [];
  let running = 0;
  let most = 0;
  const reader = createGoogleReader({
    now: () => NOW,
    timeZone: () => "America/New_York",
    storage: () => ({
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
      removeItem: (key) => void kept.delete(key),
    }),
    async fetch(address, init) {
      const url = new URL(address, "https://talon.example");
      calls.push({ url, init });
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running--;
      init?.signal?.throwIfAborted();
      if (url.pathname === "/signin/config.json") return Response.json({ google });
      const reply = answer(url.pathname.replace("/v1/", ""), url.searchParams) ?? {};
      return Response.json(reply.json ?? {}, { status: reply.status ?? 200 });
    },
  });
  return { reader, calls, kept, most: () => most };
}

const courses = {
  json: {
    courses: [
      { id: "1", name: "Biology" },
      { id: "2", name: "Art" },
    ],
  },
};
const work = (id: string, more = {}) => ({ id, title: `Work ${id}`, ...more });

test("maps classes, work, states and announcements with the helper's ids", async () => {
  const { reader, calls } = setUp((path) => {
    if (path === "courses") return courses;
    if (path === "courses/1/courseWork")
      return {
        json: {
          courseWork: [
            work("10", {
              description: "Read it.",
              dueDate: { year: 2026, month: 12, day: 30 },
              dueTime: { hours: 4, minutes: 59 },
              materials: [
                { driveFile: { driveFile: { title: "Cells.pdf" } } },
                { link: { url: "https://example.com/a" } },
              ],
            }),
            work("11"),
            work("12"),
            work("13"),
            { id: "14", title: " " },
          ],
        },
      };
    if (path === "courses/1/courseWork/-/studentSubmissions")
      return {
        json: {
          studentSubmissions: [
            { courseWorkId: "10", state: "CREATED" },
            { courseWorkId: "11", state: "TURNED_IN" },
            { courseWorkId: "12", state: "RETURNED" },
            { courseWorkId: "13", state: "RECLAIMED_BY_STUDENT" },
          ],
        },
      };
    if (path === "courses/1/announcements")
      return {
        json: {
          announcements: [
            { id: "20", text: "Test Friday", creationTime: "2026-12-20T10:00:00Z" },
            { id: "21", text: "Old", creationTime: "2026-10-01T10:00:00Z" },
          ],
        },
      };
  });
  const school = await reader.read();
  expect(school.sources).toEqual([{ id: "merlin", name: "Google Classroom", ok: true }]);
  expect(school.assignments.map((a) => [a.id, a.course, a.status])).toEqual([
    ["merlin:1:10", "Biology", "open"],
    ["merlin:1:11", "Biology", "submitted"],
    ["merlin:1:12", "Biology", "returned"],
    ["merlin:1:13", "Biology", "open"],
  ]);
  expect(school.assignments[0]).toMatchObject({
    due: { date: "2026-12-29", time: "23:59" },
    instructions: "Read it.\nCells.pdf\nhttps://example.com/a",
  });
  expect(school.announcements).toEqual([
    {
      id: "merlin:1:20",
      course: "Biology",
      text: "Test Friday",
      postedAt: "2026-12-20T10:00:00.000Z",
    },
  ]);
  expect(school.materials).toEqual([{ course: "Biology" }, { course: "Art" }]);
  // The login goes in the header and nowhere else.
  for (const { url, init } of calls) {
    expect(url.origin).toBe("https://classroom.googleapis.com");
    expect(url.href).not.toContain("tok");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
  }
  expect(calls[0]!.url.searchParams.get("courseStates")).toBe("ACTIVE");
});

test("due dates move from UTC to the student's day, and a bare date stays put", () => {
  const dueDate = { year: 2026, month: 7, day: 1 };
  expect(dueOf({ dueDate, dueTime: {} }, "America/New_York")).toEqual({
    date: "2026-06-30",
    time: "20:00",
  });
  expect(dueOf({ dueDate, dueTime: { hours: 20 } }, "Asia/Tokyo")).toEqual({
    date: "2026-07-02",
    time: "05:00",
  });
  expect(dueOf({ dueDate }, "America/New_York")).toEqual({ date: "2026-07-01" });
  expect(dueOf({}, "UTC")).toBeUndefined();
});

test("follows every page, and stops at the limit", async () => {
  const { reader, calls } = setUp((path, query) => {
    if (path === "courses") return { json: { courses: [{ id: "1", name: "Biology" }] } };
    const page = Number(query.get("pageToken") ?? 0);
    if (path === "courses/1/courseWork")
      return {
        json: {
          courseWork: [work(`w${page}`)],
          ...(page < 2 ? { nextPageToken: `${page + 1}` } : {}),
        },
      };
    // Never ends.
    if (path === "courses/1/courseWork/-/studentSubmissions")
      return {
        json: {
          studentSubmissions: page === 1 ? [{ courseWorkId: "w1", state: "TURNED_IN" }] : [],
          nextPageToken: `${page + 1}`,
        },
      };
  });
  const school = await reader.read();
  // Work whose state was past the limit is left out, since it may be done already.
  expect(school.assignments.map((a) => [a.id, a.status])).toEqual([["merlin:1:w1", "submitted"]]);
  const asked = (end: string) => calls.filter(({ url }) => url.pathname.endsWith(end)).length;
  expect(asked("/courseWork")).toBe(3);
  expect(asked("/studentSubmissions")).toBe(10);
});

test("stops at old announcements, and limits classes and requests at once", async () => {
  const { reader, calls, most } = setUp((path) => {
    if (path === "courses")
      return {
        json: { courses: Array.from({ length: 80 }, (_, i) => ({ id: `${i}`, name: `C${i}` })) },
      };
    if (path.endsWith("announcements"))
      return {
        json: {
          announcements: [{ id: "1", text: "Old", updateTime: "2026-01-01T00:00:00Z" }],
          nextPageToken: "more",
        },
      };
  });
  expect((await reader.read()).materials).toHaveLength(60);
  expect(calls).toHaveLength(1 + 60 * 3);
  expect(most()).toBe(6);
});

test("a class Google refuses doesn't lose the others or its own earlier homework", async () => {
  const { reader } = setUp((path) => {
    if (path === "courses") return courses;
    if (path.startsWith("courses/2/")) return { status: 403 };
    if (path === "courses/1/courseWork")
      return {
        json: { courseWork: [work("10", { dueDate: { year: 2026, month: 12, day: 28 } })] },
      };
  });
  const school = await reader.read();
  expect(school.assignments.map((a) => a.id)).toEqual(["merlin:1:10"]);
  expect(school.sources).toEqual([
    {
      id: "merlin",
      name: "Google Classroom",
      ok: false,
      message: "Talon couldn't read Art on Google.",
    },
  ]);
  const before = {
    assignments: [
      { id: "merlin:2:5", title: "Sketch", course: "Art", source: "school", schoolStatus: "open" },
    ],
    estimates: [],
    finishedWork: [],
    sources: [],
  } as unknown as State;
  const { state } = importHomework(before, school, new Date(NOW), (local) => `${local}:00Z`);
  expect(state.assignments.map((a) => a.id).sort()).toEqual(["merlin:1:10", "merlin:2:5"]);
});

test("private announcements alone don't fail a class", async () => {
  const { reader } = setUp((path) =>
    path === "courses" ? courses : path.endsWith("announcements") ? { status: 403 } : undefined,
  );
  expect((await reader.read()).sources[0]!.ok).toBe(true);
});

test("a school that blocks everything is named as the likely reason", async () => {
  const all = await setUp(() => ({ status: 403 })).reader.read();
  const each = await setUp((p) => (p === "courses" ? courses : { status: 403 })).reader.read();
  for (const school of [all, each]) expect(school.sources[0]!.message).toContain("Your school");
});

test("a login Google refuses is dropped and asks to be linked again", async () => {
  const { reader, calls, kept } = setUp((path) => (path === "courses" ? courses : { status: 401 }));
  const school = await reader.read();
  expect(school).toEqual({
    sources: [
      {
        id: "merlin",
        name: "Google Classroom",
        ok: false,
        message: "Google's sign-in ran out. Link it again.",
      },
    ],
    assignments: [],
    announcements: [],
  });
  expect([reader.linked(), reader.stopped()]).toEqual([false, true]);
  expect(JSON.parse(kept.get("talon-google")!)).toEqual({ token: "", until: 0 });
  const asked = calls.length;
  await reader.read();
  expect(calls).toHaveLength(asked);
});

test("a login past its hour isn't sent", async () => {
  const { reader, calls } = setUp(() => undefined, { until: NOW - 1 });
  expect((await reader.read()).sources[0]!.message).toContain("ran out");
  expect([reader.linked(), reader.stopped()]).toEqual([false, true]);
  await expect(reader.assignment("merlin:1:2")).rejects.toThrow("ran out");
  expect(calls).toEqual([]);
});

test("reading never throws, with no link, no connection or storage that's unusable", async () => {
  expect((await setUp(() => undefined, { linked: false }).reader.read()).sources[0]!.ok).toBe(
    false,
  );
  const offline = setUp(() => {
    throw new TypeError("offline");
  });
  expect((await offline.reader.read()).sources[0]!.message).toContain("couldn't read");
  offline.kept.set("talon-google", "{");
  expect(offline.reader.linked()).toBe(false);
});

test("signing out during a read doesn't bring the homework back", async () => {
  const { reader, calls, kept } = setUp((path) => (path === "courses" ? courses : undefined));
  const reading = reader.read();
  await reader.unlink();
  expect((await reading).sources[0]!.ok).toBe(false);
  expect(kept.size).toBe(0);
  const revoke = calls.find(({ url }) => url.host === "oauth2.googleapis.com")!;
  expect(revoke.url.search).toBe("");
  expect(String(revoke.init!.body)).toBe("token=tok");
});

test("one assignment lists its files by name and can't open them", async () => {
  const { reader } = setUp((path) =>
    path === "courses/1/courseWork/10"
      ? {
          json: work("10", {
            description: "Read it.",
            materials: [{ driveFile: { driveFile: { title: "Cells.pdf" } } }],
          }),
        }
      : { status: 404 },
  );
  expect(await reader.assignment("merlin:1:10")).toEqual({
    instructions: "Read it.",
    resources: ["Cells.pdf"],
  });
  await expect(reader.assignment("corvus:1")).rejects.toThrow();
  await expect(reader.assignment("merlin:1:11")).rejects.toThrow("Try again");
  expect(await reader.file("x")).toBeUndefined();
});

test("ready only when the site has a client id", async () => {
  expect(await setUp(() => undefined).reader.ready()).toBe(true);
  expect(await setUp(() => undefined, { google: "" }).reader.ready()).toBe(false);
});

test("Google's answer has to grant everything Talon asked for", () => {
  const answer = (more: Record<string, string>) =>
    readAnswer(new URLSearchParams({ access_token: "a.b-c", expires_in: "3600", ...more }), NOW);
  expect(answer({ scope: ["openid", ...SCOPES].join(" ") })).toEqual({
    token: "a.b-c",
    until: NOW + 3540_000,
  });
  // Google's note about who linked is kept only if it was made for this sign-in.
  const made = (nonce: string) =>
    `x.${Buffer.from(JSON.stringify({ sub: "1", nonce })).toString("base64url")}.y`;
  const noted = (id_token: string) =>
    readAnswer(
      new URLSearchParams({ access_token: "a", scope: SCOPES.join(" "), id_token }),
      NOW,
      "mine",
    ).note;
  expect(noted(made("mine"))).toBe(made("mine"));
  for (const other of [made("other"), "", "x", "x.!.y"]) expect(noted(other)).toBeUndefined();
  // Google's other name for the coursework access counts, but nothing wider does.
  const renamed = (name: string) => SCOPES.join(" ").replace("coursework.me.readonly", name);
  expect(answer({ scope: renamed("student-submissions.me.readonly") }).token).toBe("a.b-c");
  expect(() => answer({ scope: renamed("student-submissions.students.readonly") })).toThrow(
    "every box",
  );
  expect(() => answer({ scope: SCOPES.slice(1).join(" ") })).toThrow("every box");
  expect(() => answer({ scope: SCOPES.join(" "), access_token: "" })).toThrow("didn't work");
  expect(() => answer({ error: "access_denied" })).toThrow("permission");
  expect(() => answer({ error: "admin_policy_enforced" })).toThrow("school blocks");
});
