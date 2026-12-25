import { expect, test, type Page } from "@playwright/test";
import { finishOpening, flightStarts, paint, startOpening, unpainted } from "./hawk-frames.ts";

const S = process.env.S;
test.use({
  viewport: { width: 390, height: 844 },
  timezoneId: "America/New_York",
  contextOptions: { reducedMotion: "no-preference" },
});
test.beforeEach(({ page }) => unpainted(page));
const opening = (page: Page) => page.locator("#opening");

test("the opening plays each time Talon is opened, and a reload flies the hawk in", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  await startOpening(page, "/");
  await finishOpening(page);
  await page.clock.resume();
  await expect(page.locator(".band talon-hawk")).toBeVisible();
  // Nothing the opening did to the page is left behind.
  expect(await page.locator(".app").getAttribute("style")).toBeFalsy();
  const starts = await flightStarts(page);
  await page.reload();
  await expect.poll(starts).toHaveLength(1);
  expect((await starts())[0]!.right).toBeLessThan(100);
  await expect(opening(page)).toHaveCount(0);
  // Closing Talon and opening it again is a new visit.
  const again = await page.context().newPage();
  await again.goto("/");
  await expect(opening(again)).toBeVisible();
  expect(problems).toEqual([]);
});

test("the page follows the hawk up without ever slipping back", async ({ page }) => {
  await page.addInitScript(() => {
    const tops: number[] = ((window as any).tops = []);
    const look = () => {
      const app = document.querySelector("talon-app")?.shadowRoot?.querySelector(".app");
      if (app && document.querySelector("#opening")) tops.push(app.getBoundingClientRect().top);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await startOpening(page, "/");
  await finishOpening(page);
  const tops: number[] = await page.evaluate(() => (window as any).tops);
  expect(tops.length).toBeGreaterThan(20);
  expect(tops[0]).toBeGreaterThan(600);
  tops.slice(1).forEach((top, i) => expect(top).toBeLessThanOrEqual(tops[i]!));
  expect(Math.abs(tops.at(-1)!)).toBeLessThan(2);
});

/** Counts the logos on every frame, and notes where the logo is. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const seen: { logos: number; y?: number }[] = ((window as any).seen = []);
    const look = () => {
      const logos = document.querySelectorAll("#talon-logo, #opening img");
      seen.push({ logos: logos.length, y: logos[0]?.getBoundingClientRect().y });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });

for (const [name, width, height] of [
  ["a phone", 390, 844],
  ["a computer", 1440, 900],
] as const)
  test(`during a Flight on ${name}, the opening leaves the hawk under the timer`, async ({
    page,
  }) => {
    test.slow(); // Each picture of the hawk can take seconds without a graphics card.
    await page.setViewportSize({ width, height });
    await watch(page);
    await startOpening(page, "/?scene=block-ending");
    const drawn = page.locator(".hawk-slot talon-hawk");
    await expect(drawn).toBeHidden();
    await finishOpening(page);
    await expect(drawn).toBeVisible();
    // It's home already: nothing flies in a second time.
    expect(await drawn.evaluate((el) => el.getAnimations().length)).toBe(0);
    const seen: { logos: number; y?: number }[] = await page.evaluate(() => (window as any).seen);
    expect(Math.max(...seen.map((s) => s.logos))).toBe(1);
    // It never moves, and once it's gone it never comes back.
    expect(new Set(seen.flatMap((s) => s.y ?? [])).size).toBe(1);
    const last = seen.findLastIndex((s) => s.logos === 1);
    expect(seen.slice(0, last).filter((s) => s.logos === 0).length).toBeLessThan(2);
    await paint(page);
    await page.clock.resume();
    // It keeps beating. It used to glide for four seconds between beats.
    let before = await drawn.screenshot();
    for (let k = 0; k < 6; k++) {
      await page.waitForTimeout(300);
      const now = await drawn.screenshot();
      expect(now.equals(before)).toBe(false);
      before = now;
    }
  });

test("on a page without a hawk, the opening ends and leaves no logo", async ({ page }) => {
  await startOpening(page, "/?scene=next-day");
  await finishOpening(page);
  await expect(page.locator("#talon-logo")).toHaveCount(0);
  await expect(page.getByText("Combined rating")).toBeVisible();
});

test("a Flight that arrives during the opening gets the hawk", async ({ page }) => {
  await startOpening(page, "/");
  await page.clock.runFor(500);
  await page.evaluate(() => {
    const app = document.querySelector("talon-app") as any;
    app.panel = null;
    app.setScene("block-ending");
  });
  await finishOpening(page);
  await expect(page.locator(".hawk-slot talon-hawk")).toBeVisible();
  expect(await page.locator(".app").getAttribute("style")).toBeFalsy();
});

test("a tap ends the opening", async ({ page }) => {
  await startOpening(page, "/");
  await page.clock.runFor(500);
  // The clock is stopped, so only the tap can end it.
  await page.mouse.click(200, 700);
  await expect(opening(page)).toHaveCount(0, { timeout: 500 });
});

test("a slow or missing opening never holds the student up", async ({ page }) => {
  await page.route("**/hawk/hawk.mesh", () => {});
  await page.goto("/");
  await expect(opening(page)).toBeVisible();
  await expect(opening(page)).toHaveCount(0, { timeout: 3000 });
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

for (const [width, height] of [
  [360, 640],
  [390, 844],
] as const)
  test(`the hawk stays clear of the time and the question at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/?scene=block-ending");
    const drawn = page.locator(".stage talon-hawk");
    await expect.poll(async () => (await drawn.boundingBox())?.y).toBeGreaterThan(0);
    // Its box keeps its shape, and it flies below the time.
    await expect
      .poll(async () => {
        const box = (await drawn.boundingBox())!;
        return Math.abs(box.width - box.height);
      })
      .toBeLessThan(1);
    const planned = (await page.locator(".planned").boundingBox())!;
    // The top fifth of the box is empty sky.
    await expect
      .poll(async () => {
        const box = (await drawn.boundingBox())!;
        return box.y + box.height / 5 - (planned.y + planned.height);
      })
      .toBeGreaterThan(0);
    await page.locator('aside[aria-label="Sample controls"] details').evaluate((el) => {
      (el as HTMLDetailsElement).open = true;
    });
    const clock = page.getByLabel("Set sample clock");
    await clock.fill("2026-12-20T16:45");
    await clock.dispatchEvent("change");
    await expect(page.getByRole("heading", { name: "Titration reading ended" })).toBeVisible();
    await expect(drawn).toBeHidden();
    await expect(page.getByRole("button", { name: "Hold to finish" })).toBeHidden();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("button", { name: "Hold to finish" })).toBeVisible();
  });

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 2560, height: 1300 } });
  const hawk = (page: Page) => page.locator(".band talon-hawk");
  const seen = (page: Page) =>
    page.addInitScript(() => sessionStorage.setItem("talon-opening", "1"));

  test("a reload flies the hawk in from the left to fill the sign-in page", async ({ page }) => {
    test.slow(); // Each picture of the hawk can take seconds without a graphics card.
    await seen(page);
    const starts = await flightStarts(page);
    await paint(page);
    await page.goto("/");
    await expect.poll(starts).not.toHaveLength(0);
    // One flight at a time: loading fast isn't mistaken for a Flight starting.
    expect(await starts()).toEqual([
      { left: expect.any(Number), right: expect.any(Number), flights: 1 },
    ]);
    expect((await starts())[0]!.left).toBeLessThan(600);
    await expect
      .poll(() => hawk(page).evaluate((el) => el.getAnimations().length), { timeout: 15_000 })
      .toBe(0);
    const box = (await hawk(page).boundingBox())!;
    const card = (await page.locator("main").boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - card.x / 2)).toBeLessThan(2);
    expect(box.width).toBeGreaterThan(900);
    expect(card.x + card.width).toBeLessThan(2560);
    expect(card.height / card.width).toBeLessThan(1.15);
    // It keeps moving once it's there.
    const first = await hawk(page).screenshot();
    await expect
      .poll(async () => first.equals(await hawk(page).screenshot()), { timeout: 30_000 })
      .toBe(false);
  });

  test("a picture stands in when the hawk can't be drawn", async ({ page }) => {
    await seen(page);
    await page.route("**/hawk/hawk.mesh", (route) => route.abort());
    await page.goto("/");
    const shown = () =>
      hawk(page).evaluate((el) => el.shadowRoot!.querySelector("img")?.naturalWidth ?? 0);
    await expect.poll(shown).toBeGreaterThan(200);
  });

  test("the hawk stays through planning", async ({ page }) => {
    await seen(page);
    await page.goto("/?scene=planning");
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await next.click();
    await expect(page.getByRole("button", { name: "Confirm Flight" })).toBeVisible();
    await expect(hawk(page)).toBeVisible();
  });

  for (const [width, height] of [
    [2560, 1300],
    [1280, 640],
    [900, 700],
  ] as const)
    test(`every step fits its card at ${width} by ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await seen(page);
      await page.goto("/?scene=planning");
      const main = page.locator("main");
      const fits = async (button: string) => {
        const action = page.getByRole("button", { name: button, exact: true });
        await expect(action).toBeInViewport({ ratio: 1 });
        const card = (await main.boundingBox())!;
        const title = (await page.locator(".page-title").boundingBox())!;
        expect(card.y).toBeGreaterThanOrEqual(title.y + title.height);
        expect(card.y + card.height).toBeLessThanOrEqual(height);
        const sideways = await main.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(sideways).toBe(0);
        expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
        return action;
      };
      await (await fits("Continue")).click();
      await (await fits("Continue")).click();
      await fits("Confirm Flight");
      await page.getByRole("button", { name: "Settings" }).click();
      await fits("Done");
    });

  test("a block dragged to the bottom scrolls the timeline in its card", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 640 });
    await seen(page);
    await page.goto("/?scene=planning");
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await next.click();
    const block = page.getByRole("button", { name: /Titration reading.*unplaced/ });
    const box = (await block.boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(400, 300, { steps: 5 });
    await page.mouse.move(400, 530, { steps: 5 });
    const scrolled = () => page.locator("main").evaluate((el) => el.scrollTop);
    await expect.poll(scrolled).toBeGreaterThan(100);
    await page.mouse.up();
    await expect(block).toHaveCount(0);
  });

  test("the hawk flies to its next spot, and stays out of a quiz", async ({ page }) => {
    await seen(page);
    await page.goto("/?scene=planning");
    await page.waitForTimeout(2300);
    const width = () => hawk(page).evaluate((el) => el.getBoundingClientRect().width);
    const large = await width();
    const next = page.getByRole("button", { name: "Continue", exact: true });
    await next.click();
    await next.click();
    await expect.poll(width).toBeLessThan(large / 2);
    await page.goto("/?scene=quiz");
    await page.getByRole("button", { name: "Take quiz" }).click();
    await expect(page.locator("main")).toContainText("What defines the equivalence point?");
    await expect(hawk(page)).toHaveCount(0);
  });

  test("a reload keeps the page's colors until Talon draws", async ({ page }) => {
    await seen(page);
    await page.goto("/");
    await expect(hawk(page)).toBeVisible();
    // Hold Talon's code back, as a slow connection would.
    await page.route("**/assets/main-*.js", async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    await page.reload({ waitUntil: "commit" });
    await page.waitForFunction(() => document.body);
    const ground = await page.evaluate(() => ({
      page: getComputedStyle(document.documentElement).background,
      body: getComputedStyle(document.body).backgroundColor,
    }));
    expect(ground.page).toContain("linear-gradient");
    expect(ground.body).toBe("rgba(0, 0, 0, 0)");
    await expect(hawk(page)).toBeVisible();
    await expect(page.locator("html[data-ground]")).toHaveCount(0);
  });
});
