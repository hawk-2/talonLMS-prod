import { expect, test } from "bun:test";
import { importHomework } from "../../core/live/index.ts";
import { emptyState } from "../../core/records/index.ts";
import type { Send } from "../relay.ts";
import { localInstant } from "../time.ts";
import { canvasHost } from "./canvas-client.ts";
import { filesOf, plainText } from "./canvas-map.ts";
import { CANVAS_KEY, CANVAS_STOPPED, createCanvas } from "./canvas.ts";
import { mergeHomework } from "./merge.ts";

const HOST = "school.instructure.com";
const TOKEN = "1234~madeUpTokenForTests";
const NOW = new Date("2026-12-21T23:00:30Z");

type Answer = {
  status?: number;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
};
type Page = Answer | ((url: URL) => Answer);

/** A made-up Canvas. Pages are looked up by host and path, and anything else is a 404. */
function fake(pages: Record<string, Page>, options: { timeZone?: string; saved?: boolean } = {}) {
  const asked: { url: string; token: boolean }[] = [];
  const kept: Record<string, string> =
    options.saved === false
      ? {}
      : { [CANVAS_KEY]: JSON.stringify({ address: HOST, token: TOKEN }) };
  const send: Send = async (address, headers) => {
    const url = new URL(address);
    asked.push({ url: address, token: JSON.stringify(headers).includes(TOKEN) });
    const page = pages[url.hostname + url.pathname] ?? { status: 404, json: { errors: [] } };
    const {
      status = 200,
      json,
      body,
      headers: extra,
    } = typeof page === "function" ? page(url) : page;
    return new Response(body ?? JSON.stringify(json ?? null), { status, headers: extra });
  };
  const reader = createCanvas({
    connect: async () => send,
    storage: () => ({
      getItem: (key) => kept[key] ?? null,
      setItem: (key, value) => void (kept[key] = value),
      removeItem: (key) => void delete kept[key],
    }),
    now: () => NOW,
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
  });
  return { reader, asked, kept };
}
const api = (path: string) => `${HOST}/api/v1/${path}`;
const self = { [api("users/self")]: { json: { id: "9" } } };
const dead = { status: 401, json: { errors: [{ message: "Invalid access token." }] } };
const chemistry = { json: [{ id: "1", name: "Chemistry" }] };
const essay = {
  id: "7",
  name: "Lab report",
  description: "<p>Write it up.</p>",
  due_at: "2026-12-23T04:59:59Z",
  published: true,
  submission: { workflow_state: "unsubmitted" },
};
const one = (assignment: object): Record<string, Page> => ({
  ...self,
  [api("courses")]: chemistry,
  [api("courses/1/assignments")]: { json: [{ ...essay, ...assignment }] },
  [api("announcements")]: { json: [] },
});
const readOne = async (assignment: object) =>
  (await fake(one(assignment)).reader.read()).assignments[0];

test("only https addresses on instructure.com count as Canvas", () => {
  expect(canvasHost(" School.instructure.com ")).toBe(HOST);
  expect(canvasHost("https://school.instructure.com/courses/1?x=1")).toBe(HOST);
  for (const bad of [
    "http://school.instructure.com",
    "https://instructure.com",
    "https://school.instructure.com.example.com",
    "https://evilinstructure.com",
    "https://example.com/school.instructure.com",
    "https://school.instructure.com@example.com",
    "https://me:pw@school.instructure.com",
    "https://school.instructure.com:8443",
    "javascript:alert(1)//.instructure.com",
    "canvas.school.edu",
    "",
  ])
    expect(canvasHost(bad)).toBeUndefined();
});

test("a token linked before Talon's server checked them is never offered to it", () => {
  const { reader } = fake(self);
  expect(reader.linked()).toBe(true);
  expect(reader.proof()).toBeUndefined();
});

test("linking checks the token first, and never puts it in an address", async () => {
  const { reader, asked, kept } = fake(self, { saved: false });
  expect(reader.linked()).toBe(false);
  await reader.link("https://school.instructure.com/profile", ` ${TOKEN}\n`);
  expect(reader.linked()).toBe(true);
  expect(JSON.parse(kept[CANVAS_KEY]!)).toEqual({ address: HOST, token: TOKEN, vouches: true });
  expect(reader.proof()).toEqual({ address: HOST, token: TOKEN });
  expect(asked).toEqual([{ url: `https://${HOST}/api/v1/users/self`, token: true }]);
  await reader.unlink();
  expect(kept).toEqual({});
});

test("a bad address or token is refused without keeping anything", async () => {
  const { reader, asked, kept } = fake({ [api("users/self")]: dead }, { saved: false });
  await expect(reader.link("canvas.school.edu", TOKEN)).rejects.toThrow(/\.instructure\.com/);
  await expect(reader.link(HOST, "two\r\nlines-of-token")).rejects.toThrow(/whole access token/);
  expect(asked).toEqual([]);
  await expect(reader.link(HOST, TOKEN)).rejects.toThrow("Canvas didn't accept that token.");
  await expect(reader.link("other.instructure.com", TOKEN)).rejects.toThrow("Check the address");
  expect(kept).toEqual({});
});

test("a link the student cancelled isn't kept", async () => {
  const { reader, kept } = fake(self, { saved: false });
  const stop = new AbortController();
  const linking = reader.link(HOST, TOKEN, stop.signal);
  stop.abort();
  await linking.catch(() => {});
  expect(kept).toEqual({});
});

test("reads every page of every class", async () => {
  const { reader, asked } = fake({
    ...self,
    [api("courses")]: {
      json: [
        { id: "1", name: "Chemistry" },
        { id: "2", name: "Art" },
        { id: "3", access_restricted_by_date: true },
      ],
    },
    [api("courses/1/assignments")]: (url) =>
      url.searchParams.get("page") === "2"
        ? { json: [{ ...essay, id: "8", name: "Second page" }] }
        : {
            json: [essay],
            headers: {
              link: `<https://${HOST}/api/v1/courses/1/assignments?page=1>; rel="current",<https://${HOST}/api/v1/courses/1/assignments?page=2>; rel="next"`,
            },
          },
    [api("courses/2/assignments")]: { json: [] },
    [api("announcements")]: {
      json: [
        {
          id: "5",
          title: "Quiz moved",
          message: "<p>Now on <b>Friday</b></p>",
          context_code: "course_1",
          posted_at: "2026-12-20T15:00:00Z",
        },
      ],
    },
  });
  const read = await reader.read();
  expect(read.sources).toEqual([{ id: "canvas", name: "Canvas", ok: true }]);
  expect(read.assignments.map((a) => [a.id, a.title, a.course])).toEqual([
    ["canvas:1:7", "Lab report", "Chemistry"],
    ["canvas:1:8", "Second page", "Chemistry"],
  ]);
  expect(read.announcements).toEqual([
    {
      id: "canvas:announcement:5",
      course: "Chemistry",
      text: "Quiz moved: Now on Friday",
      postedAt: "2026-12-20T15:00:00.000Z",
    },
  ]);
  expect(read.materials).toEqual([{ course: "Chemistry" }, { course: "Art" }]);
  const news = new URL(asked.find((a) => a.url.includes("announcements"))!.url).searchParams;
  expect(news.getAll("context_codes[]")).toEqual(["course_1", "course_2"]);
  expect(news.get("start_date")).toBe("2026-11-21T23:00:30.000Z");
  expect(asked.every((a) => a.token && !a.url.includes(TOKEN))).toBe(true);
  // Neither the token nor the school's address goes along with the homework.
  expect(JSON.stringify(read)).not.toContain(TOKEN);
  expect(JSON.stringify(read)).not.toContain(HOST);
});

test("the token never follows a page or a redirect off Canvas", async () => {
  for (const away of ["https://evil.example/next", `http://${HOST}/api/v1/next`]) {
    const paged = fake({
      ...one({}),
      [api("courses/1/assignments")]: {
        json: [essay],
        headers: { link: `<${away}>; rel="next"` },
      },
    });
    const read = await paged.reader.read();
    expect(read.sources[0]).toMatchObject({ ok: false });
    expect(paged.asked.some((a) => a.url === away)).toBe(false);

    const sent = fake({ [api("courses")]: { status: 302, headers: { location: away } } });
    expect((await sent.reader.read()).sources[0]).toMatchObject({ ok: false });
    expect(sent.asked).toHaveLength(1);
  }
});

test("pages that never end are given up on, and the work isn't called complete", async () => {
  const loop = `<https://${HOST}/api/v1/courses/1/assignments>; rel="next"`;
  const { reader, asked } = fake({
    ...one({}),
    [api("courses/1/assignments")]: { json: [essay], headers: { link: loop } },
  });
  expect((await reader.read()).sources[0]).toMatchObject({ ok: false });
  expect(asked.length).toBeLessThan(20);
});

test("a dead token is dropped, the address stays, and the student is told", async () => {
  const { reader, kept } = fake({ [api("courses")]: dead, [api("users/self")]: dead });
  expect(await reader.read()).toEqual({
    sources: [{ id: "canvas", name: "Canvas", ok: false, message: CANVAS_STOPPED }],
    assignments: [],
    announcements: [],
  });
  expect(reader.linked()).toBe(false);
  expect(reader.stopped()).toBe(true);
  expect(reader.address()).toBe(HOST);
  expect(kept[CANVAS_KEY]).not.toContain(TOKEN);
});

test("a class that refuses the student doesn't end the link or hide the others", async () => {
  const { reader } = fake({
    ...one({}),
    [api("courses")]: {
      json: [
        { id: "2", name: "Closed" },
        { id: "1", name: "Chemistry" },
      ],
    },
    [api("courses/2/assignments")]: dead,
  });
  const read = await reader.read();
  expect(read.sources[0]!.ok).toBe(true);
  expect(read.assignments).toHaveLength(1);
  expect(reader.linked()).toBe(true);
});

test("a class that fails for now keeps the rest and says some is missing", async () => {
  for (const problem of [
    { status: 500, json: {} },
    { status: 403, body: "403 Forbidden (Rate Limit Exceeded)" },
  ]) {
    const { reader } = fake({
      ...one({}),
      [api("courses")]: {
        json: [
          { id: "2", name: "Art" },
          { id: "1", name: "Chemistry" },
        ],
      },
      [api("courses/2/assignments")]: problem,
    });
    const read = await reader.read();
    expect(read.sources[0]).toMatchObject({ ok: false, message: expect.stringMatching(/^Some/) });
    expect(read.assignments).toHaveLength(1);
  }
});

test("a due time keeps its instant across time zones and clock changes", async () => {
  const due = async (due_at: string | null, timeZone: string) =>
    (await fake(one({ due_at }), { timeZone }).reader.read()).assignments[0]!.due;
  const winter = "2026-12-23T04:59:59Z";
  expect(await due(winter, "America/New_York")).toEqual({ date: "2026-12-22", time: "23:59" });
  expect(await due(winter, "America/Los_Angeles")).toEqual({ date: "2026-12-22", time: "20:59" });
  expect(await due(winter, "Asia/Tokyo")).toEqual({ date: "2026-12-23", time: "13:59" });
  expect(await due("2026-07-02T03:59:00Z", "America/New_York")).toEqual({
    date: "2026-07-01",
    time: "23:59",
  });
  expect(await due(null, "America/New_York")).toBeUndefined();
  expect(await due("soon", "America/New_York")).toBeUndefined();
  // The app turns it back into an instant with its own zone, so it has to be read in that one.
  const read = await fake(one({ due_at: winter })).reader.read();
  const { state } = importHomework(emptyState(), read, NOW, localInstant);
  expect(state.assignments[0]!.dueAt).toBe("2026-12-23T04:59:00.000Z");
});

test("hand-in states become open, submitted or returned", async () => {
  const status = async (submission: object) => (await readOne({ submission }))?.status;
  const at = "2026-12-20T00:00:00Z";
  expect(await status({ workflow_state: "unsubmitted" })).toBe("open");
  expect(await status({ workflow_state: "submitted", submitted_at: at })).toBe("submitted");
  expect(await status({ workflow_state: "pending_review", submitted_at: at })).toBe("submitted");
  expect(await status({ workflow_state: "graded", submitted_at: at, score: 9 })).toBe("returned");
  expect(await status({ workflow_state: "graded", score: 9 })).toBe("returned");
  expect(await status({ workflow_state: "graded", score: 0, missing: true })).toBe("open");
  expect(await status({ workflow_state: "graded", submitted_at: at, redo_request: true })).toBe(
    "open",
  );
  expect(await status({ workflow_state: "unsubmitted", excused: true })).toBe("returned");
});

test("work nobody can see or hand in is left out", async () => {
  const past = "2026-12-01T00:00:00Z";
  const later = "2027-01-04T00:00:00Z";
  expect(await readOne({ published: false })).toBeUndefined();
  expect(await readOne({ locked_for_user: true, lock_at: past })).toBeUndefined();
  expect(await readOne({ locked_for_user: true, unlock_at: later, lock_at: null })).toBeDefined();
  // Handed in before it closed, which a finished block still wants to know.
  const submission = { workflow_state: "submitted", submitted_at: past };
  expect(await readOne({ locked_for_user: true, lock_at: past, submission })).toMatchObject({
    status: "submitted",
  });
});

test("a description becomes plain text", () => {
  expect(
    plainText(
      `<style>p{}</style><h2>Do&nbsp;this</h2>\n<ul><li>Read &lt;b&gt; &amp; <em>answer</em></li>
      <li>See <a href="https://example.com/a?b=1&amp;c=2">the sheet</a></li></ul>
      <p>Solve <img class="equation_image" data-equation-content="x&lt;2"> &#8217;til &#x2019;done</p>
      <a href="https://school.instructure.com/courses/1">Home</a><script>alert(1)</script>`,
    ),
  ).toBe(
    "Do this\nRead <b> & answer\nSee the sheet (https://example.com/a?b=1&c=2)\nSolve x<2 ’til ’done\nHome",
  );
  expect(plainText(null)).toBe("");
  expect(plainText("&#99999999; &#1114112; &nope;")).toBe("&#99999999; &#1114112; &nope;");
});

test("lists attached and linked files once, and only the school's own", () => {
  const description = `
    <a title="Limits.pdf" href="https://${HOST}/courses/1/files/22/download?verifier=x&amp;wrap=1">open</a>
    <a href="/courses/1/files/23?wrap=1">Rubric &amp; notes</a>
    <a href="https://${HOST}/files/22">again</a>
    <a href="https://evil.example/files/24">elsewhere</a>
    <a href="/courses/1/files/folder/x">a folder</a>`;
  expect(
    filesOf({ description, attachments: [{ id: "30", display_name: "Map.docx" }] }, HOST),
  ).toEqual([
    { id: "canvas:file:30", name: "Map.docx" },
    { id: "canvas:file:22", name: "Limits.pdf" },
    { id: "canvas:file:23", name: "Rubric & notes" },
  ]);
});

test("an assignment's page lists its files", async () => {
  const { reader } = fake({
    ...self,
    [api("courses/1/assignments/7")]: {
      json: { ...essay, description: '<p>Read <a href="/files/22">this</a></p>' },
    },
  });
  expect(await reader.assignment("canvas:1:7")).toEqual({
    instructions: "Read this",
    resources: ["this"],
    files: [{ id: "canvas:file:22", name: "this" }],
  });
  await expect(reader.assignment("canvas:1/../../users/self:7")).rejects.toThrow();
});

const stored = (location: string, more: Record<string, Page> = {}) =>
  fake({
    ...self,
    [api("files/22")]: { json: { id: "22", size: 3, url: `https://${HOST}/files/22/download` } },
    [`${HOST}/files/22/download`]: { status: 302, headers: { location } },
    ...more,
  });

test("a file is followed to where it's stored without the token", async () => {
  const { reader, asked } = stored("https://files.example/a", {
    "files.example/a": { status: 302, headers: { location: `https://${HOST}/back` } },
    [`${HOST}/back`]: { body: new Uint8Array([1, 2, 3]) },
  });
  expect(await reader.file("canvas:file:22")).toEqual(new Uint8Array([1, 2, 3]));
  // Once the trail has left Canvas, coming back doesn't bring the token out again.
  expect(asked.map((a) => a.token)).toEqual([true, true, false, false]);
});

test("a file that's unencrypted, locked or too big isn't read", async () => {
  const plain = stored("http://files.example/a");
  await expect(plain.reader.file("canvas:file:22")).rejects.toThrow();
  expect(plain.asked).toHaveLength(2);
  const denied = fake({ ...self, [api("files/22")]: { status: 403, json: {} } });
  expect(await denied.reader.file("canvas:file:22")).toBeUndefined();
  const big = fake({
    ...self,
    [api("files/22")]: { json: { size: 21 * 1024 * 1024, url: `https://${HOST}/f` } },
  });
  expect(await big.reader.file("canvas:file:22")).toBeUndefined();
  expect(big.asked).toHaveLength(1);
  // One that lies about its size is stopped on the way.
  const liar = stored("https://files.example/a", {
    "files.example/a": { body: new Uint8Array(21 * 1024 * 1024) },
  });
  expect(await liar.reader.file("canvas:file:22")).toBeUndefined();
});

test("one account's failure leaves the others' homework in place", async () => {
  const good = await fake(one({})).reader.read();
  const failed = {
    sources: [{ id: "corvus", name: "Blackbaud", ok: false, message: "No." }],
    assignments: [],
    announcements: [],
  };
  const start = importHomework(
    emptyState(),
    {
      sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
      assignments: [
        {
          id: "corvus:1",
          title: "Acids",
          course: "Chemistry",
          status: "open",
          due: { date: "2026-12-22" },
        },
      ],
      announcements: [],
    },
    NOW,
    localInstant,
  ).state;
  const merged = mergeHomework([failed, good]);
  expect(merged.sources.map((s) => [s.id, s.ok])).toEqual([
    ["corvus", false],
    ["canvas", true],
  ]);
  const { state } = importHomework(start, merged, NOW, localInstant);
  expect(state.assignments.map((a) => a.id)).toEqual(["corvus:1", "canvas:1:7"]);
});
