import { expect, test, type Page } from "@playwright/test";

/** Two blocks by hand, 40 minutes at 6:00 and one at 9:00, with the first one running. */
async function fly(page: Page) {
  await page.addInitScript(() => localStorage.setItem("talon-choice-log", '{"recording":"off"}'));
  await page.route("**/api/**", (route) => route.fulfill({ status: 404, body: "no" }));
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await page.goto("http://hosted.localhost:4173/");
  const install = page.getByRole("button", { name: "Got it" });
  if (await install.isVisible()) await install.click();
  await page.getByRole("button", { name: "Add my homework by hand" }).click();
  for (const title of ["Cell respiration worksheet", "Essay draft"]) {
    if (!(await page.getByLabel("Title").isVisible()))
      await page.getByText("Add other work").click();
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Class", { exact: true }).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add work" }).click();
  }
  await page.getByRole("button", { name: "Plan 2 assignments" }).click();
  for (const [title, steps] of [
    ["Cell respiration", 0],
    ["Essay draft", 9],
  ] as const) {
    await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i <= steps; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
  }
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  const later = page.getByRole("button", { name: "Not now" });
  if (await later.isVisible()) await later.click();
}
async function takeBreak(page: Page, minutes: number) {
  await page.getByRole("button", { name: "Take a break" }).click();
  await page.getByLabel("Break length in minutes").fill(String(minutes));
  await page.getByRole("button", { name: "Update plan" }).click();
  await expect(page.getByRole("heading", { name: "Break paused" })).toBeVisible();
}

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const)
  test.describe(`${width} pixels wide`, () => {
    test.use({
      viewport: { width, height },
      timezoneId: "America/New_York",
      reducedMotion: "reduce",
    });
    const shot = (page: Page, name: string) =>
      process.env.S ? page.screenshot({ path: `${process.env.S}/${name}-${width}.png` }) : null;

    test("Resume brings back the timer and the later block's time", async ({ page }) => {
      await fly(page);
      await page.clock.fastForward("10:00");
      // On a phone the schedule is in the page but closed.
      const essay = page.locator("ul.schedule li").filter({ hasText: "Essay draft" });
      const before = await essay.textContent();
      const timer = page.getByRole("timer", { name: /^Time left/ });

      await takeBreak(page, 60);
      await expect(essay).not.toHaveText(before!);
      await expect(page.getByRole("button", { name: "Take a break" })).toHaveCount(0);
      await page.clock.fastForward("05:00");
      const resume = page.getByRole("button", { name: "Resume" });
      await expect(resume).toBeInViewport({ ratio: 1 });
      await shot(page, "paused");
      await resume.click();

      await expect(page.getByRole("heading", { name: "Break paused" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Take a break" })).toBeVisible();
      await shot(page, "resumed");
      // Ten of the 40 minutes were worked. The clock keeps running while the test reads the page.
      await expect(timer).toHaveText(/^\s*(30:00|29:[3-5]\d)\s*$/);
      await expect(essay).toHaveText(before!);
    });

    test("End break frees the next block once the first is done", async ({ page }) => {
      await fly(page);
      await page.clock.fastForward("10:00");
      await takeBreak(page, 30);
      await page.getByRole("button", { name: "Hold to finish" }).focus();
      await page.keyboard.down("Enter");
      await page.waitForTimeout(1500);
      await page.keyboard.up("Enter");
      await expect(page.getByText("Up next")).toBeVisible();
      await expect(page.getByRole("button", { name: "Start now" })).toHaveCount(0);
      await shot(page, "between");
      await page.getByRole("button", { name: "End break" }).click();
      await page.getByRole("button", { name: "Start now" }).click();
      await expect(page.getByRole("heading", { name: "Essay draft" }).first()).toBeVisible();
      await expect(page.getByRole("timer", { name: /^Time left/ })).toBeVisible();
    });
  });
