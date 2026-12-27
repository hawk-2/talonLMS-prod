import { expect, test, type Page } from "@playwright/test";

const WORK = ["Cell respiration worksheet", "Essay draft", "Spanish reading"];

/** Three 40-minute blocks back to back from 6:00, with the first one running. */
async function fly(page: Page, answer: (ids: Record<string, string>) => unknown) {
  await page.addInitScript(() => localStorage.setItem("talon-choice-log", '{"recording":"off"}'));
  await page.route("**/api/**", (r) => r.fulfill({ status: 404, body: "no" }));
  await page.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:1/" } }),
  );
  await page.route("**/ai/healthz", (r) => r.fulfill({ json: { ok: true } }));
  await page.route("**/estimate", (r) => r.fulfill({ status: 503 }));
  await page.route("**/ask", (r) => {
    const { blocks } = r.request().postDataJSON() as { blocks: { id: string; title: string }[] };
    return r.fulfill({
      json: { ask: answer(Object.fromEntries(blocks.map((b) => [b.title, b.id]))) },
    });
  });
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await page.goto("http://hosted.localhost:4173/");
  const install = page.getByRole("button", { name: "Got it" });
  if (await install.isVisible()) await install.click();
  await page.getByRole("button", { name: "Add my homework by hand" }).click();
  for (const title of WORK) {
    if (!(await page.getByLabel("Title").isVisible()))
      await page.getByText("Add other work").click();
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Class", { exact: true }).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add work" }).click();
  }
  await page.getByRole("button", { name: "Plan 3 assignments" }).click();
  await expect(
    page.getByRole("button", { name: /unplaced/ }).filter({ hasText: /\d\s*min/ }),
  ).toHaveCount(3);
  // Each block goes right after the one before it. The timeline moves in 5-minute steps.
  let steps = 1;
  for (const title of WORK) {
    await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const placed = page.getByRole("button", { name: new RegExp(`^${title}, editable`) });
    const [, hour, minute] = /to (\d+):(\d\d)/.exec((await placed.getAttribute("aria-label"))!)!;
    steps = 1 + ((Number(hour) - 6) * 60 + Number(minute)) / 5;
  }
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  const later = page.getByRole("button", { name: "Not now" });
  if (await later.isVisible()) await later.click();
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

    test("a typed change adds a break and says what moved", async ({ page }) => {
      await fly(page, (ids) => ({ change: "more", blockId: ids[WORK[0]!], minutes: 15 }));
      const times = page.locator("ul.schedule .when");
      await expect(times).toHaveText([/^6:00.*6:40/, /^6:40.*7:15/, /^7:15.*7:45/]);
      const box = page.getByRole("textbox", { name: "Ask Talon AI for a change" });
      await box.fill("I need 15 more minutes");
      await box.press("Enter");

      await expect(page.getByText("Cell respiration worksheet has 15 more minutes.")).toBeVisible();
      const moved = page.locator(".moved-note");
      await expect(moved).toHaveText(
        /^Moved Essay draft to 6:55\sPM, Spanish reading to 7:40\sPM after a 10-minute break\.$/,
      );
      await expect(times).toHaveText([/^6:00.*6:55/, /^6:55.*7:30/, /^7:40.*8:10/]);
      const sizes =
        width < 700
          ? [
              [320, 640],
              [375, 667],
              [width, height],
            ]
          : [[width, height]];
      for (const [w, h] of sizes as [number, number][]) {
        await page.setViewportSize({ width: w, height: h });
        await expect(box).toBeInViewport({ ratio: 1 });
        await expect(moved).toBeInViewport({ ratio: 1 });
        const [note, finish] = await Promise.all([
          moved.boundingBox(),
          page.getByRole("button", { name: "Hold to finish" }).boundingBox(),
        ]);
        expect(note!.y + note!.height).toBeLessThanOrEqual(finish!.y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        if (process.env.S) await page.screenshot({ path: `${process.env.S}/moved-${w}.png` });
      }
      await page.clock.fastForward("00:30");
      await expect(moved).toHaveText("");
    });
  });
