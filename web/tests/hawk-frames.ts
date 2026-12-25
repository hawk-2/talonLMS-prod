import { expect, type Page } from "@playwright/test";

/**
 * Leaves the hawk's picture blank until `paint`. Most tests read where things are and never look at
 * it, and a computer without a graphics card takes so long to paint it that the page barely answers.
 */
export const unpainted = (page: Page) =>
  page.addInitScript(() => {
    (window as any).painting ??= false;
    const gl = WebGL2RenderingContext.prototype;
    for (const name of ["drawElements", "drawElementsInstanced"] as const) {
      const draw = gl[name] as any;
      gl[name] = function (this: WebGL2RenderingContext, ...args: any[]) {
        if ((window as any).painting) draw.apply(this, args);
      } as any;
    }
  });
/** Paints the hawk from now on, for a test that compares pictures of it. */
export async function paint(page: Page) {
  const on = () => void ((window as any).painting = true);
  await page.addInitScript(on);
  await page.evaluate(on);
}

/**
 * Opens Talon and stops the clock on the opening's first frame. The test moves the clock from there:
 * on its own, a slow computer shows a few frames of the opening, or none.
 */
export async function startOpening(page: Page, address: string) {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const link = gl.linkProgram;
    gl.linkProgram = function (program) {
      const { canvas } = this;
      if (canvas instanceof HTMLElement && canvas.closest("#opening"))
        (window as any).hawkReady = true;
      return link.call(this, program);
    };
  });
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.goto(address);
  await expect(page.locator("#opening")).toBeVisible();
  // Loading takes as long as it takes, and the clock waits for it.
  await page.waitForFunction(() => (window as any).hawkReady, undefined, { polling: 50 });
}
/** Plays the rest of the opening, every frame of it. */
export async function finishOpening(page: Page) {
  await page.clock.runFor(3000);
  await expect(page.locator("#opening")).toHaveCount(0);
}

/** Notes where the header's hawk is as each of its flights starts, and how many it's then in. */
export async function flightStarts(page: Page) {
  await page.addInitScript(() => {
    const starts: { left: number; right: number; flights: number }[] = ((window as any).starts =
      []);
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const flight = animate.apply(this, args);
      if (this.matches(".band talon-hawk")) {
        const { left, right } = this.getBoundingClientRect();
        starts.push({ left, right, flights: this.getAnimations().length });
      }
      return flight;
    };
  });
  return () =>
    page.evaluate(
      () => (window as any).starts as { left: number; right: number; flights: number }[],
    );
}
