import { expect, test, type Page } from "@playwright/test";

const HOSTED = "http://hosted.localhost:4173/";

/** Opens Talon with no school linked and two assignments added by hand, ready to be planned. */
async function plan(page: Page) {
  await page.addInitScript(() => localStorage.setItem("talon-choice-log", '{"recording":"off"}'));
  await page.route("**/api/**", (route) => route.fulfill({ status: 404, body: "no" }));
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await page.goto(HOSTED);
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
}
/** Moves a waiting block onto the timeline, `steps` places below the first one. */
async function place(page: Page, title: string, steps: number) {
  await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).focus();
  await page.keyboard.press("Enter");
  for (let i = 0; i <= steps; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
}

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    timezoneId: "America/New_York",
    reducedMotion: "reduce",
  });

  test("a plan that can't be confirmed says why, where the student can see it", async ({
    page,
  }) => {
    await plan(page);
    await place(page, "Cell respiration", 0);
    await place(page, "Essay draft", 2);
    await page.mouse.move(195, 400);
    await page.mouse.wheel(0, 900);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    const problem = page.getByRole("alert");
    await expect(problem).toHaveText("Some blocks overlap. Move or shorten one first.");
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/night/problem.png` });
    await expect(problem).toBeInViewport({ ratio: 1 });
  });

  test("a message never covers the assignment, and a break form closes with its block", async ({
    page,
  }) => {
    await plan(page);
    await place(page, "Cell respiration", 0);
    await place(page, "Essay draft", 30);
    // The marker for the current time takes the place of an hour it would cover.
    await expect(page.getByRole("img", { name: /^Current time/ })).toBeAttached();
    await expect(page.locator(".tick span", { hasText: /^6:00/ })).toHaveCount(0);
    await expect(page.locator(".tick span", { hasText: /^7:00/ })).toHaveCount(1);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    const later = page.getByRole("button", { name: "Not now" });
    if (await later.isVisible()) await later.click();

    if (process.env.S) await page.screenshot({ path: `${process.env.S}/night/started.png` });
    const heading = page.getByRole("heading", { name: "Cell respiration worksheet" }).first();
    const message = page.getByRole("status").filter({ hasText: "started" });
    await expect(message).toBeVisible();
    const [said, name, logo] = await Promise.all(
      [message, heading, page.getByRole("button", { name: "Settings" })].map((x) =>
        x.boundingBox(),
      ),
    );
    expect(said!.y + said!.height).toBeLessThanOrEqual(name!.y);
    expect(said!.x + said!.width).toBeLessThanOrEqual(logo!.x);

    await page.getByRole("button", { name: "Take a break" }).click();
    await expect(page.getByText("Break length in minutes")).toBeVisible();
    await page.clock.fastForward("50:00");
    await expect(page.getByRole("heading", { name: /worksheet ended/ })).toBeVisible();
    await expect(page.getByText("Break length in minutes")).toHaveCount(0);

    // Nobody said it was finished, so the report counts what was planned, not the time since.
    await page.getByRole("button", { name: "End Flight" }).click();
    await page.getByRole("button", { name: "See report" }).click();
    await expect(page.getByText(/^(39|40) of 40 min$/)).toBeVisible();
  });

  test("finished work shows when it really ran", async ({ page }) => {
    await plan(page);
    await place(page, "Cell respiration", 0);
    await place(page, "Essay draft", 30);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    const later = page.getByRole("button", { name: "Not now" });
    if (await later.isVisible()) await later.click();
    await page.clock.fastForward("20:00");
    await page.getByRole("button", { name: "More time" }).click();
    await page.getByRole("button", { name: "Update plan" }).click();
    await page.getByRole("button", { name: "Hold to finish" }).focus();
    await page.keyboard.down("Enter");
    await page.waitForTimeout(1500);
    await page.keyboard.up("Enter");
    const finished = page.getByRole("listitem").filter({ hasText: "Cell respiration" });
    await expect(finished).toContainText(/6:00\sPM – 6:20\sPM/);
  });
});
