// Students who link Google Classroom, with or without Blackbaud, against the real student service.
// Google itself is made up here.
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { choose } from "./choose.ts";

const HOME = "http://hosted.localhost:4173/";
// Each worker runs its own service. students.spec.ts uses the ports from 4197.
const PORT = 4397 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);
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

/** A browser with nothing linked, or with a Blackbaud session. `google.who` signs in to Google. */
async function device(browser: Browser, { session = "", width = 390 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    timezoneId: "America/New_York",
  });
  open.push(context);
  const google = { who: "gina", note: true, asked: new URLSearchParams() };
  await context.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:1/", google: "test-client" } }),
  );
  await context.route("https://accounts.google.com/**", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    google.asked = asked;
    const about = btoa(JSON.stringify({ sub: google.who, nonce: asked.get("nonce") }));
    const answer = new URLSearchParams({
      state: asked.get("state")!,
      access_token: "pretend-token",
      expires_in: "3599",
      scope: asked.get("scope")!,
      ...(google.note ? { id_token: `x.${about.replace(/=+$/, "")}.y` } : {}),
    });
    const next = JSON.stringify(`${asked.get("redirect_uri")}#${answer}`);
    return route.fulfill({
      contentType: "text/html",
      body: `<script>location.replace(${next})</script>`,
    });
  });
  await context.route("https://oauth2.googleapis.com/**", (r) => r.fulfill({ body: "" }));
  await context.route("https://classroom.googleapis.com/**", (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const { pathname } = new URL(route.request().url());
    const due = { dueDate: { year: 2026, month: 12, day: 23 }, dueTime: { hours: 4, minutes: 59 } };
    const json = pathname.endsWith("/courses")
      ? { courses: [{ id: "1", name: "Biology" }] }
      : pathname.endsWith("/courseWork")
        ? {
            courseWork: [
              { id: "10", title: "Cells worksheet", ...due },
              { id: "11", title: "Plants reading", ...due },
            ],
          }
        : {};
    return route.fulfill({ json, headers });
  });
  await context.route("**/api/**", (r) => r.fulfill({ status: 503, json: { error: "down" } }));
  await context.route("**/api/snapshot", (r) =>
    r.fulfill({
      json: {
        sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
        assignments: [
          {
            id: "corvus:1",
            title: "Acids reading",
            course: "Chemistry",
            source: "Blackbaud",
            status: "open",
            due: { date: "2026-12-23", time: "08:00" },
          },
        ],
        announcements: [],
        materials: [],
      },
    }),
  );
  await context.route("**/students/**", async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({
      response: await route.fetch({ url: SERVICE + url.pathname + url.search }),
    });
  });
  await context.addInitScript((s) => {
    if (s && !localStorage.getItem("test-begun"))
      localStorage.setItem(
        "talon-blackbaud",
        JSON.stringify({ teamCode: "", blackbaud: { session: s, renewal: "r", instance: "s" } }),
      );
    localStorage.setItem("test-begun", "1");
    localStorage.setItem("talon-choice-log", '{"recording":"off"}');
    localStorage.setItem("talon-alerts-asked", "1");
  }, session);
  const page = await context.newPage();
  await page.goto(HOME);
  return { page, context, google };
}
const box = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(name) });
const saved = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("talon-plan-sync") ?? "{}") as Record<string, unknown>,
  );
const login = (page: Page) => page.evaluate(() => localStorage.getItem("talon-device"));
const table = async (name: string) =>
  (await (await fetch(`${SERVICE}/test/${name}`)).json()) as Record<string, unknown>[];
async function linkFirst(page: Page) {
  await choose(page, "Google Classroom");
  await page.getByRole("button", { name: "Link Google Classroom" }).click();
}
async function linkAnother(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Link another account" }).click();
  await linkFirst(page);
}
const whose = (page: Page) => page.getByRole("dialog", { name: "Are these accounts both yours?" });
const synced = { dirty: false, revision: 1 };

test("a student with only Google gets the same plan, and the Flock, on two devices", async ({
  browser,
}) => {
  const phone = await device(browser);
  await linkFirst(phone.page);
  await box(phone.page, "Cells worksheet").check();
  await expect.poll(() => saved(phone.page)).toMatchObject({ ...synced, owner: "google-gina" });
  expect(phone.google.asked.get("response_type")).toBe("token id_token");
  expect(phone.google.asked.get("scope")!.split(" ")).toContain("openid");

  const laptop = await device(browser, { width: 1280 });
  await linkFirst(laptop.page);
  await expect(box(laptop.page, "Cells worksheet")).toBeChecked();
  await expect(box(laptop.page, "Plants reading")).not.toBeChecked();
  await expect(whose(laptop.page)).toHaveCount(0);

  await laptop.page.getByRole("button", { name: "Flock" }).click();
  await laptop.page.getByLabel("Your Flock name").fill("Quiet Heron");
  await laptop.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(laptop.page.getByRole("heading", { name: "Join the Flock" })).toHaveCount(0);
  expect(await table("flock")).toMatchObject([{ student: "google-gina", name: "Quiet Heron" }]);
});

test("notifications reach the server with only Google linked", async ({ browser }) => {
  const { page, context } = await device(browser);
  await context.grantPermissions(["notifications"], { origin: HOME });
  await context.addInitScript(() => {
    const address = {
      endpoint: "https://fcm.googleapis.com/fcm/send/test",
      keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) },
    };
    const manager = {
      getSubscription: async () => null,
      subscribe: async () => ({ toJSON: () => address }),
    };
    const real = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = async (...args) => {
      const registration = await real(...args);
      Object.defineProperty(registration, "pushManager", { value: manager });
      return registration;
    };
  });
  await page.reload();
  await linkFirst(page);
  await expect(box(page, "Cells worksheet")).toBeVisible();
  await expect.poll(async () => (await table("push")).length).toBe(1);
});

test("plans still save after Google's hour is up, and linking again asks nothing", async ({
  browser,
}) => {
  const { page } = await device(browser);
  await linkFirst(page);
  await box(page, "Cells worksheet").check();
  await expect.poll(() => saved(page)).toMatchObject(synced);
  const first = await login(page);
  await page.clock.fastForward(3_600_000);
  await page.reload();
  await page.getByRole("button", { name: "Plan tonight" }).click();
  await expect(page.getByText(/Google Classroom needs linking again/)).toBeVisible();
  await expect(page.getByText(/Blackbaud/)).toHaveCount(0);
  await box(page, "Plants reading").check();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false, revision: 2 });
  await page.getByRole("button", { name: "Link Google Classroom again" }).click();
  await page.getByRole("button", { name: "Link Google Classroom" }).click();
  await expect(page.getByText(/Google Classroom read/)).toBeVisible();
  await expect.poll(() => login(page)).toBe(first);
  await expect(whose(page)).toHaveCount(0);
  await expect(box(page, "Plants reading")).toBeChecked();
});

for (const width of [390, 1280])
  test(`a Blackbaud student who adds Google keeps their plan everywhere at ${width}px`, async ({
    browser,
  }) => {
    const { page } = await device(browser, { session: "alice.phone", width });
    await box(page, "Acids reading").check();
    await expect.poll(() => saved(page)).toMatchObject({ ...synced, owner: "alice" });
    await linkAnother(page);
    await expect(whose(page)).toBeVisible();
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/whose-${width}.png` });
    // Neither a failed answer nor a reload gets around the question.
    await page.route("**/students/device", (r) => r.abort());
    await whose(page).getByRole("button", { name: "Yes, keep one plan" }).click();
    await expect(page.getByText("Talon couldn't save that. Try again.")).toBeAttached();
    await expect(whose(page)).toBeVisible();
    await page.unroute("**/students/device");
    await page.reload();
    await whose(page).getByRole("button", { name: "Yes, keep one plan" }).click();
    await expect(whose(page)).toHaveCount(0);
    await expect.poll(() => login(page)).toMatch(/^talon_/);
    expect(await saved(page)).toMatchObject({ owner: "alice", dirty: false });
    expect(await table("joined")).toEqual([{ account: "google-gina", student: "alice" }]);

    // A device with only Google opens the same plan.
    const other = await device(browser);
    await linkFirst(other.page);
    await expect(box(other.page, "Acids reading")).toBeChecked();

    // Signing out of one keeps the plan saving. Signing out of both ends it.
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Sign out of Google Classroom" }).click();
    await expect(page.getByRole("button", { name: "Sign out of Blackbaud" })).toBeVisible();
    expect(await login(page)).toMatch(/^talon_/);
    await page.getByRole("button", { name: "Sign out of Blackbaud" }).click();
    await expect.poll(() => login(page)).toBeNull();
    await expect.poll(async () => (await table("device")).length).toBe(1);
  });

test("someone else on a shared computer starts fresh and signs the first student out", async ({
  browser,
}) => {
  const { page } = await device(browser, { session: "alice.shared" });
  await box(page, "Acids reading").check();
  await expect.poll(() => saved(page)).toMatchObject(synced);
  await linkAnother(page);
  await whose(page).getByRole("button", { name: "No, sign out of Blackbaud" }).click();
  await expect(whose(page)).toHaveCount(0);
  await expect.poll(() => saved(page)).toMatchObject({ owner: "google-gina" });
  expect(await page.evaluate(() => localStorage.getItem("talon-blackbaud"))).toBeNull();
  expect(await table("joined")).toEqual([]);
  expect(await table("device")).toMatchObject([{ student: "google-gina" }]);
  await expect(page.getByText("Acids reading")).toHaveCount(0);
});

test("when both accounts have a plan, the student picks one", async ({ browser }) => {
  const phone = await device(browser);
  await linkFirst(phone.page);
  await box(phone.page, "Cells worksheet").check();
  await expect.poll(() => saved(phone.page)).toMatchObject(synced);

  const { page } = await device(browser, { session: "alice.laptop" });
  await page.route("**/estimate", async (r) => {
    await new Promise((done) => setTimeout(done, 1000));
    await r.fulfill({ status: 503, json: {} });
  });
  await box(page, "Acids reading").check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  // A block can't be placed until its first number is in, and without one there's no plan to ask about.
  const waiting = page.getByRole("button", { name: /Acids reading.*unplaced/ });
  await expect(waiting).toBeEnabled();
  await waiting.focus();
  for (const key of ["Enter", "ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  await expect(page.getByRole("button", { name: /^Acids reading, editable/ })).toBeVisible();
  await expect.poll(() => saved(page)).toMatchObject({ dirty: false, owner: "alice" });
  await linkAnother(page);
  await whose(page).getByRole("button", { name: "Yes, keep one plan" }).click();
  const ask = page.getByRole("dialog", { name: "Which plan do you want to keep?" });
  await ask.getByRole("button", { name: "Keep this device's plan" }).click();
  await expect
    .poll(() => saved(page))
    .toMatchObject({ dirty: false, owner: "google-gina", revision: 2 });
  await phone.page.reload();
  // Home only lists the next day something is due, so this looks at the plan itself.
  await phone.page.getByRole("button", { name: "Finish your plan" }).click();
  await expect(phone.page.getByRole("button", { name: /Acids reading/ }).first()).toBeVisible();
  await expect(phone.page.getByRole("button", { name: /Cells worksheet/ })).toHaveCount(0);
  expect(await saved(phone.page)).toMatchObject({
    dirty: false,
    owner: "google-gina",
    revision: 2,
  });
});

test("homework still loads when Google sends no note about who linked", async ({ browser }) => {
  const { page, google } = await device(browser);
  google.note = false;
  await linkFirst(page);
  await expect(box(page, "Cells worksheet")).toBeVisible();
  await page.getByRole("button", { name: "Flock" }).click();
  await expect(
    page.getByText("Link Blackbaud or Google Classroom again in Settings to join."),
  ).toBeVisible();
  expect(await table("device")).toEqual([]);
});
