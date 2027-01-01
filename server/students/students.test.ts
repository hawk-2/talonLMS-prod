import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createGatewayServer } from "@hawk2/rook";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
      identifyGoogle: async (note) => (note.startsWith("google-") ? note : null),
      identifyCanvas: async (address, token) =>
        token.startsWith("good-") ? `canvas-${address}-${token.slice(5)}` : null,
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

describe("Google Classroom without Blackbaud", () => {
  const ask = async (method: string, path: string, login = "", body?: unknown) => {
    const reply = await fetch(`${url}/students/${path}`, {
      method,
      headers: login ? { "x-talon-blackbaud-session": login } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: reply.status, body: (await reply.json()) as any };
  };
  const google = (who: string, more: object = {}) =>
    ask("POST", "device", "", { google: `google-${who}`, ...more });
  const blackbaud = (who: string, more: object = {}) =>
    ask("POST", "device", `student-${who}`, more);
  const plan = async (login: string) => (await ask("GET", "plan", login)).body;
  const save = (login: string, owner: string, data: object) =>
    ask("PUT", "plan", login, { base: 0, data, owner });

  test("saves a plan, sets alerts and joins the Flock on two devices", async () => {
    const phone = (await google("g")).body.token;
    const laptop = (await google("g")).body.token;
    await save(phone, "google-g", { from: "phone" });
    expect(await plan(laptop)).toMatchObject({ owner: "google-g", data: { from: "phone" } });
    expect((await ask("PUT", "flock", laptop, flying)).body.you.name).toBe("Quiet Heron");
    const address = {
      endpoint: "https://fcm.googleapis.com/fcm/send/g",
      keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) },
    };
    expect((await ask("PUT", "alerts", phone, address)).status).toBe(200);
    expect((await google("h")).body.token).toMatch(/^talon_/);
    expect(await plan((await google("h")).body.token)).toMatchObject({ data: null });
  });
  test("a Canvas token works the same way, and is never saved", async () => {
    const canvas = (token: string, more: object = {}) =>
      ask("POST", "device", "", { canvas: { address: "a.test", token }, ...more });
    const phone = (await canvas("good-n")).body.token;
    const laptop = (await canvas("good-n")).body.token;
    await save(phone, "canvas-a.test-n", { from: "phone" });
    expect(await plan(laptop)).toMatchObject({ data: { from: "phone" } });
    const before = (await blackbaud("a")).body.token;
    expect((await canvas("good-n", { before, others: true })).body).toEqual({ ask: true });
    // A refused token gets nothing, even beside a good session, and it isn't a login by itself.
    expect((await canvas("made-up")).status).toBe(401);
    const beside = { canvas: { address: "a.test", token: "made-up" } };
    expect((await ask("POST", "device", "student-a", beside)).status).toBe(401);
    expect((await ask("GET", "plan", "good-n")).status).toBe(401);
    for (const odd of [null, 1, {}, { address: "a.test" }, { address: 1, token: "good-n" }])
      expect((await ask("POST", "device", "", { canvas: odd })).status).toBe(401);
    expect(Buffer.from(db.serialize()).includes("good-n")).toBe(false);
  });
  test("a note Google didn't sign gets nothing, even beside a good session", async () => {
    expect((await ask("POST", "device", "", { google: "made up" })).status).toBe(401);
    expect((await ask("POST", "device", "student-a", { google: "made up" })).status).toBe(401);
    expect((await ask("GET", "plan", "google-g")).status).toBe(401);
  });
  test("adding Google keeps a Blackbaud student's plan, bird and log, on a new phone too", async () => {
    const before = (await blackbaud("a")).body.token;
    await save(before, "student-a", { from: "blackbaud" });
    await call("a", "PUT", "flock", flying);
    await call("a", "POST", "log", { device: "x", rows: [row(0)] });
    expect((await google("g", { before, others: true })).body).toEqual({ ask: true });
    // Asking changes nothing.
    expect(db.query("SELECT * FROM joined").all()).toEqual([]);
    const { token, how } = (await google("g", { before, others: true, join: true })).body;
    expect(how).toBe("joined");
    expect(await plan(token)).toMatchObject({ owner: "student-a", data: { from: "blackbaud" } });
    expect((await ask("GET", "plan", before)).status).toBe(401);
    const phone = (await google("g")).body.token;
    expect(await plan(phone)).toMatchObject({ owner: "student-a", data: { from: "blackbaud" } });
    expect(store.readFlock("student-a").you?.name).toBe("Quiet Heron");
    // Google's login ends every hour, and linking it again doesn't make another device.
    expect((await google("g", { before: phone, others: true })).body).toEqual({
      token: phone,
      how: "same",
    });
  });
  test("adding Blackbaud keeps a Google student's plan, bird and log", async () => {
    const before = (await google("g")).body.token;
    await save(before, "google-g", { from: "google" });
    await ask("PUT", "flock", before, flying);
    await ask("POST", "log", before, { device: "x", rows: [row(0)] });
    const { token } = (await blackbaud("a", { before, others: true, join: true })).body;
    expect(await plan(token)).toMatchObject({ owner: "google-g", data: { from: "google" } });
    // The school session opens it as well.
    expect((await call("a", "GET", "plan")).body).toMatchObject({ owner: "google-g" });
    expect((await call("a", "GET", "flock")).body.you.name).toBe("Quiet Heron");
  });
  test("when both have a plan, the linked account's is used and the other row isn't erased", async () => {
    const before = (await blackbaud("a")).body.token;
    await save(before, "student-a", { from: "blackbaud" });
    await call("a", "PUT", "flock", flying);
    await call("a", "POST", "log", { device: "x", rows: [row(0)] });
    const other = (await google("g")).body.token;
    await save(other, "google-g", { from: "google" });
    await ask("PUT", "flock", other, { ...flying, name: "Night Owl" });
    const { token } = (await google("g", { before, others: true, join: true })).body;
    expect(await plan(token)).toMatchObject({ owner: "google-g", data: { from: "google" } });
    expect((await call("a", "GET", "plan")).body.owner).toBe("google-g");
    expect(db.query("SELECT student FROM plan ORDER BY student").all()).toEqual([
      { student: "google-g" },
      { student: "student-a" },
    ]);
    // One student is one bird, and the log follows them.
    expect(db.query("SELECT name FROM flock").all()).toEqual([{ name: "Night Owl" }]);
    expect(db.query("SELECT student FROM log").all()).toEqual([{ student: "google-g" }]);
  });
  test("a third account joins the same student", async () => {
    const first = (await google("g")).body.token;
    await save(first, "google-g", { from: "google" });
    const second = (await blackbaud("a", { before: first, others: true, join: true })).body.token;
    const third = (await google("h", { before: second, others: true, join: true })).body.token;
    expect((await plan(third)).owner).toBe("google-g");
    // Joining into someone with a plan of their own moves every account.
    const own = (await google("z")).body.token;
    await save(own, "google-z", { from: "z" });
    await google("z", { before: third, others: true, join: true });
    for (const login of [
      (await google("g")).body.token,
      (await google("h")).body.token,
      (await blackbaud("a")).body.token,
    ])
      expect((await plan(login)).owner).toBe("google-z");
  });
  test("someone else on a shared computer gets their own plan and ends the last login", async () => {
    const before = (await google("g")).body.token;
    await save(before, "google-g", { from: "google" });
    for (const reply of [
      await google("h", { before, others: false }),
      await blackbaud("b", { before, others: true, join: false }),
    ])
      expect(await plan(reply.body.token)).toMatchObject({ data: null });
    expect((await ask("GET", "plan", before)).status).toBe(401);
    expect(await plan((await google("g")).body.token)).toMatchObject({ data: { from: "google" } });
  });
  test("nobody can join a student without that student's login", async () => {
    await save((await blackbaud("a")).body.token, "student-a", { from: "blackbaud" });
    for (const before of ["student-a", `talon_${"0".repeat(64)}`]) {
      const { token } = (await google("g", { before, others: true, join: true })).body;
      expect((await plan(token)).owner).toBe("google-g");
    }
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
  test("keep the service up while one is waiting for a device that wants it", async () => {
    expect(store.alertWaiting()).toBe(false);
    await plan("a", 0, [{ at: soon(10), text: "Acids ended" }]);
    // No device asked for alerts yet, so there's nobody to send it to.
    expect(store.alertWaiting()).toBe(false);
    await phone("a", "phone");
    expect(store.alertWaiting()).toBe(true);
    now += 10 * 60_000;
    expect(store.alertWaiting()).toBe(true);
    await deliver();
    expect(store.alertWaiting()).toBe(false);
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

test("requests that arrive together ask the school once, and a failure isn't kept", async () => {
  let asked = 0;
  let status = 503;
  const ask = (async () => {
    asked++;
    await Bun.sleep(5);
    return Response.json({ student: "12345" }, { status });
  }) as unknown as typeof fetch;
  const identify = schoolIdentity("https://school.test", "secret", ask, () => now);
  const failed = await Promise.allSettled([identify("session-1"), identify("session-1")]);
  expect(failed.map((r) => r.status)).toEqual(["rejected", "rejected"]);
  expect(asked).toBe(1);
  status = 200;
  const [a, b, other] = await Promise.all(
    ["session-1", "session-1", "session-2"].map((session) => identify(session)),
  );
  expect(a).toHaveLength(64);
  expect(b).toBe(a!);
  expect(other).toBe(a!);
  expect(asked).toBe(3);
});

test("a bird read from a saved plan follows each save, and is gone the next night", async () => {
  const { state: _, ...idle } = { ...flying, done: 0, planned: 0 };
  await call("a", "PUT", "flock", idle);
  const save = (base: number, states: string[]) =>
    call("a", "PUT", "plan", {
      base,
      owner: "student-a",
      data: {
        state: {},
        runner: {
          flight: {
            confirmedAt: "2026-12-22T20:00:00-05:00",
            blocks: states.map((state) => ({ state })),
          },
        },
      },
    });
  const bird = async () => (await call("", "GET", "flock")).body.birds[0];
  await save(0, ["done", "planned"]);
  expect(await bird()).toMatchObject({ state: "flying", height: 0.5 });
  expect(await bird()).toMatchObject({ state: "flying", height: 0.5 });
  await save(1, ["done", "done"]);
  expect(await bird()).toMatchObject({ state: "landed", height: 1 });
  now += 24 * 3_600_000;
  expect(await bird()).toBeUndefined();
});

describe("flocks by homework", () => {
  const math = { mix: { "problem set": 1 }, difficulty: 5 };
  const essay = { mix: { writing: 1 }, difficulty: 5 };
  const fly = (who: string, work?: unknown, more = {}) =>
    call(who, "PUT", "flock", { ...flying, name: `Bird ${who}`, work, ...more });
  const look = async (who = "") => (await call(who, "GET", "flock")).body;
  const names = async (who = "") =>
    (await look(who)).birds.map((b: any) => b.name.replace("Bird ", "")).sort();
  /** Two groups of three. The fourth to arrive starts the second flock. */
  const twoGroups = async () => {
    for (const who of ["a", "b", "c"]) await fly(who, math);
    for (const who of ["x", "y", "z"]) await fly(who, essay);
  };

  test("each student sees their own flock, what it shares, and how many fly elsewhere", async () => {
    await twoGroups();
    expect(await names("a")).toEqual(["a", "b", "c"]);
    expect(await names("z")).toEqual(["x", "y", "z"]);
    expect(await look("a")).toMatchObject({
      group: "matched",
      common: { kind: "problem set", asHard: true },
      others: 3,
    });
    // Someone who only looks sees everyone.
    expect(await names()).toHaveLength(6);
    expect((await look()).group).toBeUndefined();
  });
  test("nobody's mix or difficulty is in the reply, and two birds aren't described", async () => {
    await fly("a", { mix: { "lab report": 0.63, reading: 0.37 }, difficulty: 7.3 });
    await fly("b", { mix: { "lab report": 0.63, reading: 0.37 }, difficulty: 7.3 });
    const two = await look("a");
    expect(two.group).toBe("few");
    expect(Object.keys(two).sort()).toEqual(["birds", "group", "you"]);
    await fly("c", { mix: { "lab report": 1 }, difficulty: 7.3 });
    const three = await look("a");
    expect(three.common).toEqual({ kind: "lab report", asHard: true });
    expect(JSON.stringify(three)).not.toMatch(/0\.63|0\.37|7\.3|student-|mix|difficulty/);
    for (const bird of three.birds)
      expect(Object.keys(bird).sort()).toEqual(["height", "name", "state", "you"]);
  });
  test("a few different students share a flock, and are told why", async () => {
    await fly("a", math);
    expect((await look("a")).group).toBe("alone");
    await fly("b", essay);
    await fly("c", { ...math, difficulty: 10 });
    expect(await names("b")).toEqual(["a", "b", "c"]);
    expect(await look("b")).toMatchObject({ group: "few" });
    expect((await look("b")).common).toBeUndefined();
  });
  test("the first bird of a new flock sees everyone until someone joins", async () => {
    for (const who of ["a", "b", "c"]) await fly(who, math);
    await fly("x", essay);
    expect(await names("x")).toEqual(["a", "b", "c", "x"]);
    expect((await look("x")).group).toBe("alone");
    expect(await look("a")).toMatchObject({ others: 1 });
    await fly("y", essay);
    expect(await names("x")).toEqual(["x", "y"]);
    expect((await look("x")).group).toBe("small");
  });
  test("a flock lasts all night, whatever changes, and the next night starts over", async () => {
    await twoGroups();
    await fly("a", essay, { done: 3 });
    await fly("a", math, { state: "landed", done: 4 });
    const { state: _, ...idle } = { ...flying, name: "Bird a", done: 0, planned: 0 };
    await call("a", "PUT", "flock", idle);
    expect(await names("a")).toEqual(["a", "b", "c"]);
    now += 24 * 3_600_000;
    await fly("a", essay);
    await fly("x", essay);
    expect(await names("a")).toEqual(["a", "x"]);
    expect(db.query("SELECT DISTINCT night FROM placement").all()).toEqual([
      { night: "2026-12-23" },
    ]);
  });
  test("hidden students aren't placed, listed or counted", async () => {
    await twoGroups();
    await fly("b", math, { shown: false });
    await fly("h", math, { shown: false });
    expect(await names("a")).toEqual(["a", "c"]);
    expect((await look("x")).others).toBe(2);
    expect(await look("h")).not.toHaveProperty("group");
    expect(db.query("SELECT 1 FROM placement WHERE student = 'student-h'").get()).toBeNull();
    // Showing up again goes back to the same flock.
    await fly("b", math);
    expect(await names("a")).toEqual(["a", "b", "c"]);
  });
  test("before a Flight, a student sees everyone", async () => {
    await twoGroups();
    const { state: _, ...idle } = { ...flying, name: "Bird r", done: 0, planned: 0 };
    await call("r", "PUT", "flock", idle);
    expect(await names("r")).toHaveLength(7);
    expect((await look("r")).group).toBe("waiting");
    // They're getting ready in everyone's list.
    expect(await names("a")).toEqual(["a", "b", "c", "r"]);
  });
  test("an older Talon sends no homework, and is matched from its saved plan", async () => {
    await twoGroups();
    const old = await fly("o");
    expect(old.status).toBe(200);
    expect(old.body.you).toEqual({ name: "Bird o", shown: true });
    expect(old.body.birds).toHaveLength(7);
    expect(old.body.group).toBe("unmatched");
    const save = (blocks: unknown) =>
      call("o", "PUT", "plan", {
        base: 0,
        owner: "student-o",
        data: {
          state: {
            assignments: [{ id: "1", type: "essay", title: "Private title" }],
            estimates: [{ assignmentId: "1", complexity: 5, volume: 5 }],
          },
          runner: { flight: { confirmedAt: "2026-12-22T20:00:00-05:00", blocks } },
        },
      });
    const block = {
      kind: "homework",
      assignmentId: "1",
      state: "planned",
      start: "2026-12-22T20:00:00-05:00",
      end: "2026-12-22T21:00:00-05:00",
    };
    expect((await save([block])).status).toBe(200);
    expect(await names("o")).toEqual(["o", "x", "y", "z"]);
    const kept = db.query("SELECT work FROM placement WHERE student = 'student-o'").get();
    expect(kept).toEqual({ work: JSON.stringify(essay) });
  });
  test("a saved plan that makes no sense places nobody and still saves", async () => {
    await fly("a");
    const data = {
      state: { assignments: 4, estimates: [null] },
      runner: { flight: { confirmedAt: "2026-12-22T20:00:00-05:00", blocks: [{}, 3] } },
    };
    const saved = await call("a", "PUT", "plan", { base: 0, owner: "student-a", data });
    expect(saved.status).toBe(200);
    expect((await look("a")).group).toBe("unmatched");
  });
  test("anything but a plain profile is refused", async () => {
    for (const work of [
      null,
      "math",
      [],
      {},
      { mix: {}, difficulty: 5 },
      { mix: [1], difficulty: 5 },
      { mix: { homework: 1 }, difficulty: 5 },
      { mix: { __proto__: null, constructor: 1 }, difficulty: 5 },
      { mix: { reading: 2 }, difficulty: 5 },
      { mix: { reading: 1.5, writing: -0.5 }, difficulty: 5 },
      { mix: { reading: 0.4 }, difficulty: 5 },
      { mix: { reading: "1" }, difficulty: 5 },
      { mix: { reading: 1 }, difficulty: 0 },
      { mix: { reading: 1 }, difficulty: 11 },
      { mix: { reading: 1 } },
      { ...math, title: "Acids reading" },
    ])
      expect((await fly("a", work)).status).toBe(400);
    expect((await fly("a", math)).status).toBe(200);
  });
  test("arriving at the same moment, everyone still fits the limit", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => fly(`s${i}`, math)));
    const sizes = db.query("SELECT count(*) AS n FROM placement GROUP BY flock ORDER BY flock");
    expect(sizes.all()).toEqual([{ n: 8 }, { n: 8 }, { n: 4 }]);
  });
});

test("a database from before flocks opens with its students, and two services share it", () => {
  const folder = mkdtempSync(join(tmpdir(), "talon-flock-"));
  const file = join(folder, "students.db");
  try {
    const before = new Database(file);
    before.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE plan (
        student TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL, saved INTEGER NOT NULL
      );
      CREATE TABLE flock (
        student TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, shown INTEGER NOT NULL,
        state TEXT, done INTEGER NOT NULL, planned INTEGER NOT NULL, rating INTEGER,
        night TEXT NOT NULL, landed INTEGER, saved INTEGER NOT NULL, look TEXT
      );
      INSERT INTO plan VALUES ('a', 3, '{"state":{}}', ${now});
      INSERT INTO flock VALUES ('a', 'Zed', 1, 'flying', 1, 4, NULL, '2026-12-22', NULL, ${now}, 'rose');
      INSERT INTO flock VALUES ('b', 'Abe', 0, NULL, 0, 0, NULL, '2026-12-20', NULL, ${now}, NULL);
    `);
    before.close();
    const one = createStore(new Database(file), () => now);
    const two = createStore(new Database(file), () => now);
    expect(one.readPlan("a")?.revision).toBe(3);
    expect(one.readFlock("a")).toEqual({
      you: { name: "Zed", shown: true, look: "rose" },
      birds: [{ name: "Zed", state: "flying", height: 0.25, look: "rose", you: true }],
      group: "unmatched",
    });
    expect(two.readFlock("b").you).toEqual({ name: "Abe", shown: false });
    const work = { mix: { reading: 1 }, difficulty: 3 };
    const entry = { shown: true, state: "flying", done: 1, planned: 4, work } as const;
    one.setFlock("a", { ...entry, name: "Zed" });
    two.setFlock("b", { ...entry, name: "Abe" });
    expect(one.readFlock("a").birds.map((b) => b.name)).toEqual(["Abe", "Zed"]);
    // The service from before can still write here if this one is rolled back.
    const back = new Database(file);
    back
      .query("INSERT OR REPLACE INTO flock VALUES (?,?,?,?,?,?,?,?,?,?,?)")
      .run(...["a", "Zed", 1, "flying", 2, 4, null, "2026-12-22", null, now, null]);
    expect(one.readFlock("a").birds).toHaveLength(2);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
