import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";

const web = [resolve("web"), resolve(".")].find((dir) =>
  existsSync(resolve(dir, "public/boot.js")),
)!;

test.use({ contextOptions: { reducedMotion: "no-preference" } });

/** Loads the page with Talon's own code held back, so only /boot.js has painted. */
async function early(page: Page) {
  await page.route("**/assets/*.js", () => {});
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.body);
  return page.evaluate(() => {
    const html = getComputedStyle(document.documentElement);
    return {
      image: html.backgroundImage,
      color: html.backgroundColor,
      position: html.backgroundPosition,
      size: html.backgroundSize,
      body: getComputedStyle(document.body).backgroundColor,
    };
  });
}

for (const [width, height] of [
  [390, 844],
  [1280, 1000],
  [1440, 1600],
] as const) {
  test(`a launch paints the logo first at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem("talon-hawk", "snow"));
    const ground = await early(page);
    expect(ground.image).toContain("/hawk/logo.svg");
    expect(ground.color).toBe("rgb(11, 20, 40)");
    expect(ground.body).toBe("rgba(0, 0, 0, 0)");
    const start = Math.min(1.6, Math.max(1, height / 844));
    const [left, top] = ground.position.split(" ").map(parseFloat);
    const [across, down] = ground.size.split(" ").map(parseFloat);
    expect(left).toBeCloseTo(width / 2 - 57.2 * start, 1);
    // It's already drifting up.
    const rest = height * 0.44 - 72.2 * start;
    expect(top).toBeLessThanOrEqual(rest + 0.1);
    expect(top).toBeGreaterThanOrEqual(rest - height * 0.1);
    expect(across).toBeCloseTo(114.6 * start, 1);
    expect(down).toBeCloseTo((114.6 * start * 757.8) / 608, 1);
    await expect(page.locator('link[rel=preload][href="/hawk/hawk.mesh"]')).toHaveCount(1);
  });
}

test("after the opening has played, a reload paints the saved colors", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("talon-opening", "1");
    const css = "linear-gradient(rgb(1, 2, 3), rgb(4, 5, 6))";
    localStorage.setItem("talon-ground", JSON.stringify({ css, hawk: true }));
  });
  const ground = await early(page);
  expect(ground.image).toBe("linear-gradient(rgb(1, 2, 3), rgb(4, 5, 6))");
  await expect(page.locator('link[rel=preload][href="/hawk/hawk.mesh"]')).toHaveCount(0);
});

test("every launch picture is the size its media query asks for", () => {
  const html = readFileSync(resolve(web, "index.html"), "utf8");
  const links = [
    ...html.matchAll(/rel="apple-touch-startup-image"\s+href="([^"]+)"\s+media="([^"]+)"/g),
  ];
  expect(links).toHaveLength(11);
  for (const [, href, media] of links) {
    const value = (name: string) => Number(media!.match(new RegExp(`${name}: (\\d+)`))![1]);
    const ratio = value("-webkit-device-pixel-ratio");
    const png = readFileSync(resolve(web, `public${href}`));
    // A PNG keeps its width and height at bytes 16 and 20.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], href).toEqual([
      value("device-width") * ratio,
      value("device-height") * ratio,
    ]);
  }
});
