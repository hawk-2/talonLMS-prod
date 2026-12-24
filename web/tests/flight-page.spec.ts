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

  test("a new minute leaves a block the student is still changing alone", async ({ page }) => {
    await plan(page);
    // The first number Talon gives each block has to be in before the minute changes.
    await expect(
      page.getByRole("button", { name: /unplaced/ }).filter({ hasText: /\d\s*min/ }),
    ).toHaveCount(2);
    await page.getByRole("button", { name: /Essay draft.*unplaced/ }).focus();
    for (const key of ["Enter", "ArrowDown", "ArrowDown"]) await page.keyboard.press(key);
    const block = page.getByRole("button", { name: /^Essay draft, editable, 6:05 PM/ });
    await expect(block).toBeFocused();
    await page.clock.fastForward("01:00");
    await expect(page.getByRole("img", { name: "Current time 6:01 PM" })).toBeAttached();
    await expect(block).toBeFocused();
    await page.keyboard.press("Enter");

    // The same goes for a length that's been picked but not saved yet.
    await page.getByRole("button", { name: /Cell respiration.*unplaced/ }).click();
    const minutes = page.getByRole("slider", { name: /^Minutes for Cell/ });
    const before = Number(await minutes.getAttribute("aria-valuenow"));
    await page.getByRole("button", { name: "Lengthen by 5 minutes" }).click();
    await page.clock.fastForward("01:00");
    await expect(page.getByRole("img", { name: "Current time 6:02 PM" })).toBeAttached();
    await expect(minutes).toHaveAttribute("aria-valuenow", String(before + 5));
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

  test("a typed request changes the plan, and only the plan", async ({ page }) => {
    await page.route("**/signin/config.json", (r) =>
      r.fulfill({ json: { relay: "ws://127.0.0.1:1/" } }),
    );
    await page.route("**/ai/healthz", (r) => r.fulfill({ json: { ok: true } }));
    await page.route("**/estimate", (r) =>
      r.fulfill({
        json: { ok: true, rating: { complexity: 3, volume: 3, reason: "One page of questions." } },
      }),
    );
    let sent: { text: string; now: string; blocks: { id: string; title: string }[] } | undefined;
    let answer = (): unknown => null;
    await page.route("**/ask", (r) => {
      sent = r.request().postDataJSON();
      return r.fulfill({ json: { ask: answer() } });
    });
    await plan(page);
    // The estimates come back before anything can be placed.
    await expect(
      page.getByRole("button", { name: /unplaced/ }).filter({ hasText: /\d\s*min/ }),
    ).toHaveCount(2);
    await place(page, "Cell respiration", 0);
    await place(page, "Essay draft", 30);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    const later = page.getByRole("button", { name: "Not now" });
    if (await later.isVisible()) await later.click();

    const box = page.getByRole("textbox", { name: "Ask Talon AI for a change" });
    await expect(box).toBeInViewport({ ratio: 1 });
    answer = () => ({
      change: "move",
      blockId: sent!.blocks.find((b) => b.title === "Essay draft")!.id,
      start: "21:30",
    });
    await box.fill("Move my essay to 9:30");
    await box.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Essay draft" })).toHaveText(
      /Essay draft now starts at 9:30\sPM\./,
    );
    await expect(box).toHaveValue("");
    expect(sent).toMatchObject({ text: "Move my essay to 9:30", now: "18:00" });

    // Anything that isn't a change to the plan leaves it alone, and the words stay to be fixed.
    answer = () => ({ change: "essay", text: "Here is your essay" });
    await box.fill("Write my essay for me");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Talon AI couldn't make that change. Ask for more time, a break or a new start time.",
    );
    await expect(box).toHaveValue("Write my essay for me");
    await expect(page.getByText("Here is your essay")).toHaveCount(0);

    await page.route("**/ask", (r) => r.abort(), { times: 1 });
    await box.press("Enter");
    await expect(page.getByRole("alert")).toHaveText(
      "Talon AI didn't answer. Try again, or use the buttons below.",
    );

    answer = () => ({ change: "break", minutes: 10 });
    await box.fill("I need ten minutes");
    await box.press("Enter");
    await expect(page.getByRole("heading", { name: "Break paused" })).toBeVisible();
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [414, 896],
      [768, 1024],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(box).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (process.env.S) await page.screenshot({ path: `${process.env.S}/v/ask-${width}.png` });
    }
  });

  test("without a model there's no box to ask in", async ({ page }) => {
    await plan(page);
    await place(page, "Cell respiration", 0);
    await place(page, "Essay draft", 30);
    await page.getByRole("button", { name: "Confirm Flight" }).click();
    await expect(page.getByRole("button", { name: "Take a break" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: /Ask Talon/ })).toHaveCount(0);
  });
});
