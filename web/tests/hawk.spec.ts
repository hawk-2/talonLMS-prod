import { expect, test, type Page } from "@playwright/test";

const S = process.env.S;
test.use({
  viewport: { width: 390, height: 844 },
  timezoneId: "America/New_York",
  contextOptions: { reducedMotion: "no-preference" },
});
const opening = (page: Page) => page.locator("#opening");

test("the opening plays once a day and leaves the page ready", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/");
  await expect(opening(page)).toBeVisible();
  await expect(opening(page)).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator(".band talon-hawk")).toBeVisible();
  await page.reload();
  await expect(page.locator(".band talon-hawk")).toBeVisible();
  await expect(opening(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("a tap ends the opening", async ({ page }) => {
  await page.goto("/");
  await expect(opening(page)).toBeVisible();
  await page.mouse.click(200, 700);
  await expect(opening(page)).toHaveCount(0, { timeout: 500 });
});

test("a slow or missing opening never holds the student up", async ({ page }) => {
  await page.route("**/hawk/*-opening.bin", () => {});
  await page.goto("/");
  await expect(opening(page)).toBeVisible();
  await expect(opening(page)).toHaveCount(0, { timeout: 2500 });
  await expect(page.getByRole("button", { name: "Add my homework by hand" })).toBeVisible();
});

test("the hawk's color is picked in Settings and stays", async ({ page }) => {
  await page.goto("/?scene=planning");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Lagoon" }).check();
  if (S) await page.screenshot({ path: `${S}/hawk2/s-settings.png` });
  await page.reload();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("radio", { name: "Lagoon" })).toBeChecked();
});
