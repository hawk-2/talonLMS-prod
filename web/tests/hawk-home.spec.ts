import { expect, test, type Page } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  timezoneId: "America/New_York",
  contextOptions: { reducedMotion: "no-preference" },
});

const hawk = (page: Page) => page.locator(".band talon-hawk");
const picture = (page: Page) => hawk(page).screenshot();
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
  // An undrawn canvas is 300 wide. A drawn one fits the hawk's box and the room around it.
  await expect
    .poll(() => hawk(page).evaluate((el) => el.shadowRoot!.querySelector("canvas")!.width))
    .toBe(198);
}

test("the hawk on a phone never stops beating", async ({ page }) => {
  await open(page);
  let last = await picture(page);
  for (let k = 0; k < 10; k++) {
    await page.waitForTimeout(300);
    const next = await picture(page);
    expect(next.equals(last)).toBe(false);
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
  expect(first.equals(await picture(page))).toBe(true);
});

test("one wingbeat runs from the opening into the page, easing off slowly", async ({ page }) => {
  // The up-and-down share of the wing's shape, read as each frame is drawn.
  await page.addInitScript(() => {
    const beats: [number, number][] = ((window as any).beats = []);
    const gl = WebGL2RenderingContext.prototype;
    const send = gl.bufferSubData as any;
    gl.bufferSubData = function (this: WebGL2RenderingContext, ...args: any[]) {
      const at = args[2] as Float32Array;
      // The first upload of a frame is where the points are, the second which way they face.
      (this as any).turn = !(this as any).turn;
      if ((this as any).turn) {
        let high = -Infinity;
        let low = Infinity;
        for (let i = 0; i < at.length; i += 3)
          if (at[i]! > 1.2) {
            high = Math.max(high, at[i + 2]!);
            low = Math.min(low, at[i + 2]!);
          }
        if (high > -Infinity) beats.push([performance.now(), (high + low) / 2]);
      }
      return send.apply(this, args);
    } as any;
  });
  await page.goto("/");
  await expect(page.locator("#opening")).toHaveCount(0, { timeout: 5000 });
  await page.waitForTimeout(6000);
  const beats: [number, number][] = await page.evaluate(() => (window as any).beats);
  // No frame moves the wingtip far, so nothing snaps when the page takes over.
  const fastest = beats
    .slice(1)
    .map(([t, z], i) => Math.abs(z - beats[i]![1]) / (t - beats[i]![0] + 8));
  expect(Math.max(...fastest)).toBeLessThan(0.02);
  // Each beat is longer than the last, and never by a lot.
  const middle = beats.reduce((sum, [, z]) => sum + z, 0) / beats.length;
  const ups = beats
    .slice(1)
    .filter(([, z], i) => beats[i]![1] < middle && z >= middle)
    .map(([t]) => t);
  const lengths = ups.slice(1).map((t, i) => t - ups[i]!);
  expect(lengths.length).toBeGreaterThan(3);
  console.log("beats", lengths.map(Math.round), "fastest", Math.max(...fastest).toFixed(4));
  lengths.slice(1).forEach((ms, i) => expect(ms / lengths[i]!).toBeLessThan(1.4));
});
