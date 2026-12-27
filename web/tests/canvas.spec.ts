import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { choose } from "./choose.ts";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

const HOME = "http://hosted.localhost:4173/";
const HOST = "school.instructure.com";
const TOKEN = "1234~madeUpTokenForTests";
const RELAY = 4244;
const NOW = new Date("2026-12-21T18:00:30-05:00");

/** Takes the place of the encrypted connection, so a made-up Canvas can answer in the test. */
const STAND_IN = `export default class {
  async init() {}
  async request(url, method, body, headers) {
    const reply = await fetch("/made-up-canvas", {
      method: "POST",
      body: JSON.stringify({ url: url.href, headers: Object.fromEntries(headers) }),
    });
    const { status, json } = await reply.json();
    return { status, headers: [], body: new Response(JSON.stringify(json)).body };
  }
}`;

const lab = {
  id: "7",
  name: "Lab report",
  description: "<p>Write up <b>both</b> trials.</p>",
  due_at: "2026-12-23T04:59:59Z",
  submission: { workflow_state: "unsubmitted" },
};
const homework = {
  sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
  assignments: [
    {
      id: "corvus:1",
      title: "Acids reading",
      course: "Chemistry",
      source: "Blackbaud",
      status: "open",
      due: { date: "2026-12-22", time: "08:00" },
    },
  ],
  announcements: [],
  materials: [],
};

/** A Canvas that knows one token, and everything the page asked of it or of Talon's own services. */
async function school(page: Page) {
  const world = {
    token: TOKEN,
    canvas: [] as string[],
    /** Requests to Talon's own servers, with what was in them. */
    talon: [] as string[],
    blackbaudDown: false,
  };
  const context = page.context();
  await page.clock.install({ time: NOW });
  await context.addInitScript(() =>
    localStorage.setItem("talon-choice-log", '{"recording":"off"}'),
  );
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: `ws://127.0.0.1:${RELAY}/` } }),
  );
  await context.route("**/assets/dist-*.js", async (route) => {
    // Read from disk: a download still going when the page closes would fail the test.
    const name = path.basename(new URL(route.request().url()).pathname);
    const file = await readFile(path.resolve(import.meta.dirname, "../dist/assets", name), "utf8");
    const real = file.includes("redirect_limit");
    await route.fulfill({ contentType: "text/javascript", body: real ? STAND_IN : file });
  });
  await context.route("**/made-up-canvas", (route) => {
    const { url, headers } = route.request().postDataJSON() as {
      url: string;
      headers: Record<string, string>;
    };
    world.canvas.push(url);
    const { hostname, pathname } = new URL(url);
    const reply = (json: unknown, status = 200) => route.fulfill({ json: { status, json } });
    if (hostname !== HOST || headers.authorization !== `Bearer ${world.token}`)
      return reply({ errors: [{ message: "Invalid access token." }] }, 401);
    const pages: Record<string, unknown> = {
      "/api/v1/users/self": { id: "9" },
      "/api/v1/courses": [{ id: "1", name: "Physics" }],
      "/api/v1/courses/1/assignments": [lab],
      "/api/v1/courses/1/assignments/7": lab,
      "/api/v1/announcements": [],
    };
    return pathname in pages ? reply(pages[pathname]) : reply({}, 404);
  });
  for (const own of ["**/api/**", "**/students/**"])
    await context.route(own, (route) => {
      const request = route.request();
      world.talon.push(
        `${request.method()} ${new URL(request.url()).pathname} ${JSON.stringify(request.headers())} ${request.postData()}`,
      );
      if (request.url().endsWith("/students/flock"))
        return route.fulfill({ json: { you: null, birds: [] } });
      if (!request.url().endsWith("/api/snapshot"))
        return route.fulfill({ status: 503, json: { error: "down" } });
      const sources = [{ id: "corvus", name: "Blackbaud", ok: false, reason: "unavailable" }];
      return route.fulfill({
        json: world.blackbaudDown ? { ...homework, sources, assignments: [] } : homework,
      });
    });
  return world;
}
async function fill(page: Page, token: string, address = HOST) {
  await page.getByLabel("Your school's Canvas address").fill(address);
  await page.getByLabel("Access token").fill(token);
  await page.getByRole("button", { name: "Link Canvas" }).click();
}
/** On a wide screen all of this sits in one card, which shouldn't need to scroll. */
async function fits(page: Page) {
  if (page.viewportSize()!.width < 900) return;
  const card = page.locator(".connect");
  expect(await card.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
}
const kept = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const box = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(name) });

for (const [width, height] of [
  [390, 844],
  [1280, 720],
] as const) {
  test(`links Canvas alone at ${width}px, and signing out clears it`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const world = await school(page);
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(String(e)));
    page.on("console", (m) => problems.push(m.text()));
    await page.goto(HOME);
    await expect(page.getByText("Can't be linked on this site yet.")).toHaveCount(1);
    const shot = (name: string) =>
      process.env.S && page.screenshot({ path: `${process.env.S}/canvas-${name}-${width}.png` });
    await shot("connect");
    await fits(page);
    await choose(page, "Canvas");
    await expect(page.getByRole("heading", { name: "Link Canvas" })).toBeVisible();
    await expect(
      page.getByText(/uses it only to ask Canvas who you are, and doesn't save it/),
    ).toBeVisible();
    await expect(page.getByRole("listitem")).toHaveCount(4);
    await expect(page.getByLabel("Access token")).toHaveAttribute("type", "password");
    await expect(page.getByLabel("Access token")).toHaveAttribute("autocomplete", "off");
    await shot("guide");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(width);
    await fits(page);

    // A wrong token says so, and the address doesn't have to be typed twice.
    await fill(page, "not-the-right-token");
    await expect(page.getByRole("alert")).toHaveText(/Canvas didn't accept that token/);
    await shot("wrong");
    await fits(page);
    await expect(page.getByLabel("Your school's Canvas address")).toHaveValue(HOST);
    await expect(page.getByLabel("Access token")).toHaveValue("");
    expect(await kept(page, "talon-canvas")).toBeNull();

    await fill(page, TOKEN);
    await expect(box(page, "Lab report.*Physics · due Dec 22, 2026, 11:59 PM")).toBeVisible();
    await expect(page.getByText(/^\s*Canvas read/)).toBeVisible();

    // What the teacher wrote can be opened from the plan.
    await box(page, "Lab report").check();
    await page.getByRole("button", { name: "Plan 1 assignment" }).click();
    await page.getByRole("button", { name: /Lab report.*unplaced/ }).click();
    await expect(page.getByRole("dialog").getByText("Write up both trials.")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();

    // Talon's server is only given the token to check who linked. Here it doesn't answer.
    await page.clock.runFor(120_000);
    expect(world.talon.length).toBeGreaterThan(0);
    for (const sent of world.talon) {
      expect(sent).toMatch(/^POST \/students\/device /);
      expect(sent).toContain(JSON.stringify({ address: HOST, token: TOKEN }));
    }
    world.talon = [];

    // The link lasts across visits and stays out of the plan, the address bar and the console.
    await page.goto(HOME);
    await expect(page.getByRole("button", { name: /Lab report.*unplaced/ })).toBeVisible();
    const others = world.talon.filter((sent) => !sent.startsWith("POST /students/device "));
    for (const secret of [TOKEN, HOST]) {
      expect(await kept(page, "talon-live-ui")).not.toContain(secret);
      expect(await kept(page, "talon-choice-log")).not.toContain(secret);
      expect([...others, ...problems].join()).not.toContain(secret);
    }
    expect(world.canvas.join()).not.toContain(TOKEN);

    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeDisabled();
    await page.getByRole("button", { name: "Sign out of Canvas" }).click();
    await expect(page.getByText("No school is linked.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeEnabled();
    expect(await kept(page, "talon-canvas")).toBeNull();
  });
}

async function linked(page: Page) {
  const world = await school(page);
  await page.goto(`${HOME}signin/config.json`);
  await page.evaluate(
    ([address, token]) => {
      const blackbaud = { session: "s1", renewal: "r1", instance: "school" };
      localStorage.setItem("talon-blackbaud", JSON.stringify({ teamCode: "", blackbaud }));
      localStorage.setItem("talon-blackbaud-at", String(Date.now()));
      localStorage.setItem("talon-canvas", JSON.stringify({ address, token }));
    },
    [HOST, TOKEN],
  );
  await page.goto(HOME);
  await expect(box(page, "Lab report")).toBeVisible();
  await expect(box(page, "Acids reading")).toBeVisible();
  return world;
}

test("one account failing or being signed out leaves the other alone", async ({ page }) => {
  const world = await linked(page);
  await expect(page.getByText(/Blackbaud and Canvas read/)).toBeVisible();
  world.blackbaudDown = true;
  lab.name = "Lab report, part two";
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Blackbaud couldn't be read. Try Refresh.")).toBeVisible();
  await expect(box(page, "part two")).toBeVisible();
  await expect(box(page, "Acids reading")).toBeVisible();
  lab.name = "Lab report";
  world.blackbaudDown = false;

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out of Canvas" }).click();
  await expect(page.getByRole("button", { name: "Sign out of Blackbaud" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out of Canvas" })).toHaveCount(0);
  expect(await kept(page, "talon-blackbaud")).toContain("r1");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText(/^\s*Blackbaud read/)).toBeVisible();
  await expect(box(page, "Acids reading")).toBeVisible();
  await expect(box(page, "Lab report")).toBeVisible();
  expect(world.talon.join()).not.toContain(TOKEN);
});

test("Canvas keeps working after Blackbaud signs the student out", async ({ page }) => {
  await linked(page);
  await page.evaluate(() => {
    localStorage.removeItem("talon-blackbaud");
    localStorage.setItem("talon-device", "device-login");
  });
  await page.reload();
  await expect(page.getByText("Blackbaud signed you out")).toBeVisible();
  await page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(page.getByText("Blackbaud signed you out. Your plan still saves.")).toBeVisible();
  await expect(page.getByText(/^\s*Canvas read/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh" })).toBeEnabled();
  if (process.env.S) await page.screenshot({ path: `${process.env.S}/canvas-lapsed.png` });
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("button", { name: "Sign out of Talon" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out of Canvas" }).click();
  await expect(page.getByRole("button", { name: "Sign out of Canvas" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out of Talon" })).toBeVisible();
  expect(await kept(page, "talon-device")).toBe("device-login");
});

test("a token linked before this version stays in the browser", async ({ page }) => {
  const world = await school(page);
  await page.goto(`${HOME}signin/config.json`);
  await page.evaluate(
    ([address, token]) => localStorage.setItem("talon-canvas", JSON.stringify({ address, token })),
    [HOST, TOKEN],
  );
  await page.goto(HOME);
  await expect(box(page, "Lab report")).toBeVisible();
  await page.clock.runFor(120_000);
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(page.getByText("Link Canvas again in Settings to join.")).toBeVisible();
  expect(world.talon.join()).not.toContain(TOKEN);
  expect(world.talon.join()).not.toContain("/students/device");
});

test("a token Canvas stops accepting asks to be linked again", async ({ page }) => {
  const world = await linked(page);
  world.token = "1234~theNextMadeUpToken";
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText(/Canvas needs linking again/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(box(page, "Acids reading")).toBeVisible();
  await expect(box(page, "Lab report")).toBeVisible();
  expect(await kept(page, "talon-canvas")).not.toContain(TOKEN);

  await page.getByRole("button", { name: "Link Canvas again" }).click();
  await expect(page.getByRole("alert")).toHaveText(/stopped accepting your access token/);
  await expect(page.getByLabel("Your school's Canvas address")).toHaveValue(HOST);
  await fill(page, world.token);
  await expect(page.getByText(/Blackbaud and Canvas read/)).toBeVisible();
  await expect(page.getByText(/needs linking again/)).toHaveCount(0);
});

test.describe("with a hostile relay", () => {
  let relay: ChildProcess;
  const seen = async () => (await fetch(`http://127.0.0.1:${RELAY + 2}/`)).json();
  test.beforeAll(async () => {
    relay = spawn("bun", ["web/tests/hosted-fixture.ts"], {
      cwd: path.resolve(import.meta.dirname, "../.."),
      env: { ...process.env, PORT: String(RELAY) },
      stdio: "ignore",
    });
    await expect.poll(() => seen().then(Boolean, () => false), { timeout: 15_000 }).toBe(true);
  });
  test.afterAll(() => void relay.kill());

  test("the token is never sent past a fake certificate", async ({ page }) => {
    await school(page);
    await page.context().unroute("**/assets/dist-*.js");
    await page.goto(HOME);
    await choose(page, "Canvas");
    await fill(page, TOKEN);
    await expect(page.getByRole("alert")).toHaveText(/Talon couldn't reach Canvas/);
    const { dialled, got } = (await seen()) as { dialled: number; got: string };
    expect(dialled).toBeGreaterThan(0);
    expect(got).toBe("");
    expect(await kept(page, "talon-canvas")).toBeNull();
  });
});

test.describe("with the real student service", () => {
  // students.spec.ts and google-students.spec.ts use the ports below these.
  const PORT = 4497 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);
  const SERVICE = `http://127.0.0.1:${PORT}`;
  let service: ChildProcess;
  let open: BrowserContext[] = [];
  test.beforeEach(async () => {
    service = spawn("bun", ["web/tests/students-fixture.ts"], {
      cwd: path.resolve(import.meta.dirname, "../.."),
      env: { ...process.env, PORT: String(PORT) },
    });
    let problem = "";
    service.stderr!.on("data", (d) => (problem += String(d)));
    await new Promise<void>((resolve, reject) => {
      service.stdout!.once("data", () => resolve());
      service.once("exit", () => reject(new Error(problem)));
    });
  });
  test.afterEach(async () => {
    for (const context of open) {
      await context.unrouteAll({ behavior: "ignoreErrors" });
      await context.close();
    }
    open = [];
    if (service.exitCode !== null) return;
    const gone = new Promise((resolve) => service.once("exit", resolve));
    service.kill();
    await gone;
  });

  /** A browser of its own, whose Canvas knows one token. `blackbaud` is a session it already has. */
  async function device(browser: Browser, token: string, { blackbaud = "", width = 390 } = {}) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      timezoneId: "America/New_York",
    });
    open.push(context);
    const page = await context.newPage();
    const world = await school(page);
    world.token = token;
    await context.route("**/students/**", async (route) => {
      const url = new URL(route.request().url());
      await route.fulfill({
        response: await route.fetch({ url: SERVICE + url.pathname + url.search }),
      });
    });
    await page.goto(`${HOME}signin/config.json`);
    await page.evaluate((session) => {
      localStorage.setItem("talon-alerts-asked", "1");
      if (!session) return;
      const blackbaud = { session, renewal: "r1", instance: "school" };
      localStorage.setItem("talon-blackbaud", JSON.stringify({ teamCode: "", blackbaud }));
      localStorage.setItem("talon-blackbaud-at", String(Date.now()));
    }, blackbaud);
    await page.goto(HOME);
    return { page, world };
  }
  const table = async (name: string) =>
    (await (await fetch(`${SERVICE}/test/${name}`)).json()) as Record<string, unknown>[];
  const synced = async (page: Page) =>
    JSON.parse((await kept(page, "talon-plan-sync")) ?? "{}") as Record<string, unknown>;
  const whose = (page: Page) =>
    page.getByRole("dialog", { name: "Are these accounts both yours?" });

  test("a student with only Canvas gets the same plan, and the Flock, on two devices", async ({
    browser,
  }) => {
    const phone = await device(browser, "1234~nina.phone");
    await choose(phone.page, "Canvas");
    await fill(phone.page, "1234~nina.phone");
    await box(phone.page, "Lab report").check();
    const saved = { owner: "canvas-nina", dirty: false, revision: 1 };
    await expect.poll(() => synced(phone.page)).toMatchObject(saved);

    const laptop = await device(browser, "1234~nina.laptop", { width: 1280 });
    await choose(laptop.page, "Canvas");
    await fill(laptop.page, "1234~nina.laptop");
    await expect(box(laptop.page, "Lab report")).toBeChecked();
    await expect(whose(laptop.page)).toHaveCount(0);

    await laptop.page.getByRole("button", { name: "Flock" }).click();
    await laptop.page.getByLabel("Your Flock name").fill("Quiet Heron");
    await laptop.page.getByRole("button", { name: "Join", exact: true }).click();
    await expect(laptop.page.getByRole("heading", { name: "Join the Flock" })).toHaveCount(0);
    expect(await table("flock")).toMatchObject([{ student: "canvas-nina", name: "Quiet Heron" }]);

    // A token that stops working is replaced with a new one, and it's still the same student.
    phone.world.token = "1234~nina.next";
    await phone.page.getByRole("button", { name: "Refresh" }).click();
    await phone.page.getByRole("button", { name: "Link Canvas again" }).click();
    await fill(phone.page, "1234~nina.next");
    await expect(phone.page.getByText(/^\s*Canvas read/)).toBeVisible();
    await expect.poll(() => kept(phone.page, "talon-device")).toMatch(/^talon_/);
    await expect(whose(phone.page)).toHaveCount(0);
    await expect(box(phone.page, "Lab report")).toBeChecked();
    expect(await synced(phone.page)).toMatchObject({ owner: "canvas-nina" });
  });

  test("a Blackbaud student who adds Canvas is asked, and keeps one plan", async ({ browser }) => {
    const { page } = await device(browser, "1234~nina.phone", { blackbaud: "alice.phone" });
    await box(page, "Acids reading").check();
    await expect.poll(() => synced(page)).toMatchObject({ owner: "alice", dirty: false });
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Link another account" }).click();
    await choose(page, "Canvas");
    await fill(page, "1234~nina.phone");
    await expect(whose(page)).toContainText(
      "You linked Canvas. This device already uses Blackbaud.",
    );
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/canvas-whose.png` });
    expect(await table("joined")).toEqual([]);
    await whose(page).getByRole("button", { name: "Yes, keep one plan" }).click();
    await expect(whose(page)).toHaveCount(0);
    await expect
      .poll(() => table("joined"))
      .toEqual([{ account: "canvas-nina", student: "alice" }]);

    const other = await device(browser, "1234~nina.laptop");
    await choose(other.page, "Canvas");
    await fill(other.page, "1234~nina.laptop");
    await expect(box(other.page, "Acids reading")).toBeChecked();
  });

  test("someone else's Canvas on a shared computer starts fresh", async ({ browser }) => {
    const { page } = await device(browser, "1234~omar.x", { blackbaud: "alice.shared" });
    await box(page, "Acids reading").check();
    await expect.poll(() => synced(page)).toMatchObject({ owner: "alice", dirty: false });
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Link another account" }).click();
    await choose(page, "Canvas");
    await fill(page, "1234~omar.x");
    await whose(page).getByRole("button", { name: "No, sign out of Blackbaud" }).click();
    await expect.poll(() => synced(page)).toMatchObject({ owner: "canvas-omar" });
    expect(await table("joined")).toEqual([]);
    await expect(page.getByText("Acids reading")).toHaveCount(0);
  });
});
