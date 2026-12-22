import { expect, test, type Page } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  timezoneId: "America/New_York",
  contextOptions: { reducedMotion: "no-preference" },
});

const hawk = (page: Page) => page.locator(".band talon-hawk");
const picture = (page: Page) =>
  hawk(page).evaluate((el) => el.shadowRoot!.querySelector("canvas")!.toDataURL());
const flights = (page: Page) => hawk(page).evaluate((el) => el.getAnimations().length);
const see = (page: Page, state: "hidden" | "visible") =>
  page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

async function open(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("talon-opening", new Date().toDateString());
    sessionStorage.setItem("talon-opening", "1");
  });
  // The planning steps have no header hawk on a phone. The first page does.
  await page.goto("/");
  // An undrawn canvas is 300 wide. The phone images are 600.
  await expect
    .poll(() => hawk(page).evaluate((el) => el.shadowRoot!.querySelector("canvas")!.width))
    .toBe(600);
}

test("the hawk on a phone never stops beating", async ({ page }) => {
  await open(page);
  let last = await picture(page);
  for (let k = 0; k < 10; k++) {
    await page.waitForTimeout(300);
    const next = await picture(page);
    expect(next).not.toBe(last);
    last = next;
  }
});

test("the hawk flies in again when Talon comes back", async ({ page }) => {
  await open(page);
  await expect.poll(() => flights(page)).toBe(0);
  const home = (await hawk(page).boundingBox())!;
  await see(page, "hidden");
  await expect(hawk(page)).toBeHidden();
  // Read the start in the same step as the return, before the flight has moved.
  const start = await hawk(page).evaluate((el) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    return { right: el.getBoundingClientRect().right, flights: el.getAnimations().length };
  });
  expect(start.right).toBeLessThanOrEqual(0);
  expect(start.flights).toBe(1);
  await expect(hawk(page)).toBeVisible();
  // Coming back twice still leaves one flight.
  await see(page, "hidden");
  await see(page, "visible");
  expect(await flights(page)).toBe(1);
  await expect.poll(() => flights(page), { timeout: 3000 }).toBe(0);
  const end = (await hawk(page).boundingBox())!;
  expect(Math.abs(end.x - home.x)).toBeLessThan(1);
  expect(Math.abs(end.y - home.y)).toBeLessThan(1);
});

test("with reduced motion the hawk stays still and in sight", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const first = await picture(page);
  await see(page, "hidden");
  await see(page, "visible");
  await expect(hawk(page)).toBeVisible();
  expect(await flights(page)).toBe(0);
  await page.waitForTimeout(700);
  expect(await picture(page)).toBe(first);
});
