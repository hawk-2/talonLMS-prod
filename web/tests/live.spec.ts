import { expect, test, type Page } from "@playwright/test";
import { choose } from "./choose.ts";
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const PORT = 4191;
const HOME = `http://127.0.0.1:${PORT}/`;
let helper: ChildProcess;

test.beforeEach(async ({ page }) => {
  // Most tests aren't about the test log, so they start with its question answered.
  await page.addInitScript(() => {
    if (!localStorage.getItem("talon-choice-log"))
      localStorage.setItem("talon-choice-log", '{"recording":"off"}');
  });
  helper = spawn("bun", ["web/tests/live-fixture.ts"], {
    cwd: path.resolve(import.meta.dirname, "../.."),
    env: { ...process.env, PORT: String(PORT) },
    stdio: "pipe",
  });
  let output = "";
  helper.stderr!.on("data", (chunk) => (output += chunk));
  await expect
    .poll(
      async () => {
        const ok = await fetch(`http://127.0.0.1:${PORT}/live/status`).then(
          (r) => r.ok,
          () => false,
        );
        return ok || output;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
});
test.afterEach(async () => {
  const gone = new Promise((resolve) => helper.once("exit", resolve));
  helper.kill();
  await gone;
});

/** On a phone the schedule is a pop-up. A wider screen shows it under the timer. */
const openSchedule = async (page: Page) => {
  const button = page.getByRole("button", { name: "Flight schedule" });
  if (await button.isVisible()) await button.click();
};
const closeSchedule = async (page: Page) => {
  const button = page.getByRole("button", { name: "Done", exact: true });
  if (await button.isVisible()) await button.click();
};
/** Leaves the test log's question unanswered on the first load. */
const askAgain = (page: Page) =>
  page.addInitScript(() => {
    if (sessionStorage.getItem("asked")) return;
    sessionStorage.setItem("asked", "1");
    localStorage.removeItem("talon-choice-log");
  });
/** Links one account from the linking screen. */
async function link(page: Page, name: "Blackbaud" | "Google Classroom") {
  await choose(page, name);
  if (name === "Blackbaud") await page.getByLabel("School username or email").fill("student");
  await page.getByRole("button", { name: `Link ${name}` }).click();
  await expect(page.getByRole("button", { name: `Cancel ${name} sign-in` })).toBeVisible();
  // The homework list opens by itself once the school is linked.
  await expect(page.getByRole("button", { name: "Refresh" }).first()).toBeVisible();
}
async function fits(page: Page, width: number) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(width);
}
/** Sets each waiting block's length in its pop-up. */
async function setTimes(page: Page, titles: string[], minutes: number) {
  for (const title of titles) {
    await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).click();
    const dialog = page.getByRole("dialog", { name: title });
    const bars = dialog.getByRole("slider", { name: `Minutes for ${title}` });
    while (Number(await bars.getAttribute("aria-valuenow")) > minutes)
      await bars.press("ArrowLeft");
    while (Number(await bars.getAttribute("aria-valuenow")) < minutes)
      await bars.press("ArrowRight");
    await dialog.getByRole("button", { name: "Done" }).click();
  }
}
/** Moves a waiting block onto the calendar, `steps` places below the first one. */
async function place(page: Page, title: string, steps: number) {
  await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).focus();
  await page.keyboard.press("Enter");
  for (let i = 0; i <= steps; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
}
async function holdToFinish(page: Page) {
  await page.getByRole("button", { name: "Hold to finish" }).focus();
  await page.keyboard.down("Enter");
  await page.waitForTimeout(1500);
  await page.keyboard.up("Enter");
}

for (const width of [390, 1280]) {
  test.describe(`live mode at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, timezoneId: "America/New_York" });

    test("runs two evenings on imported homework", async ({ page }) => {
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(e.message));
      await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
      await page.goto(HOME);
      await link(page, "Blackbaud");
      await expect(page.getByLabel(/Acids reading/).first()).toBeVisible();
      await expect(page.getByText("Late", { exact: true })).toBeVisible();

      // The first night: two assignments, one of them already late.
      // Work due today starts ticked, and unticking it sticks after the homework refreshes.
      const today = page.getByRole("checkbox", { name: /Goggles form/ });
      await expect(today).toBeChecked();
      await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(1);
      await page.getByRole("checkbox", { name: "Select all (4)" }).check();
      await expect(page.getByRole("button", { name: "Plan 4 assignments" })).toBeVisible();
      await page.getByRole("checkbox", { name: "Select all (4)" }).uncheck();
      await page.reload();
      await page.getByRole("button", { name: "Plan tonight" }).click();
      await expect(today).not.toBeChecked();
      await page.getByRole("checkbox", { name: /Acids reading/ }).check();
      await page.getByRole("checkbox", { name: /Map quiz practice/ }).check();
      await page.getByRole("checkbox", { name: /Late worksheet/ }).check();
      await page.getByRole("button", { name: "Plan 3 assignments" }).click();
      // Picking the wrong assignment can be undone from the planner.
      await expect(page.getByRole("button", { name: /Map quiz.*unplaced/ })).toBeEnabled();
      // The pop-up has the teacher's own words, which the homework list leaves out.
      await page.getByRole("button", { name: /Map quiz.*unplaced/ }).click();
      await expect(page.getByRole("dialog").getByText("Label the rivers.")).toBeVisible();
      await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await page.getByRole("checkbox", { name: /Map quiz practice/ }).uncheck();
      await page.getByRole("button", { name: "Plan 2 assignments" }).click();
      await setTimes(page, ["Acids reading", "Late worksheet"], 20);
      await expect(page.getByRole("button", { name: /Map quiz/ })).toHaveCount(0);
      await place(page, "Acids reading", 1);
      await place(page, "Late worksheet", 6);
      await page.getByRole("button", { name: "Confirm Flight" }).click();
      // Notifications are offered with the first Flight only.
      await page.getByRole("button", { name: "Not now" }).click();
      await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
      await openSchedule(page);
      const saved = page.waitForEvent("download");
      await page.getByRole("link", { name: "Add to calendar" }).click();
      expect((await saved).suggestedFilename()).toBe("talon.ics");
      await closeSchedule(page);

      // Closing the tab loses nothing, and the real clock keeps running.
      await page.reload();
      await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
      await page.clock.fastForward("20:00");
      await expect(page.getByRole("heading", { name: "Acids reading", exact: true })).toBeVisible();
      await holdToFinish(page);
      await openSchedule(page);
      await page.getByRole("button", { name: "End Flight" }).click();
      // One block is still open, and it's on screen without scrolling.
      await expect(page.getByRole("heading", { name: "Did you finish these?" })).toBeInViewport();
      await expect(page.getByRole("button", { name: "Mark Late worksheet done" })).toBeInViewport();
      if (process.env.S)
        await page
          .waitForTimeout(2600)
          .then(() => page.screenshot({ path: `${process.env.S}/end-${width}.png` }));
      await page.getByRole("button", { name: "See report" }).click();
      const quiz = page.getByRole("dialog", { name: "Want a quick quiz?" });
      await expect(quiz.getByText("Up to 3 questions.")).toBeVisible();
      await expect(quiz.getByText("Acids reading")).toBeVisible();
      if (process.env.S)
        await page.screenshot({ path: `${process.env.S}/offer-quiz-${width}.png` });
      await quiz.getByRole("button", { name: "Not now" }).click();
      await expect(quiz).toHaveCount(0);
      if (process.env.S)
        await page.screenshot({ path: `${process.env.S}/report-${width}.png`, fullPage: true });
      await fits(page, width);
      await page.getByRole("button", { name: /^Take the quiz/ }).click();
      await quiz.getByRole("button", { name: "Take the quiz" }).click();
      await page.getByRole("button", { name: "A neutron" }).click();
      await expect(page.getByRole("heading", { name: "Quiz review" })).toBeVisible();
      await page.getByRole("button", { name: "See report" }).click();
      await expect(page.getByRole("heading", { name: "Next-day report" })).toBeVisible();
      await expect(
        page
          .getByRole("listitem")
          .filter({ hasText: "acids" })
          .filter({ hasText: "Review" })
          .first(),
      ).toBeVisible();
      await expect(page.getByText("Avery")).toHaveCount(0);
      // The report Talon AI wrote came through the helper's own checks.
      const written = page.getByRole("region", { name: "Written report" });
      await expect(written).toContainText("Written by Talon AI");
      await expect(written).toContainText("You finished Acids reading.");
      await fits(page, width);

      // The second night: the first night's estimates must not block the plan.
      await page.clock.fastForward("24:00:00");
      await page.getByRole("button", { name: "Plan tonight's homework" }).click();
      await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toHaveCount(0);
      await page.getByRole("checkbox", { name: /Map quiz practice/ }).check();
      await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
      await setTimes(page, ["Map quiz practice"], 20);
      await place(page, "Map quiz practice", 3);
      const review = page.getByRole("button", { name: /acids.*unplaced/ });
      if (await review.count()) await place(page, "acids", 9);
      await page.getByRole("button", { name: "Confirm Flight" }).click();
      await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
      expect(problems).toEqual([]);
    });

    test("asks for a school first, and only Settings signs out", async ({ page }) => {
      await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
      await page.goto(HOME);
      await expect(page.getByRole("heading", { name: "Link your school" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeEnabled();
      await fits(page, width);
      await link(page, "Blackbaud");
      // Once a school is linked, this screen offers neither mock data nor a way to sign out.
      await page.getByRole("button", { name: "Settings" }).click();
      await page.getByRole("button", { name: "Link another account" }).click();
      await expect(page.getByRole("button", { name: "Turn on mock data" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Sign out/ })).toHaveCount(0);
      await link(page, "Google Classroom");
      await expect(page.getByRole("checkbox", { name: /Vocabulary list/ })).toBeVisible();
      await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toBeVisible();

      // Asking for mock data by address doesn't get past a linked school.
      await page.goto(`${HOME}?mode=demo`);
      await page.getByRole("button", { name: "Settings" }).click();
      // Every class can be marked as difficult here, even one with no work, and it's kept.
      await page.getByRole("checkbox", { name: "Studio Art" }).check();
      await page.reload();
      await page.getByRole("button", { name: "Settings" }).click();
      await expect(page.getByRole("checkbox", { name: "Studio Art" })).toBeChecked();
      await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeDisabled();
      await expect(
        page.getByText("Sign out of Blackbaud and Google Classroom first."),
      ).toBeVisible();
      await fits(page, width);
      await page.getByRole("button", { name: "Sign out of Blackbaud" }).click();
      await expect(page.getByText("Sign out of Google Classroom first.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeDisabled();
      await page.getByRole("button", { name: "Sign out of Google Classroom" }).click();
      await page.getByRole("button", { name: "Turn on mock data" }).click();
      await expect(page.getByText("Sample student")).toBeAttached();
      await page.reload();
      await expect(page.getByText("Sample student")).toBeAttached();

      // Turning mock data off goes back to linking.
      await page.getByRole("button", { name: "Settings" }).click();
      await page.getByRole("button", { name: "Turn off mock data" }).click();
      await expect(page.getByRole("heading", { name: "Link your school" })).toBeVisible();
    });

    test("a school linked elsewhere takes over from mock data", async ({ page }) => {
      await page.goto(`${HOME}?mode=demo`);
      await expect(page.getByText("Sample student")).toBeAttached();
      await page.request.post(`${HOME}live/sign-in`, { data: { account: "google" } });
      await expect(async () => {
        await page.reload();
        await expect(page.getByRole("button", { name: "Settings" })).toBeVisible({ timeout: 1000 });
        await expect(page.getByText("Sample student")).toHaveCount(0, { timeout: 1000 });
      }).toPass();
    });

    test("a helper that stops says so and keeps mock data locked", async ({ page }) => {
      await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
      await page.goto(HOME);
      await link(page, "Google Classroom");
      await expect(page.getByRole("checkbox", { name: /Vocabulary list/ })).toBeVisible();
      await page.route("**/live/**", (route) => route.abort());
      await page.getByRole("button", { name: "Settings" }).click();
      await expect(page.getByRole("alert")).toHaveText(/Talon's helper stopped/);
      await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeDisabled();
      await page.getByRole("button", { name: "Sign out of Google Classroom" }).click();
      await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeDisabled();
    });

    test("works by hand without a helper, and the demo stays separate", async ({ page }) => {
      await page.route("**/live/**", (route) => route.fulfill({ status: 404, body: "no" }));
      await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
      await page.goto(HOME);
      await expect(page.getByText("Can't be linked on this site yet.")).toHaveCount(3);
      await fits(page, width);
      await page.getByRole("button", { name: "Add my homework by hand" }).click();
      await page.getByLabel("Title").fill("Essay draft");
      const course = page.getByLabel("Class", { exact: true });
      await expect(course.locator("option:not([disabled])").first()).toHaveText(/^External/);
      await course.selectOption("Another class…");
      await page.getByLabel("Class name").fill("English");
      await page.getByRole("button", { name: "Add work" }).click();
      await expect(page.getByRole("checkbox", { name: /Essay draft/ })).toBeChecked();
      await page.getByText("Add other work").click();
      await page.getByLabel("Title").fill("Club poster");
      await course.selectOption("External (not for a class)");
      await page.getByRole("button", { name: "Add work" }).click();
      await expect(page.getByRole("checkbox", { name: /Club poster/ })).toBeChecked();
      await page.getByRole("checkbox", { name: /Club poster/ }).uncheck();
      await page.getByText("Busy times").click();
      await page.getByLabel("What", { exact: true }).fill("Dinner");
      await page.getByLabel("Minutes", { exact: true }).fill("45");
      await page.getByRole("button", { name: "Add busy time" }).click();
      await expect(page.getByText(/Dinner:/)).toBeVisible();
      await fits(page, width);
      await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
      await expect(page.getByRole("button", { name: /Essay draft/ })).toBeVisible();
      await page.reload();
      await expect(page.getByRole("button", { name: /Essay draft/ })).toBeVisible();
      await page.getByRole("button", { name: "Settings" }).click();
      await page.getByRole("button", { name: "Turn on mock data" }).click();
      await expect(page.getByText("Sample student")).toBeVisible();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(page.getByText("Titration reading").first()).toBeVisible();
      // It lasts through a reload, but the next visit opens the student's own homework.
      await page.reload();
      await expect(page.getByText("Sample student")).toBeAttached();
      const later = await page.context().newPage();
      await later.goto(HOME);
      await expect(later.getByRole("button", { name: /Essay draft/ })).toBeVisible();
      await later.close();
      await page.getByRole("button", { name: "Settings" }).click();
      await page.getByRole("button", { name: "Turn off mock data" }).click();
      await page.getByRole("button", { name: "Add my homework by hand" }).click();
      await expect(page.getByRole("button", { name: /Essay draft/ })).toBeVisible();
    });
  });
}

test.describe("on an Android phone", () => {
  test.use({
    ...{ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true },
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const LINK = (name: string) => `https://calendar.google.com/calendar/ical/${name}/basic.ics`;
  const PHONE_LINK = "webcal://p01-caldav.icloud.com/published/2/family";

  test("brings in a calendar, sends blocks to Google Calendar and notifies", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
    await page.goto(HOME);
    await link(page, "Blackbaud");
    await page.getByText("Busy times").click();
    await page.getByText("Import from my calendar").click();
    await expect(page.getByRole("button", { name: "Google", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // A wrong link says so, and nothing is kept.
    const typed = page.getByLabel("Or type it here");
    await typed.fill("https://example.com/calendar.ics");
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("isn't a calendar link");
    await typed.fill(LINK("gone"));
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("doesn't work any more");

    await page.evaluate((text) => navigator.clipboard.writeText(text), LINK("me"));
    await page.getByRole("button", { name: "Paste my link" }).click();
    await expect(page.getByText("2 events coming up.")).toBeVisible();
    await fits(page, 412);

    // One that's switched off stays off after the calendar is read again.
    await page
      .getByRole("checkbox", { name: /Swim practice/ })
      .last()
      .uncheck();
    await page.getByRole("button", { name: "Refresh" }).last().click();
    await expect(page.getByText("1 event coming up.")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Plan tonight" }).click();
    await expect(page.getByText("Busy times (1)")).toBeVisible();

    // A second calendar adds its own event. The practice they share shows once, and stays off if
    // it was switched off.
    await page.getByText("Busy times").click();
    await page.getByText("Add another calendar").click();
    await page.evaluate((text) => navigator.clipboard.writeText(text), PHONE_LINK);
    await page.getByRole("button", { name: "Paste my link" }).click();
    const calendars = page.getByRole("list", { name: "Linked calendars" });
    const rows = calendars.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(1)).toContainText("iPhone: Family");
    await expect(rows.nth(1)).toContainText("2 events coming up.");
    await expect(page.getByRole("checkbox", { name: /Swim practice/, checked: true })).toHaveCount(
      1,
    );
    await expect(page.getByText("Busy times (2)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Paste my link" })).toBeHidden();
    await fits(page, 412);

    // The second one stops working. Its events stay, and it's the one named.
    await page.getByRole("button", { name: "Refresh" }).last().click();
    await expect(calendars.getByRole("alert")).toHaveCount(1);
    await expect(calendars.getByRole("alert")).toContainText("iPhone: Family wasn't updated.");
    await expect(rows.nth(0)).toContainText("1 event coming up.");
    await expect(page.getByRole("checkbox", { name: /Dentist/ })).toBeVisible();
    await expect(page.getByText(/icloud\.com|basic\.ics/)).toHaveCount(0);
    await fits(page, 412);

    // Without the first, the practice they share now comes from the second.
    const unlink = page.getByRole("button", { name: "Unlink Google calendar" });
    expect((await unlink.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await unlink.click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByText("Busy times (2)")).toBeVisible();
    await page.getByRole("button", { name: "Unlink iPhone: Family" }).click();
    await expect(page.getByText("Import from my calendar")).toBeVisible();
    await expect(page.getByText("Busy times (")).toHaveCount(0);

    // Linked again, with nothing switched off this time.
    await page.getByText("Import from my calendar").click();
    await page.evaluate((text) => navigator.clipboard.writeText(text), LINK("me"));
    await page.getByRole("button", { name: "Paste my link" }).click();
    await page
      .getByRole("checkbox", { name: /Swim practice/ })
      .last()
      .uncheck();
    await expect(page.getByText("Busy times (1)")).toBeVisible();

    // Goggles form is due today, so it's already ticked.
    await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
    await expect(page.getByText("Swim practice")).toBeVisible();
    await expect(page.getByRole("button", { name: /Goggles form.*unplaced/ })).toBeEnabled();
    await place(page, "Goggles form", 2);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
    await openSchedule(page);
    const add = page.getByRole("link", { name: "Add Goggles form to Google Calendar" });
    await expect(add).toHaveAttribute("href", /action=TEMPLATE&text=Goggles\+form&dates=20261221T/);
    await expect(page.getByRole("link", { name: "Add to calendar" })).toHaveCount(0);

    await page.context().grantPermissions(["clipboard-read", "clipboard-write", "notifications"]);
    await page.getByRole("button", { name: "Turn on notifications" }).click();
    await expect(page.getByText("Notifications are on.")).toBeAttached();
    await expect(page.getByRole("button", { name: "Turn on notifications" })).toHaveCount(0);
    await closeSchedule(page);
    await page.clock.fastForward("00:06");
    await expect(page.getByText("Notifications are on.")).toHaveCount(0);
    await page.clock.fastForward("30:00");
    await expect(page.getByRole("timer")).toBeVisible();

    // A running block is one screen: there's nothing past the skyline to scroll to.
    await page.mouse.move(195, 300);
    await page.mouse.wheel(0, 3000);
    expect(
      await page.evaluate(() => {
        const main = document.querySelector("talon-app")!.shadowRoot!.querySelector("main")!;
        return [
          scrollY,
          document.documentElement.scrollHeight - innerHeight,
          main.scrollHeight - main.clientHeight,
        ];
      }),
    ).toEqual([0, 0, 0]);

    // The tabs open over the Flight, which keeps running.
    await page.getByRole("button", { name: "Report", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Tonight so far" })).toBeVisible();
    await expect(page.getByText("Goggles form", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Topics", exact: true }).click();
    await page
      .getByRole("list", { name: "Classes" })
      .getByRole("button", { name: /Chemistry/ })
      .click();
    await expect(page.getByRole("heading", { name: "Chemistry" })).toBeVisible();
    await expect(page.getByText("They show up after a quiz on this class.")).toBeVisible();
    await page.clock.fastForward("01:00");
    await page.getByRole("button", { name: "Home", exact: true }).click();
    const left = await page.getByRole("timer").textContent();
    await expect.poll(() => page.getByRole("timer").textContent()).not.toBe(left);
    await page.getByRole("button", { name: "Open Flight" }).click();
    await expect(page.getByRole("timer")).toBeVisible();
    await page.getByRole("button", { name: "Assignment details" }).click();
    const about = page.getByRole("dialog", { name: "Goggles form" });
    await expect(about).toContainText("Chemistry · due Dec 21, 2026");
    await expect(about.getByRole("region", { name: "Instructions" })).toContainText(
      "Get it signed.",
    );
    await expect(about.getByRole("link")).toHaveAttribute("href", "https://example.com/form");
    await about.getByRole("button", { name: "Back to work" }).click();
    await expect(about).toHaveCount(0);
    // Android only shows a notification that the service worker made.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const worker = await navigator.serviceWorker.getRegistration("/notify/");
          return (await worker!.getNotifications()).map((n) => n.body);
        }),
      )
      .toContainEqual(expect.stringMatching(/Goggles form started/));
  });

  test("saying no to the log, or pressing Escape, keeps nothing", async ({ page }) => {
    await askAgain(page);
    await page.goto(HOME);
    await page.getByRole("button", { name: "Add my homework by hand" }).click();
    const ask = page.getByRole("dialog", { name: "Talon will record your data" });
    await expect(ask).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ask).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
    await expect(ask).toHaveCount(0);
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByText("The log is off.")).toBeVisible();
  });

  test("a tester who agreed to the shorter log is asked again", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("talon-choice-log", '{"recording":"on","log":{"rows":[],"works":[]}}'),
    );
    await page.goto(HOME);
    await page.getByRole("button", { name: "Add my homework by hand" }).click();
    await expect(page.getByRole("dialog", { name: "Talon will record your data" })).toBeVisible();
  });

  test("a tester's log keeps taps, choices and homework titles on the device", async ({ page }) => {
    await askAgain(page);
    await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
    const sent: string[] = [];
    page.on("request", (r) => sent.push(r.postData() ?? ""));
    await page.goto(HOME);
    await link(page, "Blackbaud");
    const ask = page.getByRole("dialog", { name: "Talon will record your data" });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Accept" }).click();
    await expect(ask).toHaveCount(0);
    await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
    await expect(page.getByRole("button", { name: /Goggles form.*unplaced/ })).toBeEnabled();
    await setTimes(page, ["Goggles form"], 20);
    await place(page, "Goggles form", 2);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByText("The log is on.")).toBeVisible();
    // Without a share sheet the log downloads.
    await page.evaluate(() => Object.assign(navigator, { canShare: undefined }));
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Share my log" }).click();
    const csv = readFileSync(await (await download).path(), "utf8");
    expect(csv).toMatch(/"Set time","[^"]*Goggles form[^"]*","Talon \d+ min, student 20 min"/);
    expect(csv).toMatch(/"Placed homework","[^"]*Goggles form[^"]*","\d+:\d\d PM, 20 min"/);
    expect(csv).toContain('"Went to","","flight"');
    expect(csv).toContain('"Tapped","","Confirm Flight"');
    expect(sent.join()).not.toContain("Placed homework");
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Delete log" }).click();
    await expect(page.getByText("0 choices kept.")).toBeVisible();
  });

  test("Settings shows how to install when the browser makes no offer", async ({ page }) => {
    await page.goto(HOME);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await link(page, "Blackbaud");
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Install Talon" }).click();
    const dialog = page.getByRole("dialog", { name: "Install Talon" });
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await dialog.getByRole("button", { name: "Got it" }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test("Settings explains how to get the browser extension", async ({ page }) => {
  await page.goto(HOME);
  await page.getByRole("button", { name: "Add my homework by hand" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Get the extension" }).click();
  const steps = page.getByRole("dialog", { name: "Get the extension" });
  await expect(steps.getByRole("listitem")).toHaveCount(4);
  const download = page.waitForEvent("download");
  await steps.getByRole("link", { name: "Download" }).click();
  const file = readFileSync(await (await download).path());
  expect(file.subarray(0, 4).toString("latin1")).toBe("PK\x03\x04");
  expect(file.includes("talon-extension/manifest.json")).toBe(true);
  expect(file.includes("talon-extension/test/")).toBe(false);
  await steps.getByRole("button", { name: "Got it" }).click();

  await page.evaluate(() =>
    window.postMessage({ source: "talon-extension", type: "hello", version: "1" }, location.origin),
  );
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Get the extension" })).toHaveCount(0);
});

test.describe("between blocks", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    timezoneId: "America/New_York",
    hasTouch: true,
  });
  test("the schedule shows, and the next block can be changed or started early", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
    await page.goto(HOME);
    await link(page, "Blackbaud");
    await page.getByRole("checkbox", { name: /Goggles form/ }).uncheck();
    await page.getByRole("checkbox", { name: /Acids reading/ }).check();
    await page.getByRole("checkbox", { name: /Late worksheet/ }).check();
    await page.getByRole("button", { name: "Plan 2 assignments" }).click();
    await setTimes(page, ["Acids reading", "Late worksheet"], 20);
    await place(page, "Acids reading", 4);
    await place(page, "Late worksheet", 12);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    await page.getByRole("button", { name: "Not now" }).click();

    // The rest of the evening is on the page, with nothing to open.
    await expect(page.getByText("Up next")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acids reading" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Flight schedule" })).toBeInViewport();
    await expect(page.locator(".schedule li")).toHaveCount(2);
    await expect(page.getByText("Late worksheet")).toBeInViewport();
    // It sits right on the sky, with the city under it and no panel between them.
    const after = page.locator(".flight-scene .after");
    await expect(after).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(after).toHaveCSS("box-shadow", "none");
    await expect(page.locator(".sky-backdrop .skyline")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/New_York|Your homework/)).toHaveCount(0);
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/n-wait.png` });

    await page.getByRole("button", { name: "Change time" }).click();
    await page.getByLabel("Start").fill("18:30");
    await page.getByLabel("Minutes").fill("25");
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/n-change.png` });
    await page.getByRole("button", { name: "Update plan" }).click();
    await expect(page.locator(".schedule li").first()).toContainText("6:30 PM – 6:55 PM");

    await page.getByRole("button", { name: "Start now" }).click();
    await expect(page.getByRole("timer")).toHaveAccessibleName(/2[45] minutes/);
    await page.clock.fastForward("10:00");
    await holdToFinish(page);
    await expect(page.getByRole("heading", { name: "Late worksheet" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start now" })).toBeEnabled();
    await page.getByRole("button", { name: "Report", exact: true }).click();
    await expect(page.locator(".report-rows li").first()).toContainText("10 of 20 min");
    if (process.env.S) {
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${process.env.S}/n-report-live.png` });
    }
    await fits(page, 390);
  });
});

test("the sample evening's report counts the time already worked", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${HOME}?mode=demo&scene=block-ending`);
  await expect(page.getByRole("timer")).toBeVisible();
  // A passing message floats, so the buttons stay under the student's thumb.
  await holdToFinish(page);
  const change = page.getByRole("button", { name: "Change time" });
  await expect(change).toBeVisible();
  // The check mark in the schedule says it, so no note covers the next title.
  await expect(page.getByText("Plan updated.")).toHaveCount(0);
  await page.getByRole("button", { name: "Report", exact: true }).click();
  await expect(page.locator(".report-rows li").first()).toContainText("44 of 45 min");
});

for (const width of [320, 390, 1280])
  test(`the first Flight offers notifications once at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 800 });
    // A test browser refuses notifications without asking, so this stands in for its prompt.
    await page.addInitScript(() => {
      const answer = () => (localStorage.getItem("test-allowed") ? "granted" : "default");
      Object.defineProperty(Notification, "permission", { get: answer });
      Notification.requestPermission = async () => {
        localStorage.setItem("test-allowed", "1");
        return "granted";
      };
    });
    await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
    await page.goto(HOME);
    await link(page, "Blackbaud");
    await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
    await setTimes(page, ["Goggles form"], 20);
    await place(page, "Goggles form", 2);
    const offer = page.getByRole("dialog", { name: "Know when blocks start and end" });
    await expect(offer).toHaveCount(0);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    await expect(offer).toBeVisible();
    await fits(page, width);
    // "Not now" has to stand out from the pop-up, which is light even over the night sky.
    const color = (what: string) => offer.locator(what).evaluate((e) => getComputedStyle(e).color);
    expect(await color(".link")).toBe(await color("h2"));
    if (process.env.S) await page.waitForTimeout(800);
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/offer-${width}.png` });

    if (width === 390) {
      await offer.getByRole("button", { name: "Not now" }).click();
      expect(await page.evaluate(() => localStorage.getItem("test-allowed"))).toBeNull();
      await openSchedule(page);
      await expect(page.getByRole("button", { name: "Turn on notifications" })).toBeVisible();
    } else {
      await offer.getByRole("button", { name: "Turn on notifications" }).click();
      await expect(page.getByText("Notifications are on.")).toBeAttached();
    }
    await expect(offer).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeAttached();
    await expect(offer).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("talon-alerts-asked"))).toBe("1");
  });

test("cancelling a second sign-in stays on the linking screen", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await page.goto(HOME);
  await link(page, "Google Classroom");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Link another account" }).click();
  await choose(page, "Blackbaud");
  await page.getByLabel("School username or email").fill("student");
  await page.getByRole("button", { name: "Link Blackbaud" }).click();
  await page.getByRole("button", { name: "Cancel Blackbaud sign-in" }).click();
  await expect(page.getByRole("button", { name: "Link Blackbaud" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { name: "Link Blackbaud" })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Link your school" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to homework" }).click();
  await expect(page.getByRole("checkbox", { name: /Vocabulary list/ })).toBeVisible();
});

test("work with nothing to study offers no quiz until notes are added", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("talon-alerts-asked", "1"));
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await page.goto(HOME);
  await link(page, "Blackbaud");
  await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
  await setTimes(page, ["Goggles form"], 20);
  await place(page, "Goggles form", 2);
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  await page.getByRole("button", { name: "Start now" }).click();
  await page.clock.fastForward("05:00");
  await holdToFinish(page);
  if (await page.getByRole("button", { name: "End Flight" }).isHidden()) await openSchedule(page);
  await page.getByRole("button", { name: "End Flight" }).click();
  // Everything was done, so there's nothing to confirm and nothing to hand in.
  await expect(page.getByRole("heading", { name: "Next-day report" })).toBeVisible();
  await expect(page.getByText(/^\s*Combined rating:\s*\d+\s*$/)).toBeVisible();
  const quiz = page.getByRole("dialog", { name: "Want a quick quiz?" });
  await expect(quiz).toHaveCount(0);
  await expect(page.getByLabel(/Add notes/)).toBeHidden();
  await expect(page.getByRole("button", { name: "Plan more homework" })).toBeHidden();
  await page.getByText("More options").click();
  await expect(page.getByRole("button", { name: "Plan more homework" })).toBeVisible();
  if (process.env.S) await page.screenshot({ path: `${process.env.S}/more.png`, fullPage: true });
  // The notes box is light by day, so its dark words can be read.
  await page.locator(".app").evaluate((el) => el.setAttribute("data-sky", "day"));
  await expect(page.getByLabel(/Add notes/)).toHaveCSS("color-scheme", "light");
  await page.getByLabel(/Add notes/).fill("Acids give protons.");
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByText("Notes saved. A quiz needs 147 more words.")).toBeVisible();
  await page.getByLabel(/Add notes/).fill("Acids give protons to bases in water. ".repeat(25));
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(quiz.getByText("From your notes")).toBeVisible();
  await quiz.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("button", { name: /^Take the quiz/ })).toBeVisible();
});

for (const width of [390, 1280])
  test(`work with nothing to study is quizzed from an article that's shown at ${width}`, async ({
    page,
  }) => {
    const FACT = "A river is a natural stream of fresh water that flows on land.";
    const LINK = "https://en.wikipedia.org/wiki/River";
    let asked = 0;
    await page.route("**/quiz/article", (r) => {
      asked++;
      const { id } = r.request().postDataJSON() as { id: string };
      return r.fulfill({
        json: {
          source: {
            id: `wikipedia:${id}:River`,
            assignmentId: id,
            kind: "wikipedia",
            link: LINK,
            credit: "River, Wikipedia contributors, CC BY-SA",
            text: `${FACT} ${"Water in a river moves downhill from its source to its mouth. ".repeat(20)}`,
          },
        },
      });
    });
    await page.route("**/quiz", (r) => {
      const { source } = r.request().postDataJSON() as { source: { id: string } };
      const question = {
        id: "r1",
        topic: "rivers",
        sourceId: source.id,
        sourceSentence: FACT,
        question: "What kind of water does a river carry?",
        choices: ["Fresh water", "Salt water", "Melted rock", "Steam"],
        rightChoice: 0,
        explanation: "Rivers are streams of fresh water.",
      };
      return r.fulfill({ json: { questions: [question] } });
    });
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => localStorage.setItem("talon-alerts-asked", "1"));
    await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
    await page.goto(HOME);
    await link(page, "Blackbaud");
    await page.getByRole("checkbox", { name: /Goggles form/ }).uncheck();
    await page.getByRole("checkbox", { name: /Map quiz practice/ }).check();
    await page.getByRole("button", { name: "Plan 1 assignment", exact: true }).click();
    await setTimes(page, ["Map quiz practice"], 20);
    await place(page, "Map quiz practice", 2);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    await page.getByRole("button", { name: "Start now" }).click();
    await page.clock.fastForward("05:00");
    expect(asked).toBe(0);
    await holdToFinish(page);
    await expect.poll(() => asked).toBe(1);
    if (await page.getByRole("button", { name: "End Flight" }).isHidden()) await openSchedule(page);
    await page.getByRole("button", { name: "End Flight" }).click();
    const quiz = page.getByRole("dialog", { name: "Want a quick quiz?" });
    await expect(quiz.getByText("From Wikipedia: River")).toBeVisible();
    await expect(quiz.getByRole("link", { name: "River" })).toHaveAttribute("href", LINK);
    await page.screenshot({ path: test.info().outputPath("offer.png") });
    await quiz.getByRole("button", { name: "Take the quiz" }).click();
    await page.getByRole("button", { name: /Fresh water/ }).click();
    await expect(page.getByRole("heading", { name: "Quiz review" })).toBeVisible();
    await expect(page.getByText(`Source: ${FACT}`)).toBeVisible();
    await expect(page.getByRole("link", { name: /River, Wikipedia/ })).toHaveAttribute(
      "href",
      LINK,
    );
    await page.screenshot({ path: test.info().outputPath("review.png") });
    expect(asked).toBe(1);
  });
