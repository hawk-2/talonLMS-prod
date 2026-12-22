import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createGatewayServer } from "@hawk2/rook";
import type { AddressInfo } from "node:net";
import { schoolIdentity, studentsHandler } from "./service.ts";
import { createStore, nightOf } from "./store.ts";

let now = 0;
let db: Database;
let url = "";
let stop: () => void;
const row = (seq: number, what = "Tapped") => ({
  seq,
  at: "2026-12-22T23:00:00Z",
  what,
  work: "",
  detail: "Start now",
});
const flying = { name: "Quiet Heron", shown: true, state: "flying", done: 1, planned: 4 };

beforeEach(async () => {
  now = Date.parse("2026-12-22T21:00:00-05:00");
  db = new Database(":memory:");
  const server = createGatewayServer(
    studentsHandler({
      store: createStore(db, () => now),
      identify: async (s) => (s.startsWith("student-") ? s : null),
      origins: [],
      now: () => now,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stop = () => server.close();
});
afterEach(() => stop());

async function call(who: string, method: string, path: string, body?: unknown) {
  const reply = await fetch(`${url}/students/${path}`, {
    method,
    headers: who ? { "x-talon-blackbaud-session": `student-${who}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: reply.status, body: (await reply.json()) as any };
}

describe("test logs", () => {
  test("a batch sent twice is kept once, and two devices don't clash", async () => {
    await call("a", "POST", "log", { device: "phone", rows: [row(0), row(1)] });
    await call("a", "POST", "log", { device: "phone", rows: [row(1), row(2)] });
    await call("a", "POST", "log", { device: "laptop", rows: [row(0)] });
    expect(db.query("SELECT count(*) AS n FROM log").get()).toEqual({ n: 4 });
  });
  test("deleting removes only that student's log", async () => {
    await call("a", "POST", "log", { device: "x", rows: [row(0)] });
    await call("b", "POST", "log", { device: "x", rows: [row(0)] });
    await call("a", "DELETE", "log");
    expect(db.query("SELECT student FROM log").all()).toEqual([{ student: "student-b" }]);
  });
  test("needs a school sign-in and well-formed rows", async () => {
    expect((await call("", "POST", "log", { device: "x", rows: [] })).status).toBe(401);
    expect((await call("a", "POST", "log", { device: "x", rows: [{ seq: -1 }] })).status).toBe(400);
    expect((await call("a", "POST", "log", "nope")).status).toBe(400);
  });
});

describe("plans", () => {
  const put = (who: string, base: number, data: unknown, owner = `student-${who}`) =>
    call(who, "PUT", "plan", { base, data, owner });
  test("a second device gets the first one's plan", async () => {
    expect((await call("a", "GET", "plan")).body).toEqual({
      owner: "student-a",
      revision: 0,
      data: null,
    });
    expect((await put("a", 0, { screen: "planning" })).body.revision).toBe(1);
    expect((await call("a", "GET", "plan")).body.data).toEqual({ screen: "planning" });
    expect((await call("b", "GET", "plan")).body.data).toBeNull();
  });
  test("a save over an older copy is refused and returns the newer one", async () => {
    await put("a", 0, { from: "phone" });
    const late = await put("a", 0, { from: "laptop" });
    expect(late).toMatchObject({ status: 409, body: { revision: 1, data: { from: "phone" } } });
    expect((await put("a", 1, { from: "laptop" })).body.revision).toBe(2);
  });
  test("a plan made by someone else on a shared computer is refused", async () => {
    expect((await put("b", 0, { from: "a" }, "student-a")).status).toBe(403);
    expect((await call("b", "GET", "plan")).body.data).toBeNull();
  });
});

describe("Flock", () => {
  const birds = async (who = "") => (await call(who, "GET", "flock")).body.birds;
  test("shows name, state and height, and nothing that identifies the student", async () => {
    await call("a", "PUT", "flock", { ...flying, rating: 900 });
    expect(await birds()).toEqual([
      { name: "Quiet Heron", state: "flying", height: 0.25, you: false },
    ]);
    expect((await birds("a"))[0].you).toBe(true);
  });
  test("a hawk's color shows to everyone, and nothing but a color name is kept", async () => {
    await call("a", "PUT", "flock", { ...flying, look: "lagoon" });
    expect((await birds("b"))[0].look).toBe("lagoon");
    expect((await call("a", "GET", "flock")).body.you.look).toBe("lagoon");
    expect((await call("a", "PUT", "flock", { ...flying, look: "<img>" })).status).toBe(400);
  });
  test("the rating shows after landing, in landing order", async () => {
    await call("a", "PUT", "flock", { ...flying, name: "Zed", state: "landed", rating: 900 });
    now += 60_000;
    await call("b", "PUT", "flock", { ...flying, name: "Abe", state: "landed" });
    now += 60_000;
    await call("a", "PUT", "flock", { ...flying, name: "Zed", state: "landed", rating: 1200 });
    expect((await birds()).map((b: any) => [b.name, b.rating])).toEqual([
      ["Zed", 1200],
      ["Abe", undefined],
    ]);
  });
  test("hiding takes the bird away but keeps the name", async () => {
    await call("a", "PUT", "flock", flying);
    const hidden = await call("a", "PUT", "flock", { ...flying, shown: false });
    expect(hidden.body).toEqual({ you: { name: "Quiet Heron", shown: false }, birds: [] });
  });
  test("names can't be taken, blank, long or odd", async () => {
    await call("a", "PUT", "flock", flying);
    const taken = await call("b", "PUT", "flock", { ...flying, name: "quiet  heron" });
    expect(taken.status).toBe(409);
    expect(taken.body.error).toContain("already has");
    for (const name of ["", " ", "x", "y".repeat(200), "<b>hi</b>", "a\u200bb"])
      expect((await call("b", "PUT", "flock", { ...flying, name })).status).toBe(400);
  });
  test("an abandoned Flight drops after three hours, and the night ends at 8 AM", async () => {
    await call("a", "PUT", "flock", flying);
    await call("b", "PUT", "flock", { ...flying, name: "Swift", state: "landed" });
    now += 3.1 * 3_600_000;
    expect((await birds()).map((b: any) => b.name)).toEqual(["Swift"]);
    now = Date.parse("2026-12-23T07:59:00-05:00");
    expect(await birds()).toHaveLength(1);
    now = Date.parse("2026-12-23T08:01:00-05:00");
    expect(await birds()).toHaveLength(0);
    expect(nightOf(now)).not.toBe(nightOf(now - 120_000));
  });
  test("joining needs a school sign-in, and looking doesn't", async () => {
    expect((await call("", "PUT", "flock", flying)).status).toBe(401);
    expect((await call("", "GET", "flock")).status).toBe(200);
  });
});

test("one student can't flood the service", async () => {
  let last = 200;
  for (let i = 0; i < 91; i++) last = (await call("a", "GET", "plan")).status;
  expect(last).toBe(429);
  expect((await call("b", "GET", "plan")).status).toBe(200);
});

test("the school is asked once, and only a scrambled id comes back", async () => {
  let asked = 0;
  const answer = { status: 200 };
  const ask = (async () => (
    asked++,
    Response.json({ student: "12345" }, { status: answer.status })
  )) as unknown as typeof fetch;
  const identify = schoolIdentity("https://school.test", "secret", ask, () => now);
  const id = await identify("session-1");
  expect(id).toHaveLength(64);
  expect(id).not.toContain("12345");
  expect(await identify("session-1")).toBe(id);
  expect(asked).toBe(1);
  expect(await identify("session-2")).toBe(id);
  answer.status = 401;
  expect(await identify("session-3")).toBeNull();
  answer.status = 503;
  expect(identify("session-4")).rejects.toThrow();
});
