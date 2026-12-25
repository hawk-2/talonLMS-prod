import { expect, test, type Page } from "@playwright/test";

const tab = (page: Page) =>
  page.locator("nav").getByRole("button", { name: "Home", exact: true }).filter({ visible: true });
const title = (page: Page) => page.locator(".home-title");
const rows = (page: Page) => page.locator(".home-rows li");

/** Everything on Home is on the screen at once. */
async function fits(page: Page) {
  expect(
    await page.evaluate(() => {
      const root = document.documentElement;
      return [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight];
    }),
  ).toEqual([0, 0]);
  await expect(page.locator(".home-card .primary")).toBeInViewport({ ratio: 1 });
}

for (const [width, height] of [
  [390, 844],
  [1280, 800],
] as const)
  test.describe(`Home at ${width}px`, () => {
    test.use({ viewport: { width, height }, timezoneId: "America/New_York" });
    const see = async (page: Page, name: string) => {
      await fits(page);
      if (process.env.S) {
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${process.env.S}/home-${name}-${width}.png` });
      }
    };

    test("shows what's due, and planning is one tap away", async ({ page }) => {
      await page.goto("/?scene=planning");
      // The scene itself still opens where the video and the links expect it.
      await expect(page.locator(".page-title")).toHaveText("Hard classes");
      await tab(page).click();
      await expect(title(page)).toHaveText("4 due tomorrow");
      await expect(rows(page)).toHaveCount(4);
      await expect(rows(page).first()).toHaveText(/Titration reading\s*9:00 AM/);
      await see(page, "to-plan");
      await page.getByRole("button", { name: "Plan tonight" }).click();
      await expect(page.locator(".page-title")).toHaveText("Hard classes");
    });

    test("shows the time left while a Flight is on", async ({ page }) => {
      await page.goto("/?scene=block-ending");
      await expect(page.locator(".page-title")).toHaveText("Flight in progress");
      await tab(page).click();
      await expect(title(page)).toHaveText("Titration reading");
      await expect(page.getByRole("timer")).toHaveText("01:00");
      await see(page, "flying");
      await page.getByRole("button", { name: "Open Flight" }).click();
      await expect(page.locator(".page-title")).toHaveText("Flight in progress");
    });

    test("says the night is done, and offers the quiz", async ({ page }) => {
      await page.goto("/?scene=quiz");
      await expect(page.locator(".page-title")).toHaveText("End of Flight");
      await tab(page).click();
      await expect(title(page)).toHaveText("Done for tonight");
      await see(page, "done");
      await page.getByRole("button", { name: "Take the 2-minute quiz" }).click();
      await expect(title(page)).toHaveCount(0);
      await tab(page).click();
      await expect(page.getByRole("button", { name: "Back to the quiz" })).toBeVisible();
    });

    test("the next day leads to the report", async ({ page }) => {
      await page.goto("/?scene=next-day");
      await expect(page.locator(".page-title")).toHaveText("Next-day report");
      await tab(page).click();
      await expect(page.getByText("Your report is ready.")).toBeVisible();
      await see(page, "next-day");
      await page.getByRole("button", { name: "See your report" }).click();
      await expect(page.locator(".page-title")).toHaveText("Next-day report");
    });

    test("Settings goes back to Home", async ({ page }) => {
      await page.goto("/?scene=planning");
      await tab(page).click();
      await page.getByRole("button", { name: "Settings" }).filter({ visible: true }).click();
      await expect(title(page)).toHaveCount(0);
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(title(page)).toBeVisible();
    });
  });
