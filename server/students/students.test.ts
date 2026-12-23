import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createGatewayServer } from "@hawk2/rook";
import type { AddressInfo } from "node:net";
import { pushAddress, sendDue } from "./alerts.ts";
import { schoolIdentity, studentsHandler } from "./service.ts";
import { createStore, nightOf } from "./store.ts";

let now = 0;
let db: Database;
let url = "";
let stop: () => void;
let store: ReturnType<typeof createStore>;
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
  store = createStore(db, () => now);
  const server = createGatewayServer(
    studentsHandler({
      store,
      alertKey: "public-key",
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

describe("device logins", () => {
  const using = async (login: string, method: string, path: string, body?: unknown) => {
    const reply = await fetch(`${url}/students/${path}`, {
      method,
      headers: { "x-talon-blackbaud-session": login },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: reply.status, body: (await reply.json()) as any };
  };
  const device = async (who: string) => (await call(who, "POST", "device")).body.token as string;
  test("open the same student's plan, and only a hash is stored", async () => {
    const token = await device("a");
    await call("a", "PUT", "plan", { base: 0, data: { from: "phone" }, owner: "student-a" });
    expect((await using(token, "GET", "plan")).body).toMatchObject({
      owner: "student-a",
      data: { from: "phone" },
    });
    expect(JSON.stringify(db.query("SELECT * FROM device").all())).not.toContain(token);
  });
  test("can't make another login, and a made-up one is refused", async () => {
    const token = await device("a");
    expect((await using(token, "POST", "device")).status).toBe(400);
    expect((await using(`talon_${"0".repeat(64)}`, "GET", "plan")).status).toBe(401);
    expect((await call("", "POST", "device")).status).toBe(401);
  });
  test("signing out ends that device only", async () => {
    const [phone, laptop] = [await device("a"), await device("a")];
    await using(phone, "DELETE", "device");
    expect((await using(phone, "GET", "plan")).status).toBe(401);
    expect((await using(laptop, "GET", "plan")).status).toBe(200);
  });
  test("last 60 days from the last use", async () => {
    const token = await device("a");
    for (let i = 0; i < 3; i++) {
      now += 50 * 86_400_000;
      expect((await using(token, "GET", "plan")).status).toBe(200);
    }
    now += 61 * 86_400_000;
    expect((await using(token, "GET", "plan")).status).toBe(401);
  });
});

describe("alerts", () => {
  const address = (name: string) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
    keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) },
  });
  const soon = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
  const phone = async (who: string, name: string) => {
    const { token } = (await call(who, "POST", "device")).body;
    const reply = await fetch(`${url}/students/alerts`, {
      method: "PUT",
      headers: { "x-talon-blackbaud-session": token },
      body: JSON.stringify(address(name)),
    });
    expect(reply.status).toBe(200);
    return token as string;
  };
  const plan = (who: string, base: number, alerts: unknown) =>
    call(who, "PUT", "plan", { base, data: { alerts }, owner: `student-${who}` });
  const deliver = async (answer = async () => true) => {
    const sent: string[] = [];
    await sendDue(store, async (to, text) => {
      sent.push(`${to.endpoint.split("/").at(-1)}: ${text}`);
      return answer();
    });
    return sent.sort();
  };

  test("go to all of a student's devices when due, once, and to nobody else", async () => {
    await phone("a", "a-phone");
    await phone("a", "a-laptop");
    await phone("b", "b-phone");
    await plan("a", 0, [{ at: soon(10), text: "Acids ended" }]);
    expect(await deliver()).toEqual([]);
    now += 10 * 60_000;
    expect(await deliver()).toEqual(["a-laptop: Acids ended", "a-phone: Acids ended"]);
    expect(await deliver()).toEqual([]);
  });
  test("a changed plan replaces what's still to come, and an old alert is dropped", async () => {
    await phone("a", "phone");
    await plan("a", 0, [{ at: soon(10), text: "Old" }]);
    await plan("a", 1, [{ at: soon(20), text: "New" }]);
    now += 10 * 60_000;
    expect(await deliver()).toEqual([]);
    now += 16 * 60_000;
    expect(await deliver()).toEqual([]);
  });
  test("one already due survives a save that lands before it's sent", async () => {
    await phone("a", "phone");
    await plan("a", 0, [{ at: soon(1), text: "Due" }]);
    now += 61_000;
    await plan("a", 1, []);
    expect(await deliver()).toEqual(["phone: Due"]);
  });
  test("stop after signing out, and after the browser drops them", async () => {
    const token = await phone("a", "phone");
    await phone("a", "gone");
    await plan(
      "a",
      0,
      [1, 2, 3].map((n) => ({ at: soon(n), text: `${n}` })),
    );
    await fetch(`${url}/students/device`, {
      method: "DELETE",
      headers: { "x-talon-blackbaud-session": token },
    });
    now += 60_000;
    expect(await deliver(async () => false)).toEqual(["gone: 1"]);
    now += 60_000;
    expect(await deliver()).toEqual([]);
  });
  test("a service that fails once is tried again", async () => {
    await phone("a", "phone");
    await plan("a", 0, [{ at: soon(1), text: "Hi" }]);
    now += 60_000;
    let tries = 0;
    await deliver(async () => {
      if (!tries++) throw new Error("busy");
      return true;
    });
    expect(tries).toBe(2);
  });
  test("only a browser's own push service is accepted, with a device login", async () => {
    expect(pushAddress(address("x"))).toBeDefined();
    const apple = { ...address("x"), endpoint: "https://web.push.apple.com/abc" };
    expect(pushAddress(apple)).toBeDefined();
    for (const endpoint of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evilpush.apple.com/x",
      "https://127.0.0.1/x",
      "https://fcm.googleapis.com:8443/x",
    ])
      expect(pushAddress({ ...address("x"), endpoint })).toBeUndefined();
    expect((await call("a", "PUT", "alerts", address("x"))).status).toBe(400);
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
  test("a bird that landed stays landed when its student starts over or opens another device", async () => {
    const landed = { ...flying, state: "landed", done: 3, planned: 4, rating: 900 };
    const { state: _, ...idle } = { ...flying, done: 0, planned: 0 };
    await call("a", "PUT", "flock", landed);
    now += 60_000;
    await call("a", "PUT", "flock", { ...idle, name: "Loud Heron", look: "rose" });
    const bird = { name: "Loud Heron", state: "landed", height: 0.75, rating: 900, look: "rose" };
    expect(await birds()).toEqual([{ ...bird, you: false }]);
    // The next evening starts empty.
    now += 24 * 3_600_000;
    await call("a", "PUT", "flock", idle);
    expect((await birds()).map((b: any) => b.state)).toEqual(["ready"]);
  });
  test("a landed bird keeps its rating when a device without the report sends it again", async () => {
    const landed = { ...flying, state: "landed", done: 4, planned: 4 };
    await call("a", "PUT", "flock", { ...landed, rating: 900 });
    await call("a", "PUT", "flock", landed);
    expect((await birds())[0]).toMatchObject({ state: "landed", rating: 900 });
    // Another Flight's counts don't borrow it.
    await call("a", "PUT", "flock", { ...landed, done: 1, planned: 1 });
    expect((await birds())[0].rating).toBeUndefined();
  });
  test("a flying bird keeps its place, and still drops when nobody flies it", async () => {
    const { state: _, ...idle } = { ...flying, done: 0, planned: 0 };
    await call("a", "PUT", "flock", flying);
    now += 2 * 3_600_000;
    await call("a", "PUT", "flock", idle);
    expect((await birds())[0]).toMatchObject({ state: "flying", height: 0.25 });
    now += 1.1 * 3_600_000;
    expect(await birds()).toEqual([]);
  });
  test("a finished Flight shows from the saved plan when the student's own app sends none", async () => {
    const { state: _, ...idle } = { ...flying, done: 0, planned: 0 };
    const block = (id: string, state: string) => ({ id, state });
    const flight = {
      roundId: "night-2026-12-22",
      confirmedAt: "2026-12-22T19:22:21-05:00",
      stopTime: "2026-12-23T08:00:00-05:00",
      blocks: [block("a", "done"), block("b", "done")],
      breaks: [],
    };
    await call("a", "PUT", "plan", {
      base: 0,
      data: { state: { flights: [flight] }, runner: null },
      owner: "student-a",
    });
    await call("a", "PUT", "flock", idle);
    const bird = { name: "Quiet Heron", state: "landed", height: 1, you: false };
    expect(await birds()).toEqual([bird]);
    // It stays all night, and is gone the next evening.
    now += 5 * 3_600_000;
    expect(await birds()).toEqual([bird]);
    now += 19 * 3_600_000;
    expect(await birds()).toEqual([]);
    // Nobody shows who hid themselves, and a plan that makes no sense changes nothing.
    now -= 24 * 3_600_000;
    await call("a", "PUT", "flock", { ...idle, shown: false });
    expect(await birds()).toEqual([]);
    await call("b", "PUT", "plan", {
      base: 0,
      data: { state: { flights: [{ confirmedAt: 5 }, null] }, runner: 3 },
      owner: "student-b",
    });
    await call("b", "PUT", "flock", { ...idle, name: "Swift" });
    expect((await birds()).map((b: any) => b.state)).toEqual(["ready"]);
  });
  test("someone with Talon open and no Flight yet shows as getting ready", async () => {
    const { state: _, ...idle } = { ...flying, done: 0, planned: 0 };
    await call("a", "PUT", "flock", idle);
    expect(await birds("b")).toEqual([
      { name: "Quiet Heron", state: "ready", height: 0, you: false },
    ]);
    now += 3.1 * 3_600_000;
    expect(await birds()).toEqual([]);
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
