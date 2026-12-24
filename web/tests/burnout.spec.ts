import { expect, test, type Page } from "@playwright/test";

const work = [
  "Titration reading",
  "The Marrowick river fees",
  "Quadratic methods",
  "Character and setting",
  "A weekend account",
];
/** Arrow steps are five minutes. */
async function place(page: Page, title: string, steps: number) {
  await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).focus();
  await page.keyboard.press("Enter");
  for (let i = 0; i <= steps; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
}

for (const width of [390, 1280])
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, timezoneId: "America/New_York" });
    test("a plan with no breaks warns about burnout and can still be confirmed", async ({
      page,
    }) => {
      await page.goto("/?scene=planning");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      for (const title of work) {
        await page.getByRole("button", { name: new RegExp(title) }).click();
        await page.getByRole("slider", { name: `Minutes for ${title}` }).fill("25");
        await page.getByRole("button", { name: new RegExp(title) }).click();
      }
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      const warnings = page.getByRole("region", { name: "Burnout warnings" });
      await expect(warnings).toHaveCount(0);
      for (const [i, title] of work.entries()) await place(page, title, 12 + i * 5);
      await expect(warnings.getByRole("heading", { name: "Burnout risk" })).toBeVisible();
      await expect(warnings).toContainText("2 hr 5 min without a break");
      await warnings.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath("burnout.png") });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole("button", { name: "Confirm Flight" }).click();
      await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
    });
  });
