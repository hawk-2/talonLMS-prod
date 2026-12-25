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
/** Mock data on a site with a model, and what the model says about each plan it gets. */
async function openPlan(page: Page, check: (facts: any) => unknown, ai = true) {
  const asked: any[] = [];
  await page.route("**/live/status", (r) =>
    r.fulfill({ json: { helper: true, ai, accounts: [] } }),
  );
  await page.route("**/plan-check", (r) => {
    asked.push(r.request().postDataJSON());
    return r.fulfill({ json: { check: check(asked.at(-1)) } });
  });
  await page.goto("/?scene=planning");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  for (const title of work) {
    await page.getByRole("button", { name: new RegExp(title) }).click();
    await page.getByRole("slider", { name: `Minutes for ${title}` }).fill("20");
    await page.getByRole("button", { name: new RegExp(title) }).click();
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  return asked;
}
const reply = () => ({
  works: { blocks: ["b1"], text: "Titration reading starts at 3 PM, well before it's due." },
  risks: [
    {
      blocks: ["b2", "b3"],
      text: "There's no rest between these, and Quadratic methods is 20 minutes.",
    },
  ],
});
const checkButton = (page: Page) => page.getByRole("button", { name: "Check plan" });
const result = (page: Page) => page.getByRole("region", { name: "Plan check" });

for (const width of [390, 1280])
  test.describe(`plan check at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, timezoneId: "America/New_York" });
    test("says what it noticed, and goes away when the plan changes", async ({ page }) => {
      const asked = await openPlan(page, reply);
      await expect(checkButton(page)).toBeDisabled();
      for (const [i, title] of work.entries()) await place(page, title, 12 + i * 4);
      await checkButton(page).click();
      await expect(result(page)).toContainText("Written by Talon AI");
      await expect(result(page)).toContainText("Titration reading starts at 3 PM");
      await expect(result(page).getByRole("listitem")).toHaveCount(1);
      await expect(result(page)).toBeInViewport();
      await page.waitForTimeout(600);
      await page.screenshot({ path: test.info().outputPath("plan-check.png") });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      // Events go without their names, and saved ids stay in the browser.
      expect(asked).toHaveLength(1);
      expect(asked[0].blocks.map((b: any) => b.id)).toEqual(["b1", "b2", "b3", "b4", "b5"]);
      expect(asked[0].blocks[0]).toMatchObject({ start: 900, end: 920, due: "2026-12-21T09:00" });
      expect(asked[0].events).toEqual([
        { start: 1050, end: 1080 },
        { start: 1080, end: 1110 },
      ]);
      expect(JSON.stringify(asked[0])).not.toContain("Dinner");
      await page
        .getByRole("button", { name: /^A weekend account/ })
        .first()
        .focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(result(page)).toHaveCount(0);
      await page.getByRole("button", { name: "Confirm Flight" }).click();
      await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
    });
    test("a check that fails says so, and the plan can still be confirmed", async ({ page }) => {
      // Telling the student where to move work is refused like any other bad reply.
      const asked = await openPlan(page, () => ({
        works: { blocks: ["b1"], text: "Move Titration reading after dinner." },
        risks: [],
      }));
      for (const [i, title] of work.entries()) await place(page, title, 12 + i * 4);
      await checkButton(page).click();
      await expect(result(page)).toContainText("Talon AI couldn't check this plan.");
      expect(asked).toHaveLength(1);
      await page.getByRole("button", { name: "Confirm Flight" }).click();
      await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
    });
  });

test("without a model there's no button", async ({ page }) => {
  await openPlan(page, reply, false);
  await expect(page.getByRole("button", { name: "Confirm Flight" })).toBeVisible();
  await expect(checkButton(page)).toHaveCount(0);
});
