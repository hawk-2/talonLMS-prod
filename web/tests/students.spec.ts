import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const HOME = "http://hosted.localhost:4173/";
// Each worker runs its own service, so these can run side by side.
const PORT = 4197 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);
const SERVICE = `http://127.0.0.1:${PORT}`;
let service: ChildProcess;
let open: BrowserContext[] = [];
/** How many times any device asked Talon AI for a report. */
let reportsAsked = 0;
test.describe.configure({ mode: "parallel" });

test.beforeEach(async () => {
  reportsAsked = 0;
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

const FACT = "An acid gives away a proton when it reacts with a base.";
const TEXT = `Read this page and take notes on it. ${FACT} ${"The class will go over each example together on the board after everyone has read it. ".repeat(12)}`;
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

/** The assignment pages and model answers a whole evening needs. */
async function answers(context: BrowserContext) {
  await context.route("**/ai/healthz", (r) => r.fulfill({ json: { ok: true } }));
  await context.route("**/estimate", (r) =>
    r.fulfill({
      json: {
        ok: true,
        rating: { complexity: 5, volume: 4, reason: "One page with a few examples." },
      },
    }),
  );
  await context.route("**/test-dates", (r) => r.fulfill({ json: { ok: true, candidates: [] } }));
  await context.route("**/quiz", (r) => {
    const { source } = r.request().postDataJSON() as { source: { id: string } };
    return r.fulfill({
      json: {
        questions: [
          {
            id: "q1",
            topic: "acids",
            sourceId: source.id,
            sourceSentence: FACT,
            question: "What leaves an acid in this kind of reaction?",
            choices: ["A proton", "A neutron", "A crystal", "A magnet"],
            rightChoice: 0,
            explanation: "The acid is the proton donor.",
          },
        ],
      },
    });
  });
  await context.route("**/report", (r) => {
    reportsAsked++;
    const { work } = r.request().postDataJSON() as {
      work: { title: string; planned: number; worked: number }[];
    };
    const { title, planned, worked } = work[0]!;
    return r.fulfill({
      json: {
        report: {
          summary: `You planned ${planned} minutes and worked ${worked}.`,
          worked: `You finished ${title}.`,
          today: [`Leave ${worked} minutes for work like it.`, `You planned ${planned} minutes.`],
        },
      },
    });
  });
  await context.route("**/api/blackbaud/assignment", (r) =>
    r.fulfill({ json: { instructions: TEXT, files: [] } }),
  );
}
/** A browser of its own, already linked. `down` cuts it off from the student service. */
async function device(
  browser: Browser,
  session: string,
  log = '{"recording":"off"}',
  empty = true,
  evening?: { width: number; height: number },
) {
  const context = await browser.newContext({
    viewport: evening ?? { width: 390, height: 844 },
    ...(evening ? { timezoneId: "America/New_York" } : {}),
  });
  open.push(context);
  if (evening) await answers(context);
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
  // Until then the laptop keeps its own pick.
  const picks = () =>
    laptop.page.evaluate(() => JSON.parse(localStorage.getItem("talon-live-ui")!).tonight);
  expect(await picks()).toEqual(["corvus:2"]);
  await ask.getByRole("button", { name: "Use the other device's plan" }).click();
  await laptop.page.getByRole("button", { name: "Plan tonight" }).click();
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
  await page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(page.getByRole("dialog", { name: "Talon will record your data" })).toBeVisible();
  await page.getByRole("button", { name: "No thanks" }).click();
  await expect(box(page, "Acids reading")).not.toBeChecked();
  await link("alice.shared");
  await page.reload();
  await expect.poll(() => saved(page)).toMatchObject({ owner: "alice" });
  await page.getByRole("button", { name: "Plan tonight" }).click();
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
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(box(page, "Acids reading")).toBeChecked();
  link.down = false;
  await page.reload();
  // The page, the service and a two second wait before saving can add up on a busy machine.
  await expect
    .poll(() => saved(page), { timeout: 15_000 })
    .toMatchObject({ dirty: false, revision: 1 });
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
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Plan tonight" }).click();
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
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Plan tonight" }).click();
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
  await expect(page.getByText(/^\s*Combined rating:\s*\d+\s*$/)).toBeVisible();
  const landed = { state: "landed", done: 1, planned: 1 };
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
  // One finished assignment is enough for the Flock to get the rating.
  await expect.poll(row).toMatchObject({ ...landed, rating: expect.any(Number) });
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

test("an open Talon isn't sent a plan it already has", async ({ browser }) => {
  const laptop = await device(browser, "alice.laptop");
  const { page } = laptop;
  await box(page, "Acids reading").check();
  await laptop.context.clock.runFor(3000);
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false });
  const plans: object[] = [];
  page.on("response", async (r) => {
    if (r.request().method() === "GET" && r.url().includes("/students/plan"))
      plans.push((await r.json()) as object);
  });
  await laptop.context.clock.runFor(31_000);
  await expect.poll(() => plans.length).toBe(1);
  expect(plans[0]).toMatchObject({ owner: "alice", revision: expect.any(Number) });
  expect(plans[0]).not.toHaveProperty("data");

  // A change from another device still arrives, with no Flight on.
  await box(page, "Acids reading").blur();
  const phone = await device(browser, "alice.phone", undefined, false);
  await expect(box(phone.page, "Acids reading")).toBeChecked();
  await box(phone.page, "Acids reading").uncheck();
  await phone.context.clock.runFor(3000);
  const { revision } = plans[0] as { revision: number };
  await expect
    .poll(() => saved(phone.page))
    .toMatchObject({ dirty: false, revision: revision + 1 });
  await laptop.context.clock.runFor(31_000);
  await expect.poll(() => saved(page)).toMatchObject({ revision: revision + 1 });
  await expect(box(page, "Acids reading")).not.toBeChecked();
});

test("a report Talon AI wrote on one device shows on another without asking again", async ({
  browser,
}) => {
  const phone = await device(browser, "alice.phone", undefined, true, PHONE);
  const { page } = phone;
  await box(page, "Acids reading").check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  const block = page.getByRole("button", { name: /Acids reading.*unplaced/ });
  await expect(block).toBeEnabled();
  await block.press("Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  await phone.context.clock.fastForward("02:00:00");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "End Flight" }).click();
  await page.getByRole("button", { name: "Not now" }).click();
  const report = (on: Page) => on.getByRole("region", { name: "Written report" });
  await expect(report(page)).toContainText("Written by Talon AI");
  await phone.context.clock.runFor(5000);
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false });
  expect(reportsAsked).toBe(1);

  const laptop = await device(browser, "alice.laptop", undefined, false, LAPTOP);
  await expect(report(laptop.page)).toContainText("You finished Acids reading.");
  await laptop.context.clock.runFor(6000);
  await laptop.page.waitForTimeout(300);
  expect(reportsAsked).toBe(1);
});

test("the sample Flock is labeled and fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`${HOME}?mode=demo&scene=block-ending`);
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(page.getByText("Sample data")).toBeVisible();
  await expect(page.getByRole("heading", { name: "4 flying, 2 landed" })).toBeVisible();
  await expect(page.getByText("Matched tonight: mostly problem sets")).toBeVisible();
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

test("the Flock tab says what a flock has in common, or that few students are on", async ({
  browser,
}) => {
  const { page } = await device(browser, "alice.phone");
  /** Another student, straight to the service. */
  const other = (who: string, work: object) =>
    fetch(`${SERVICE}/students/flock`, {
      method: "PUT",
      headers: { "x-talon-blackbaud-session": `${who}.phone` },
      body: JSON.stringify({
        name: `Bird ${who}`,
        shown: true,
        state: "flying",
        done: 1,
        planned: 2,
        work,
      }),
    });
  const reopen = async () => {
    await page.getByRole("button", { name: "Back to my Flight" }).click();
    await page.getByRole("button", { name: "Flock" }).click();
  };
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(page.getByText("Talon uses the kinds of work in your Flight")).toBeVisible();
  await page.getByLabel("Your Flock name").fill("Quiet Heron");
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.getByText("Talon picks your flock when your Flight starts.")).toBeVisible();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Plan tonight" }).click();
  await box(page, "Bases worksheet").check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  const block = page.getByRole("button", { name: /Bases worksheet.*unplaced/ });
  await expect(block).toBeEnabled();
  await block.press("Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  const placed = async () => (await (await fetch(`${SERVICE}/test/placement`)).json())[0];
  await expect.poll(placed).toMatchObject({ student: "alice" });
  // Nothing about the homework itself was sent.
  const mine = JSON.parse((await placed()).work) as { difficulty: number };
  expect(mine).toEqual({ mix: { "problem set": 1 }, difficulty: expect.any(Number) });

  await other("bob", { mix: { writing: 1 }, difficulty: mine.difficulty });
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(
    page.getByText("Only a few students are on tonight, so you're all in one flock."),
  ).toBeVisible();
  await expect(page.getByText("Matched tonight")).toHaveCount(0);

  for (const who of ["cat", "dan", "eve"]) await other(who, mine);
  await other("fay", { mix: { project: 1 }, difficulty: 10 });
  await reopen();
  await expect(
    page.getByText(
      "Matched tonight: mostly problem sets, about as hard as yours. 1 more is flying tonight.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "5 flying" })).toBeVisible();
  await expect(page.getByText("Bird fay")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  if (process.env.S)
    await page.screenshot({ path: `${process.env.S}/f-matched.png`, fullPage: true });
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
  await phone.page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(phone.page.getByRole("button", { name: "Get new homework" })).toBeVisible();
  if (process.env.S) await phone.page.screenshot({ path: `${process.env.S}/f-lapsed.png` });
  await box(phone.page, "Acids reading").check();
  await expect.poll(() => saved(phone.page)).toMatchObject({ dirty: false, revision: 1 });

  const laptop = await device(browser, "alice.laptop");
  await expect(box(laptop.page, "Acids reading")).toBeChecked();
  await box(laptop.page, "Bases worksheet").check();
  await expect.poll(() => saved(laptop.page)).toMatchObject({ dirty: false, revision: 2 });
  await phone.page.reload();
  await phone.page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(box(phone.page, "Bases worksheet")).toBeChecked();
});

test("a tap before the saved plan arrives isn't taken for a change to it", async ({ browser }) => {
  const phone = await device(browser, "alice.phone");
  await box(phone.page, "Acids reading").check();
  await expect.poll(() => saved(phone.page)).toMatchObject({ dirty: false, revision: 1 });
  const laptop = await device(browser, "alice.laptop");
  await expect(box(laptop.page, "Acids reading")).toBeChecked();
  await box(laptop.page, "Bases worksheet").check();
  await expect.poll(() => saved(laptop.page)).toMatchObject({ dirty: false, revision: 2 });

  let answer = () => {};
  const tapped = new Promise<void>((done) => (answer = done));
  await phone.context.route("**/students/plan", async (route) => {
    await tapped;
    await route.fallback();
  });
  await phone.page.reload();
  await phone.page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(box(phone.page, "Acids reading")).toBeVisible();
  answer();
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
  await page.getByRole("button", { name: "Plan tonight" }).click();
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

const PHONE = { width: 390, height: 844 };
const LAPTOP = { width: 1440, height: 900 };
test("a whole evening moves between a phone and a laptop", async ({ browser }) => {
  test.setTimeout(60_000);
  const phone = await device(browser, "alice.phone", undefined, true, PHONE);
  const problems: string[] = [];
  const watch = (page: Page, name: string) => {
    page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load|WebSocket|ERR_/.test(m.text()))
        problems.push(`${name} console: ${m.text()}`);
    });
  };
  watch(phone.page, "phone");
  const a = phone.page;
  let step = 0;
  const look = async (page: Page, name: string) => {
    const wide = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    if (wide[0]! > wide[1]!) problems.push(`${name}: ${wide[0]} wide in ${wide[1]}`);
    if (process.env.S) {
      const w = page.viewportSize()!.width;
      await page.screenshot({
        path: `${process.env.S}/${String(++step).padStart(2, "0")}-${name}-${w}.png`,
      });
    }
  };
  await look(a, "homework");
  await box(a, "Acids reading").check();
  await box(a, "Bases worksheet").check();
  await a.getByRole("button", { name: "Plan 2 assignments" }).click();
  await expect(a.getByRole("button", { name: /Acids reading.*unplaced/ })).toBeEnabled();
  await phone.context.clock.runFor(1500);
  await look(a, "plan");
  const place = async (title: string, steps: number) => {
    await a.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).press("Enter");
    for (let i = 0; i < steps; i++) await a.keyboard.press("ArrowDown");
    await a.keyboard.press("Enter");
  };
  await place("Acids reading", 3);
  await place("Bases worksheet", 16);
  await look(a, "placed");
  await a.getByRole("button", { name: "Confirm Flight" }).click();
  await expect(a.getByRole("button", { name: "Start now" })).toBeVisible();
  await look(a, "waiting");
  await expect.poll(() => saved(a)).toMatchObject({ dirty: false });

  const laptop = await device(browser, "alice.laptop", undefined, false, LAPTOP);
  watch(laptop.page, "laptop");
  const b = laptop.page;
  // Its clock started when it opened, so it's behind by however long the phone took to plan.
  const now = (page: Page) => page.evaluate(() => Date.now());
  await laptop.context.clock.runFor(Math.max(0, (await now(a)) - (await now(b))));
  const pass = (ms: number) => Promise.all([phone, laptop].map((d) => d.context.clock.runFor(ms)));
  await expect(b.getByRole("button", { name: "Start now" })).toBeVisible();
  await look(b, "waiting");
  await b.getByRole("button", { name: "Start now" }).click();
  await look(b, "clicked");
  await pass(3000);
  await expect.poll(() => saved(b)).toMatchObject({ dirty: false });
  await pass(6000);
  await expect(a.getByRole("button", { name: "Hold to finish" })).toBeVisible();
  await look(a, "flying");
  await look(b, "flying");

  // A break and more time, both on the phone.
  // Jumping there at once would send every check in one go. This block ends about 6:05:30 and the
  // next one runs about 6:06:30, so a slow computer doesn't push either into another minute.
  const jump = (time: string) =>
    Promise.all([phone, laptop].map((d) => d.context.clock.fastForward(time)));
  await jump("04:35");
  await a.getByRole("button", { name: "Take a break" }).click();
  await pass(500);
  await look(a, "break");
  const stop = a.getByRole("button", { name: /End break|Resume|Back to work|Cancel/ }).first();
  await stop.click();
  await pass(500);
  await a.getByRole("button", { name: "More time" }).click();
  await look(a, "more-time");
  await a.getByRole("button", { name: /^10/ }).click();
  await a.getByRole("button", { name: "Update plan" }).click();
  await expect(a.getByText("Plan updated.")).toBeVisible();
  await pass(8000);
  await expect.poll(() => saved(a)).toMatchObject({ dirty: false });
  const time = (p: Page) =>
    p.evaluate(() =>
      document
        .querySelector("talon-app")!
        .shadowRoot!.querySelector(".digits")
        ?.textContent?.replace(/\s/g, ""),
    );
  await pass(6000);
  const [left, right] = [await time(a), await time(b)];
  const secs = (t?: string) => (t ?? "0:0").split(":").reduce((x, y) => x * 60 + Number(y), 0);
  if (Math.abs(secs(left) - secs(right)) > 5) problems.push(`timers differ: ${left} and ${right}`);

  const hold = async (page: Page) => {
    await page.getByRole("button", { name: "Hold to finish" }).hover();
    await page.mouse.down();
    await pass(1300);
    await page.mouse.up();
  };
  await hold(b);
  await expect(b.getByRole("button", { name: "Hold to finish" })).toHaveCount(0);
  await pass(3000);
  await look(b, "between");
  await pass(6000);
  await expect(a.getByRole("button", { name: "Hold to finish" })).toHaveCount(0);
  await look(a, "between");
  await jump("00:45");
  await a.getByRole("button", { name: "Start now" }).click();
  await pass(9000);
  await hold(a);
  await pass(4000);
  await expect(a.getByText("Plan updated.")).toHaveCount(0);
  // Finished blocks show when they were worked on.
  await expect(a.locator(".schedule .when")).toHaveText(["6:00 PM – 6:05 PM", "6:06 PM – 6:06 PM"]);
  await look(a, "all-done");
  await a.getByRole("button", { name: "End Flight" }).first().click();
  await expect(a.getByRole("heading", { name: "Next-day report" })).toBeVisible();
  const offer = a.getByRole("dialog", { name: "Want a quick quiz?" });
  await expect(offer).toBeVisible();
  await look(a, "offer");
  await offer.getByRole("button", { name: "Take the quiz" }).click();
  await expect(a.getByText("What leaves an acid")).toBeVisible();
  await look(a, "quiz");
  await a.getByRole("button", { name: "A neutron" }).click();
  await expect(a.getByRole("heading", { name: "Quiz review" })).toBeVisible();
  await look(a, "quiz-review");
  await a.getByRole("button", { name: "See report" }).click();
  await expect(a.getByText(/^\s*Combined rating:\s*\d+\s*$/)).toBeVisible();
  await pass(2000);
  await look(a, "report");
  await expect.poll(() => saved(a)).toMatchObject({ dirty: false });
  // All at once, the 20 seconds a request may take would run out before the service could answer.
  for (let i = 0; i < 7; i++) {
    await pass(5000);
    await b.waitForTimeout(100);
  }
  await expect(b.getByRole("heading", { name: "Next-day report" })).toBeVisible();
  await expect(b.getByRole("dialog", { name: "Want a quick quiz?" })).toHaveCount(0);
  await look(b, "report");
  for (const p of [a, b])
    for (const tab of ["Topics", "Flock"]) {
      await p.getByRole("button", { name: tab, exact: true }).click();
      await pass(500);
      await look(p, tab.toLowerCase());
    }

  // The next afternoon starts a new evening on both.
  await jump("21:00:00");
  await a.getByRole("button", { name: "Report", exact: true }).click();
  await look(a, "next-afternoon");
  await a.getByRole("button", { name: "Plan tonight's homework" }).click();
  await expect(box(a, "Acids reading")).toHaveCount(0);
  await look(a, "second-evening");
  expect(problems).toEqual([]);
});
