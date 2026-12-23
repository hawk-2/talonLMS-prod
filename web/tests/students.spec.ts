import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const HOME = "http://hosted.localhost:4173/";
// Each worker runs its own service, so these can run side by side.
const PORT = 4197 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);
const SERVICE = `http://127.0.0.1:${PORT}`;
let service: ChildProcess;
let open: BrowserContext[] = [];
test.describe.configure({ mode: "parallel" });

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
  // A page left open would keep saving into the next test's service.
  await Promise.all(
    open.map(async (context) => {
      await context.unrouteAll({ behavior: "ignoreErrors" });
      await context.close();
    }),
  );
  open = [];
  if (service.exitCode !== null) return;
  const gone = new Promise((resolve) => service.once("exit", resolve));
  service.kill();
  await gone;
});

const work = (id: string, title: string) => ({
  id: `corvus:${id}`,
  title,
  course: "Chemistry",
  source: "Blackbaud",
  status: "open",
  due: { date: "2026-12-22", time: "08:00" },
});
const account = (session: string) =>
  JSON.stringify({ teamCode: "", blackbaud: { session, renewal: `r-${session}`, instance: "s" } });

/** A browser of its own, already linked. `down` cuts it off from the student service. */
async function device(
  browser: Browser,
  session: string,
  log = '{"recording":"off"}',
  empty = true,
) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  open.push(context);
  const link = { down: false };
  await context.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:1/" } }),
  );
  await context.route("**/api/snapshot", (r) =>
    r.fulfill({
      json: {
        sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
        assignments: [work("1", "Acids reading"), work("2", "Bases worksheet")],
        announcements: [],
        materials: [],
      },
    }),
  );
  await context.route("**/api/**/renew", (r) =>
    r.fulfill({ json: { session: "alice.renewed", renewal: "r2", instance: "s" } }),
  );
  await context.route("**/students/**", async (route) => {
    if (link.down) return route.abort();
    const url = new URL(route.request().url());
    await route.fulfill({
      response: await route.fetch({ url: SERVICE + url.pathname + url.search }),
    });
  });
  await context.addInitScript(
    ([a, l]) => {
      if (!localStorage.getItem("talon-blackbaud")) localStorage.setItem("talon-blackbaud", a!);
      if (!localStorage.getItem("talon-choice-log")) localStorage.setItem("talon-choice-log", l!);
      localStorage.setItem("talon-alerts-asked", "1");
    },
    [account(session), log],
  );
  const page = await context.newPage();
  await page.goto(HOME);
  if (empty) await expect(box(page, "Acids reading")).toBeVisible();
  return { page, link, context };
}
const box = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(name) });
const saved = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("talon-plan-sync") ?? "{}") as Record<string, unknown>,
  );

test("a plan made on a phone opens on a computer", async ({ browser }) => {
  const phone = await device(browser, "alice.phone");
  await box(phone.page, "Acids reading").check();
  await phone.page.getByRole("button", { name: "Plan 1 assignment" }).click();
  await expect.poll(() => saved(phone.page)).toMatchObject({ dirty: false, revision: 1 });
  const { page: other } = await device(browser, "alice.laptop", undefined, false);
  await expect(other.getByRole("heading", { name: "Plan your Flight" })).toBeVisible();
  await expect(other.getByRole("button", { name: /Acids reading/ }).first()).toBeVisible();
});

test("when two devices disagree, the student picks and nothing changes silently", async ({
  browser,
}) => {
  const phone = await device(browser, "alice.phone");
  const laptop = await device(browser, "alice.laptop");
  await expect.poll(() => saved(laptop.page)).toMatchObject({ owner: "alice" });
  laptop.link.down = true;
  await box(laptop.page, "Bases worksheet").check();
  await expect.poll(() => saved(laptop.page)).toMatchObject({ dirty: true });
  await box(phone.page, "Acids reading").check();
  await expect.poll(() => saved(phone.page)).toMatchObject({ dirty: false, revision: 1 });
  laptop.link.down = false;
  await laptop.page.reload();
  const ask = laptop.page.getByRole("dialog", { name: "Which plan do you want to keep?" });
  await expect(ask).toBeVisible();
  if (process.env.S) await laptop.page.screenshot({ path: `${process.env.S}/f-ask.png` });
  await expect(box(laptop.page, "Bases worksheet")).toBeChecked();
  await ask.getByRole("button", { name: "Use the other device's plan" }).click();
  await expect(box(laptop.page, "Acids reading")).toBeChecked();
  await expect(box(laptop.page, "Bases worksheet")).not.toBeChecked();
});

test("a second student on a shared computer starts fresh, and the first gets theirs back", async ({
  browser,
}) => {
  const { page } = await device(browser, "alice.shared", '{"recording":"on","agreed":2}');
  await box(page, "Acids reading").check();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false, revision: 1 });
  const link = (to: string) =>
    page.evaluate((a) => {
      localStorage.setItem("talon-blackbaud", a);
      localStorage.removeItem("talon-device");
    }, account(to));
  await link("bob.shared");
  await page.reload();
  await expect.poll(() => saved(page)).toMatchObject({ owner: "bob" });
  await expect(page.getByRole("dialog", { name: "Talon will record your data" })).toBeVisible();
  await page.getByRole("button", { name: "No thanks" }).click();
  await expect(box(page, "Acids reading")).not.toBeChecked();
  await link("alice.shared");
  await page.reload();
  await expect.poll(() => saved(page)).toMatchObject({ owner: "alice" });
  await page.getByRole("button", { name: "No thanks" }).click();
  await expect(box(page, "Acids reading")).toBeChecked();
});

test("planning works with the service down, and the plan goes up later", async ({ browser }) => {
  const { page, link } = await device(browser, "alice.phone");
  await expect.poll(() => saved(page)).toMatchObject({ owner: "alice" });
  link.down = true;
  await box(page, "Acids reading").check();
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(page.getByText("Flock couldn't load. Your plan isn't affected.")).toBeVisible();
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(box(page, "Acids reading")).toBeChecked();
  link.down = false;
  await page.reload();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false, revision: 1 });
});

test("a school session that ran out is renewed, and the plan still saves", async ({ browser }) => {
  const { page } = await device(browser, "lapsed");
  await expect.poll(() => saved(page)).toMatchObject({ owner: "alice" });
  await box(page, "Acids reading").check();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false, revision: 1 });
});

test("a tester's log goes up once, and deleting it removes the server's copy", async ({
  browser,
  request,
}) => {
  const { page, link } = await device(browser, "alice.phone", '{"recording":"on","agreed":2}');
  const rows = async () =>
    (await (await request.get(`${SERVICE}/test/log`)).json()) as { seq: number; detail: string }[];
  await expect.poll(() => saved(page)).toMatchObject({ owner: "alice" });
  link.down = true;
  await page.getByRole("button", { name: "Topics" }).click();
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  link.down = false;
  await page.reload();
  await expect.poll(async () => (await rows()).map((r) => r.detail)).toContain("Topics");
  const kept = await rows();
  expect(new Set(kept.map((r) => r.seq)).size).toBe(kept.length);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("the Talon team gets a copy")).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete log" }).click();
  await expect.poll(async () => (await rows()).length).toBe(0);
});

test("a student is hidden until they join, and can leave", async ({ browser }) => {
  const alice = await device(browser, "alice.phone");
  const bob = await device(browser, "bob.phone");
  for (const [who, name] of [
    [alice.page, "Quiet Heron"],
    [bob.page, "Night Owl"],
  ] as const) {
    await box(who, "Acids reading").check();
    await who.getByRole("button", { name: "Plan 1 assignment" }).click();
    const waiting = who.getByRole("button", { name: /Acids reading.*unplaced/ });
    await waiting.click();
    const minutes = who.getByRole("slider", { name: "Minutes for Acids reading" });
    await minutes.press("ArrowRight");
    await who.getByRole("dialog").getByRole("button", { name: "Done" }).click();
    await waiting.focus();
    for (const key of ["Enter", "ArrowDown", "ArrowDown", "Enter"]) await who.keyboard.press(key);
    await who.getByRole("button", { name: "Confirm Flight" }).click();
    await expect(who.getByRole("heading", { name: "Flight in progress" })).toBeAttached();
    await who.getByRole("button", { name: "Flock" }).click();
    await expect(who.getByRole("heading", { name: "Join the Flock" })).toBeVisible();
    expect(await who.getByLabel("Your Flock name").inputValue()).toMatch(/^\w+ \w+ \d\d$/);
    if (process.env.S && name === "Quiet Heron") {
      await who.waitForTimeout(900);
      await who.screenshot({ path: `${process.env.S}/f-join.png`, fullPage: true });
    }
    await who.getByLabel("Your Flock name").fill(name);
    if (name === "Quiet Heron") {
      await who.getByRole("button", { name: "Join", exact: true }).click();
      await expect(who.getByText("You're the first one up tonight")).toBeVisible();
    }
  }
  await expect(bob.page.getByText("Quiet Heron")).toBeVisible();
  await bob.page.getByLabel("Your Flock name").fill("quiet heron");
  await bob.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(bob.page.getByText("Someone already has that name. Pick another.")).toBeVisible();
  await bob.page.getByLabel("Your Flock name").fill("Night Owl");
  await bob.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(bob.page.getByRole("heading", { name: "2 flying" })).toBeVisible();
  // Leaving takes the bird out of everyone's sky.
  await alice.page.getByRole("button", { name: "Settings" }).click();
  await alice.page.getByRole("checkbox", { name: "Show me in Flock as Quiet Heron" }).click();
  await expect(alice.page.getByRole("checkbox", { name: /Show me in Flock/ })).not.toBeChecked();
  await bob.page.getByRole("button", { name: "Back to my Flight" }).click();
  await bob.page.getByRole("button", { name: "Flock" }).click();
  await expect(bob.page.getByText("Quiet Heron")).toHaveCount(0);
});

test("a finished Flight stays landed after the report is put away, on any device", async ({
  browser,
}) => {
  const phone = await device(browser, "alice.phone");
  const { page } = phone;
  const row = async () => (await (await fetch(`${SERVICE}/test/flock`)).json())[0];
  await page.getByRole("button", { name: "Flock" }).click();
  await page.getByLabel("Your Flock name").fill("Quiet Heron");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect.poll(row).toMatchObject({ name: "Quiet Heron" });
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await box(page, "Acids reading").check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  const block = page.getByRole("button", { name: /Acids reading.*unplaced/ });
  await expect(block).toBeEnabled();
  await block.press("Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  await expect.poll(row).toMatchObject({ state: "flying", done: 0, planned: 1 });
  await phone.context.clock.fastForward("02:00:00");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  // Landed as soon as the last block is done, before End Flight.
  await expect.poll(row).toMatchObject({ state: "landed", done: 1, planned: 1 });
  await page.getByRole("button", { name: "End Flight" }).click();
  await expect.poll(row).toMatchObject({ rating: expect.any(Number) });
  const landed = { state: "landed", done: 1, planned: 1, rating: (await row()).rating };
  await page.getByText("More options").click();
  await page.getByRole("button", { name: "Plan more homework" }).click();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false });

  const sent = async (on: Page) => {
    const request = on.waitForRequest(
      (r) => r.method() === "PUT" && r.url().endsWith("/students/flock"),
    );
    await on.reload();
    return (await request).postDataJSON() as object;
  };
  expect(await sent(page)).toMatchObject(landed);
  const laptop = await device(browser, "alice.laptop", undefined, false);
  await expect.poll(() => saved(laptop.page)).toMatchObject({ owner: "alice" });
  expect(await sent(laptop.page)).toMatchObject(landed);
  await expect.poll(row).toMatchObject(landed);
});

test("a block finished with the mouse on a computer ends on the phone too", async ({ browser }) => {
  const laptop = await device(browser, "alice.laptop");
  const { page } = laptop;
  await box(page, "Acids reading").check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  const block = page.getByRole("button", { name: /Acids reading.*unplaced/ });
  await expect(block).toBeEnabled();
  await block.press("Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  await page.getByRole("button", { name: "Start now" }).click();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false });
  const phone = await device(browser, "alice.phone", undefined, false);
  const holding = phone.page.getByRole("button", { name: "Hold to finish" });
  await expect(holding).toBeVisible();
  // Nothing else is touched for a while before the hold.
  await laptop.context.clock.runFor(4000);
  await page.getByRole("button", { name: "Hold to finish" }).hover();
  await page.mouse.down();
  await laptop.context.clock.runFor(1300);
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Hold to finish" })).toHaveCount(0);
  await laptop.context.clock.runFor(3000);
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false });
  await phone.context.clock.runFor(6000);
  await expect(holding).toHaveCount(0);
  await expect(phone.page.getByRole("dialog", { name: "Which plan" })).toHaveCount(0);
});

test("the sample Flock is labeled and fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`${HOME}?mode=demo&scene=block-ending`);
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(page.getByText("Sample data")).toBeVisible();
  await expect(page.getByRole("heading", { name: "4 flying, 2 landed" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  if (process.env.S)
    for (const [w, h] of [
      [390, 844],
      [1280, 800],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${process.env.S}/f-${w}.png`, fullPage: true });
    }
});

/** Blackbaud ends the login and refuses to renew it. */
async function lapse(context: BrowserContext) {
  await context.route("**/api/**", (r) => r.fulfill({ status: 401, json: { error: "expired" } }));
  const sources = [{ id: "corvus", name: "Blackbaud", ok: false, reason: "permission" }];
  await context.route("**/api/snapshot", (r) =>
    r.fulfill({ json: { sources, assignments: [], announcements: [], materials: [] } }),
  );
}

test("a phone Blackbaud signed out of still opens and syncs everything", async ({ browser }) => {
  const phone = await device(browser, "alice.phone");
  await expect
    .poll(() => phone.page.evaluate(() => localStorage.getItem("talon-device")))
    .toMatch(/^talon_/);
  await lapse(phone.context);
  await phone.page.reload();
  await expect(phone.page.getByRole("button", { name: "Get new homework" })).toBeVisible();
  if (process.env.S) await phone.page.screenshot({ path: `${process.env.S}/f-lapsed.png` });
  await box(phone.page, "Acids reading").check();
  await expect.poll(() => saved(phone.page)).toMatchObject({ dirty: false, revision: 1 });

  const laptop = await device(browser, "alice.laptop");
  await expect(box(laptop.page, "Acids reading")).toBeChecked();
  await box(laptop.page, "Bases worksheet").check();
  await expect.poll(() => saved(laptop.page)).toMatchObject({ dirty: false, revision: 2 });
  await phone.page.reload();
  await expect(box(phone.page, "Bases worksheet")).toBeChecked();
});

test("the hawk's color follows the student to another device", async ({ browser }) => {
  const phone = await device(browser, "alice.phone");
  await expect.poll(() => saved(phone.page)).toMatchObject({ owner: "alice" });
  await phone.page.getByRole("button", { name: "Settings" }).click();
  // A new student's color is random, so pick one this phone doesn't have yet.
  const had = await phone.page.evaluate(
    () => (document.querySelector("talon-app") as any).look as string,
  );
  const [look, label] = had === "lagoon" ? ["rose", "Rose"] : ["lagoon", "Lagoon"];
  await phone.page.getByRole("radio", { name: label }).check({ force: true });
  await expect.poll(() => saved(phone.page)).toMatchObject({ dirty: false, revision: 1 });
  const laptop = await device(browser, "alice.laptop");
  await expect
    .poll(() => laptop.page.evaluate(() => (document.querySelector("talon-app") as any).look))
    .toBe(look);
});

test("signing out ends the device's own login too", async ({ browser }) => {
  const { page } = await device(browser, "alice.phone");
  const login = () => page.evaluate(() => localStorage.getItem("talon-device"));
  await expect.poll(login).toMatch(/^talon_/);
  const token = (await login())!;
  await page.getByRole("button", { name: "Settings" }).click();
  await page
    .getByRole("button", { name: /Sign out/ })
    .first()
    .click();
  await expect.poll(login).toBeNull();
  await expect
    .poll(async () => {
      const reply = await fetch(`${SERVICE}/students/plan`, {
        headers: { "x-talon-blackbaud-session": token },
      });
      return reply.status;
    })
    .toBe(401);
});

test("an open Talon renews the Blackbaud login before it runs out", async ({ browser }) => {
  const { page, context } = await device(browser, "alice.phone");
  await expect.poll(() => saved(page)).toMatchObject({ owner: "alice" });
  await context.clock.runFor(45 * 60_000);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("talon-blackbaud")))
    .toContain("alice.renewed");
});

test("notifications reach the server, with an alert for each block", async ({ browser }) => {
  const { page, context } = await device(browser, "alice.phone");
  await context.grantPermissions(["notifications"]);
  // Test browsers have no push service, so this stands in for it.
  await context.addInitScript(() => {
    const address = {
      options: {},
      toJSON: () => ({
        endpoint: "https://web.push.apple.com/test",
        keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) },
      }),
    };
    PushManager.prototype.getSubscription = async () => null;
    PushManager.prototype.subscribe = async () => address as never;
  });
  await page.reload();
  const table = async (name: string) => (await fetch(`${SERVICE}/test/${name}`)).json();
  await expect.poll(async () => (await table("push")).length).toBe(1);

  await box(page, "Acids reading").check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  const block = page.getByRole("button", { name: /Acids reading.*unplaced/ });
  await expect(block).toBeEnabled();
  await block.press("Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
  await expect
    .poll(async () => (await table("alert")).map((a: { text: string }) => a.text))
    .toContain("Acids reading ended. Choose what to do next.");
});
