import { expect, test, type Page } from "@playwright/test";
import { choose } from "./choose.ts";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const PORT = 4176;
const HOME = `http://127.0.0.1:${PORT}/`;
const LINK = (name: string) => `https://calendar.google.com/calendar/ical/${name}/basic.ics`;
let helper: ChildProcess;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("talon-choice-log", '{"recording":"off"}'));
  helper = spawn("bun", ["web/tests/live-fixture.ts"], {
    cwd: path.resolve(import.meta.dirname, "../.."),
    env: { ...process.env, PORT: String(PORT) },
    stdio: "ignore",
  });
  await expect
    .poll(
      () =>
        fetch(`${HOME}live/status`).then(
          (r) => r.ok,
          () => false,
        ),
      { timeout: 15_000 },
    )
    .toBe(true);
});
test.afterEach(async () => {
  const gone = new Promise((resolve) => helper.once("exit", resolve));
  helper.kill();
  await gone;
});

/** Links a school at this time. Goggles form is due that day, so it's already ticked. */
async function start(page: Page, time: string) {
  await page.clock.install({ time: new Date(`2026-12-21T${time}-05:00`) });
  await page.goto(HOME);
  await choose(page, "Blackbaud");
  await page.getByLabel("School username or email").fill("student");
  await page.getByRole("button", { name: "Link Blackbaud" }).click();
  await expect(page.getByRole("button", { name: "Plan 1 assignment" })).toBeVisible();
}
const plan = (page: Page) => page.getByRole("button", { name: "Plan 1 assignment" }).click();
const offer = (page: Page) => page.getByRole("button", { name: "Add my calendar" });

for (const width of [390, 1280]) {
  test.describe(`calendar button on the plan page at ${width}px`, () => {
    test.use({
      viewport: { width, height: 844 },
      timezoneId: "America/New_York",
      permissions: ["clipboard-read", "clipboard-write"],
    });

    test("opens the picture guide and brings tonight's events in", async ({ page }) => {
      await start(page, "18:00:30");
      await plan(page);
      await expect(offer(page)).toHaveCount(1);
      expect((await offer(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await offer(page).click();
      const guide = page.getByRole("dialog", { name: "Add my calendar" });
      await expect(guide.getByRole("listitem")).toHaveCount(4);
      await guide.getByRole("button", { name: "iPhone" }).click();
      await expect(guide.getByText("Turn on Public Calendar")).toBeVisible();
      const box = (await guide.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);

      // Closing it changes nothing, and it opens again.
      await guide.getByRole("button", { name: "Not now" }).click();
      await expect(guide).toBeHidden();
      await offer(page).click();

      // A bad link says so in the pop-up, and the pop-up stays.
      await guide.getByLabel("Or type it here").fill(LINK("gone"));
      await guide.getByRole("button", { name: "Import" }).click();
      await expect(guide.getByRole("alert")).toContainText("doesn't work any more");

      await page.evaluate((text) => navigator.clipboard.writeText(text), LINK("me"));
      await guide.getByRole("button", { name: "Paste my link" }).click();
      await expect(guide).toHaveCount(0);
      await expect(offer(page)).toHaveCount(0);
      await expect(page.getByText("Swim practice").first()).toBeVisible();
      // The block that was waiting still waits: Talon doesn't place it.
      await expect(page.getByRole("button", { name: /Goggles form.*unplaced/ })).toBeVisible();
    });

    test("says so when the calendar has nothing on it tonight", async ({ page }) => {
      // Practice ended at 8.
      await start(page, "21:00:30");
      await plan(page);
      await offer(page).click();
      await page.evaluate((text) => navigator.clipboard.writeText(text), LINK("me"));
      await page.getByRole("button", { name: "Paste my link" }).click();
      const said = page.getByText("Calendar added. It has nothing on it tonight.");
      await expect(said).toBeVisible();
      await expect(offer(page)).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.clock.runFor(5000);
      await expect(said).toHaveCount(0);
    });

    test("a tap frees an event's time, and trips are kept free too", async ({ page }) => {
      await start(page, "18:00:30");
      await plan(page);
      await offer(page).click();
      await page.evaluate((text) => navigator.clipboard.writeText(text), LINK("away"));
      await page.getByRole("button", { name: "Paste my link" }).click();

      // Practice is 7 to 8. Talon asks how far it is, and keeps the trip free once it knows.
      const minutes = page.getByLabel("Minutes from home to Kellerman Pool");
      await expect(minutes).toBeVisible();
      await expect(page.getByText("Trip to Swim practice")).toHaveCount(0);
      await minutes.fill("20");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(minutes).toHaveCount(0);
      await expect(page.getByText("Trip to Swim practice")).toBeVisible();
      await expect(page.getByText("Trip home")).toBeVisible();

      const practice = page.getByRole("button", { name: "Block out Swim practice" });
      await expect(practice).toHaveAttribute("aria-pressed", "true");
      await practice.click();
      await expect(practice).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByText("Trip home")).toHaveCount(0);

      // Homework fits over it now, with no warning.
      const block = page.getByRole("button", { name: /Goggles form/ });
      await block.focus();
      await page.keyboard.press("Enter");
      for (let i = 0; i < 13; i++) await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: /Goggles form.*7:00/ })).toBeVisible();
      await expect(page.getByText(/min overlap/)).toHaveCount(0);

      // Back on, it's in the way again.
      await practice.click();
      await expect(page.getByText(/min overlap/).first()).toBeVisible();

      // Nothing that's saved with the plan says where practice is.
      const saved = await page.evaluate(() => [
        localStorage.getItem("talon-live-ui"),
        localStorage.getItem("talon-calendar"),
      ]);
      expect(saved[0]).toContain("Trip home");
      expect(saved[0]).not.toContain("Kellerman");
      expect(saved[1]).toContain("Kellerman");

      // The homework page has the same switch, and the minutes can be changed.
      await page.getByRole("button", { name: "Back" }).click();
      await page.getByText("Busy times (2)").click();
      await expect(minutes).toHaveValue("20");
      await expect(page.getByRole("checkbox", { name: /Swim practice/ }).first()).toBeChecked();
      const box = (await minutes.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    });

    test("stays away when tonight already has an event", async ({ page }) => {
      await start(page, "18:00:30");
      await page.getByText("Busy times").click();
      const form = page.locator("form", {
        has: page.getByRole("button", { name: "Add busy time" }),
      });
      await form.getByLabel("What").fill("Dinner");
      await form.getByLabel("From").fill("2026-12-21T19:00");
      await form.getByLabel("Minutes").fill("60");
      await form.getByRole("button", { name: "Add busy time" }).click();
      await plan(page);
      await expect(page.getByText("Dinner")).toBeVisible();
      await expect(offer(page)).toHaveCount(0);
    });
  });
}

test("mock data has no calendar button", async ({ page }) => {
  await page.goto("/?scene=planning");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  for (const title of [
    "Titration reading",
    "The Marrowick river fees",
    "Quadratic methods",
    "Character and setting",
    "A weekend account",
  ]) {
    await page.getByRole("button", { name: new RegExp(title) }).click();
    await page.getByRole("slider", { name: `Minutes for ${title}` }).fill("25");
    await page.getByRole("button", { name: new RegExp(title) }).click();
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("talon-calendar")).toBeVisible();
  await expect(offer(page)).toHaveCount(0);
});
