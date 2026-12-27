import { expect, test, type Page } from "@playwright/test";
import { finishOpening, paint, startOpening, unpainted } from "./hawk-frames.ts";

test.use({
  viewport: { width: 390, height: 844 },
  timezoneId: "America/New_York",
  contextOptions: { reducedMotion: "no-preference" },
});
test.beforeEach(({ page }) => unpainted(page));

const hawk = (page: Page) => page.locator(".band talon-hawk");
const picture = (page: Page) => hawk(page).screenshot();
const flights = (page: Page) => hawk(page).evaluate((el) => el.getAnimations().length);
const see = (page: Page, state: "hidden" | "visible") =>
  page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

/** Notes how folded the wings are on every frame: 0 in the air and 1 once it has landed. */
const watchWings = (page: Page) =>
  page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const [find, send] = [gl.getUniformLocation, gl.uniform1f];
    const folds = new WeakSet<object>();
    const seen: number[] = ((window as any).folds = []);
    gl.getUniformLocation = function (program, name) {
      const spot = find.call(this, program, name);
      if (spot && name === "fold") folds.add(spot);
      return spot;
    };
    gl.uniform1f = function (spot, value) {
      if (spot && folds.has(spot)) seen.push(value);
      return send.call(this, spot, value);
    };
  });
const fold = (page: Page) => page.evaluate(() => (window as any).folds.at(-1) as number);
const forget = (page: Page) => page.evaluate(() => void ((window as any).folds.length = 0));
const flew = (page: Page) => page.evaluate(() => (window as any).folds.includes(0) as boolean);

async function open(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("talon-opening", new Date().toDateString());
    sessionStorage.setItem("talon-opening", "1");
  });
  // The planning steps have no header hawk on a phone. The first page does.
  await page.goto("/");
  // An undrawn canvas is 300 wide. A drawn one fits the hawk's box and the room around it.
  await expect
    .poll(() => hawk(page).evaluate((el) => el.shadowRoot!.querySelector("canvas")!.width))
    .toBe(334);
}

test("with no Flight on, the hawk flies in, lands and keeps breathing", async ({ page }) => {
  test.slow(); // Each picture of the hawk can take seconds without a graphics card.
  await watchWings(page);
  await open(page);
  await expect.poll(() => flew(page)).toBe(true);
  await expect.poll(() => fold(page)).toBe(1);
  await paint(page);
  let last = await picture(page);
  for (let k = 0; k < 4; k++) {
    await page.waitForTimeout(700);
    const next = await picture(page);
    expect(next.equals(last)).toBe(false);
    last = next;
  }
});

test("the opening ends with the hawk on its rooftop", async ({ page }) => {
  await watchWings(page);
  await startOpening(page, "/");
  await finishOpening(page);
  await page.clock.runFor(2500);
  expect(await fold(page)).toBe(1);
});

test("the hawk lands on each page that has it, and flies during a Flight", async ({ page }) => {
  await watchWings(page);
  await page.addInitScript(() => sessionStorage.setItem("talon-opening", "1"));
  await page.goto("/?scene=planning");
  await expect.poll(() => fold(page)).toBe(1);
  // Between two pages that keep it in the same place, it stays put.
  await forget(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".page-title")).toHaveText("Time for each");
  await page.waitForTimeout(600);
  expect(await flew(page)).toBe(false);
  // Back from a page without it, it flies in and lands again.
  const tabs = page.locator(".bottom-nav");
  await tabs.getByRole("button", { name: "Topics" }).click();
  await forget(page);
  await tabs.getByRole("button", { name: "Home" }).click();
  await expect.poll(() => flew(page)).toBe(true);
  await expect.poll(() => fold(page)).toBe(1);
  // A Flight takes it back into the air, and it stays there.
  await page.evaluate(() => (document.querySelector("talon-app") as any).setScene("block-ending"));
  await expect.poll(() => fold(page)).toBe(0);
  await forget(page);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => Math.max(...(window as any).folds))).toBe(0);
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
  await expect.poll(() => flights(page), { timeout: 15_000 }).toBe(0);
  const end = (await hawk(page).boundingBox())!;
  expect(Math.abs(end.x - home.x)).toBeLessThan(1);
  expect(Math.abs(end.y - home.y)).toBeLessThan(1);
});

test("with reduced motion the hawk stays still and in sight", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The sky behind the hawk changes every minute, so the clock stays put between the two pictures.
  await page.clock.setFixedTime(Date.now());
  await paint(page);
  await open(page);
  const first = await picture(page);
  await see(page, "hidden");
  await see(page, "visible");
  await expect(hawk(page)).toBeVisible();
  expect(await flights(page)).toBe(0);
  await page.waitForTimeout(700);
  expect(first.equals(await picture(page))).toBe(true);
});

test("the wings beat from the opening into the page, easing off slowly", async ({ page }) => {
  // How high the right wingtip is, read as each frame is drawn.
  await page.addInitScript(() => {
    const beats: [number, number][] = ((window as any).beats = []);
    const gl = WebGL2RenderingContext.prototype;
    const send = gl.bufferSubData as any;
    let tip: number | undefined;
    let places = false;
    gl.bufferSubData = function (this: WebGL2RenderingContext, ...args: any[]) {
      // Each frame sends where the points are, then which way they face.
      places = !places;
      const at = args[2] as Float32Array;
      if (places) {
        // The wings start held out, so the tip is the point farthest to the right.
        if (tip === undefined) {
          tip = 0;
          for (let i = 0; i < at.length; i += 3) if (at[i]! > at[tip]!) tip = i;
        }
        beats.push([performance.now(), at[tip + 2]!]);
      }
      return send.apply(this, args);
    } as any;
  });
  await startOpening(page, "/?scene=block-ending");
  await finishOpening(page);
  await page.clock.runFor(6000);
  const beats: [number, number][] = await page.evaluate(() => (window as any).beats);
  // No frame moves the wingtip far, so nothing snaps when the page takes over.
  const fastest = beats
    .slice(1)
    .map(([t, z], i) => Math.abs(z - beats[i]![1]) / (t - beats[i]![0] + 8));
  expect(Math.max(...fastest)).toBeLessThan(0.02);
  // Three beats, then a glide. The first starts partway, and each one is longer than the last, never by a lot.
  const middle = 0.55;
  const ups = beats
    .slice(1)
    .filter(([, z], i) => beats[i]![1] < middle && z >= middle)
    .map(([t]) => t);
  const lengths = ups.slice(2, 4).map((t, i) => t - ups[i + 1]!);
  expect(lengths).toHaveLength(2);
  console.log("beats", lengths.map(Math.round), "fastest", Math.max(...fastest).toFixed(4));
  expect(lengths[0]!).toBeGreaterThan(800);
  expect(lengths[1]! / lengths[0]!).toBeGreaterThan(1);
  expect(lengths[1]! / lengths[0]!).toBeLessThan(1.4);
});

for (const width of [700, 768, 899])
  test(`the title keeps its words whole at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/?scene=planning");
    const title = (await page.locator(".page-title").boundingBox())!;
    expect(title.width).toBeGreaterThan(150);
    expect(title.height).toBeLessThan(60);
  });

test("by day the sky is light and the words on it are dark", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("talon-opening", "1"));
  await page.goto("/?scene=planning");
  const app = page.locator("talon-app .app");
  const ink = () => page.locator(".page-title").evaluate((title) => getComputedStyle(title).color);
  await expect(app).toHaveAttribute("data-sky", "day");
  expect(await ink()).toBe("rgb(11, 20, 40)");
  await expect(page.locator(".cloud").first()).toBeAttached();
  await page.evaluate(() => {
    const talon = document.querySelector("talon-app") as any;
    talon.setScene("block-ending");
  });
  await expect(app).toHaveAttribute("data-sky", "night");
  await expect(page.locator(".cloud")).toHaveCount(0);
});

for (const [name, width, height] of [
  ["a phone", 390, 844],
  ["a computer", 1440, 900],
] as const)
  test(`on ${name} the hawk never grows as it comes in to land on a building larger than it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await watchWings(page);
    // How large each frame draws the hawk: the lens over how far away it is.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const [find, one, four] = [gl.getUniformLocation, gl.uniform1f, gl.uniform4f];
      const names = new WeakMap<object, string>();
      const sizes: number[] = ((window as any).sizes = []);
      let lens = 0;
      gl.getUniformLocation = function (program, name) {
        const spot = find.call(this, program, name);
        if (spot) names.set(spot, name);
        return spot;
      };
      gl.uniform4f = function (spot, x, y, z, w) {
        const shown = (this.canvas as HTMLCanvasElement).clientWidth;
        if (spot && names.get(spot) === "lens") lens = x * shown;
        return four.call(this, spot, x, y, z, w);
      };
      gl.uniform1f = function (spot, value) {
        if (spot && names.get(spot) === "away") sizes.push(lens / value);
        return one.call(this, spot, value);
      };
    });
    await startOpening(page, "/");
    await finishOpening(page);
    await page.clock.runFor(2500);
    expect(await fold(page)).toBe(1);
    const sizes: number[] = await page.evaluate(() => (window as any).sizes);
    expect(sizes.length).toBeGreaterThan(20);
    expect(sizes[0]).toBeGreaterThan(sizes.at(-1)! * 2);
    sizes.slice(1).forEach((size, i) => expect(size).toBeLessThan(sizes[i]! * 1.01));
    const box = (await hawk(page).boundingBox())!;
    const building = (await page.locator(".band .perch").boundingBox())!;
    expect(building.width).toBeGreaterThan(box.width * 1.2);
  });
