import { expect, test, type Page } from "@playwright/test";
import { choose } from "./choose.ts";
import { flightStarts, unpainted } from "./hawk-frames.ts";

const HOME = "http://hosted.localhost:4173/";
const NAMES = ["Blackbaud", "Google Classroom", "Canvas"] as const;

/** The website's first screen, with every service ready to link and nothing real behind it. */
async function open(page: Page) {
  const context = page.context();
  await context.addInitScript(() => {
    localStorage.setItem("talon-choice-log", '{"recording":"off"}');
    sessionStorage.setItem("talon-opening", "1");
  });
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:1/", google: "test-client" } }),
  );
  for (const own of ["**/api/**", "**/students/**", "**/ai/**"])
    await context.route(own, (r) => r.fulfill({ status: 503, json: { error: "down" } }));
  await page.goto(HOME);
  await expect(page.getByRole("button", { name: "Canvas", exact: true })).toBeVisible();
}
const middle = async (page: Page, what: string) => {
  const box = (await page.locator(what).first().boundingBox())!;
  return box.x + box.width / 2;
};

for (const [width, height] of [
  [390, 844],
  [900, 700],
  [1280, 640],
  [1280, 800],
] as const)
  test(`each school has its own page at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const shot = async (name: string) =>
      process.env.S && page.screenshot({ path: `${process.env.S}/login-${name}-${width}.png` });
    await shot("choose");
    for (const name of NAMES) {
      await choose(page, name);
      await expect(page.getByRole("heading", { name: `Link ${name}` })).toBeVisible();
      await expect(page.getByRole("listitem")).toHaveCount(4);
      // The keyboard carries on from the new page.
      await expect(page.getByRole("region", { name: `Link ${name}` })).toBeFocused();
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(sideways).toBeLessThanOrEqual(0);
      if (width >= 900) {
        // The card is on the left and doesn't scroll. The hawk is across from it.
        const card = page.locator("main");
        expect(await card.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
        expect(await middle(page, "main")).toBeLessThan(width / 2);
      }
      expect(await middle(page, ".band talon-hawk")).toBeGreaterThan(width / 2);
      await shot(name.split(" ")[0]!);
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Link your school" })).toBeVisible();
    }
    if (width >= 900) {
      expect(await middle(page, "main")).toBeGreaterThan(width / 2);
      expect(await middle(page, ".band talon-hawk")).toBeLessThan(width / 2);
    }
  });

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });
  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ] as const)
    test(`the hawk crosses over and leaves nothing behind at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await unpainted(page);
      const starts = await flightStarts(page);
      await open(page);
      const hawk = page.locator(".band talon-hawk");
      const still = () => hawk.evaluate((el) => el.getAnimations().length);
      await expect.poll(still, { timeout: 15_000 }).toBe(0);
      const from = (await starts()).length;

      await choose(page, "Blackbaud");
      expect(await starts()).toHaveLength(from + 1);
      // The form takes typing while the hawk is still in the air.
      await page.getByLabel("School username or email").fill("student");
      expect(await still()).toBe(1);
      await expect.poll(still, { timeout: 15_000 }).toBe(0);
      expect(await middle(page, ".band talon-hawk")).toBeGreaterThan(width / 2);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator(".band .perch")).toHaveCount(1);
      await expect(page.getByLabel("School username or email")).toHaveValue("student");

      // Changing your mind halfway doesn't leave extra pages or buildings either.
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await choose(page, "Canvas");
      await expect.poll(still, { timeout: 15_000 }).toBe(0);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator(".band .perch")).toHaveCount(1);
      await expect(page.getByLabel("Access token")).toBeVisible();
    });
});
