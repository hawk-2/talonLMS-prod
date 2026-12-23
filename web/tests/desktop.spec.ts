import { expect, test, type Page } from "@playwright/test";

const LONG = Array.from({ length: 60 }, (_, i) => `${i + 1}. Explain step ${i + 1}.`).join("\n");

/** Puts every assignment back on the list, with long instructions and an attached file. */
const lengthen = (page: Page) =>
  page.evaluate((text) => {
    const app = document.querySelector("talon-app") as any;
    app.state = {
      ...app.state,
      finishedWork: [],
      flights: [],
      assignments: app.state.assignments.map((a: object) => ({
        ...a,
        schoolStatus: "open",
        dueAt: "2026-12-22T13:00:00.000Z",
        instructions: text,
        files: [{ name: "Chapter 12.pdf", pages: 3, words: 4, text: "Read all of this." }],
      })),
    };
  }, LONG);

test("the Flight schedule sits on the sky beside the timer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?scene=block-ending");
  const plan = page.locator(".flight-scene .plan");
  await expect(plan).toBeVisible();
  await expect(page.locator(".flight-scene .after")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  const [timer, list] = [await page.getByRole("timer").boundingBox(), await plan.boundingBox()];
  expect(list!.x).toBeGreaterThan(timer!.x + timer!.width);
  expect(list!.y + list!.height).toBeLessThan(900);
});

for (const width of [390, 1440])
  test(`Topics opens each class, its homework and practice at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/?scene=next-day");
    await lengthen(page);
    await page.getByRole("button", { name: "Topics", exact: true }).click();
    const classes = page.getByRole("list", { name: "Classes" });
    const names = () => classes.locator(".name").allTextContents();
    const before = await names();
    expect(before.length).toBeGreaterThan(2);
    await classes.getByRole("button", { name: /Chemistry/ }).click();
    await expect(page.getByRole("heading", { name: "Chemistry" })).toBeVisible();

    // Practice answers count, and the page stays on the same class.
    await page.getByRole("button", { name: /^Practice \d+ question/ }).click();
    await page.locator(".practice-choices button").first().click();
    await expect(page.getByText("Right answer")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Chemistry" })).toBeVisible();
    if (width > 900) expect(await names()).toEqual(before);
    await page.getByRole("button", { name: /Next question|Finish/ }).click();

    // Every word of the homework is there to scroll to.
    await page.evaluate(() => ((document.querySelector("talon-app") as any).practice = null));
    await page.locator(".class-work button.work-link").first().click();
    const details = page.getByRole("dialog");
    const reading = details.getByRole("region", { name: "Instructions" });
    await expect(reading).toContainText("60. Explain step 60.");
    await reading.getByText("Read all of this.").scrollIntoViewIfNeeded();
    await expect(reading.getByText("Read all of this.")).toBeInViewport();
    expect((await reading.boundingBox())!.height).toBeGreaterThan(400);
    if (width > 900) expect((await details.boundingBox())!.width).toBeGreaterThan(1000);
    await details.getByRole("button", { name: "Close" }).click();
    await expect(details).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  });

for (const [width, height, count] of [
  [900, 700, 5],
  [1280, 720, 9],
  [1440, 900, 3],
  [1440, 900, 12],
  [2560, 1300, 12],
] as const)
  test(`${count} blocks fit without scrolling at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/?scene=block-ending");
    await page.evaluate((count) => {
      const app = document.querySelector("talon-app") as any;
      const { flight } = app.runner;
      const work = app.state.assignments[0];
      app.state = {
        ...app.state,
        assignments: app.state.assignments.map((a: object, i: number) => ({
          ...a,
          title: `${i}. Foner pp. 244-246 (stop when you reach "The Barbary Wars") outline notes`,
        })),
      };
      const running = flight.blocks.find((b: any) => b.state === "running");
      const at = Date.parse(running.start);
      const time = (i: number) => new Date(at + i * 1_800_000).toISOString();
      const others = Array.from({ length: count - 1 }, (_, i) => ({
        ...running,
        id: `more-${i}`,
        assignmentId: work.id,
        state: i % 2 ? "planned" : "done",
        start: time(i % 2 ? i + 2 : -i - 2),
        end: time(i % 2 ? i + 3 : -i - 1),
      }));
      app.runner = Object.assign(Object.create(Object.getPrototypeOf(app.runner)), app.runner, {
        flight: { ...flight, blocks: [running, ...others] },
      });
    }, count);
    const rows = page.locator(".flight-scene .schedule li");
    await expect(rows).toHaveCount(count);
    const plan = page.locator(".flight-scene .plan");
    await expect(plan).toHaveCSS("overflow-x", "visible");
    await expect(plan).toHaveCSS("overflow-y", "visible");
    const column = (await page.locator(".flight-scene .after").boundingBox())!;
    const dock = (await page.locator(".flight-scene .dock-primary").boundingBox())!;
    expect(column.y + column.height).toBeLessThanOrEqual(dock.y);
    // Whatever is still to come stays on the list.
    for (const row of await page.locator('.schedule li:not([data-state="done"])').all())
      await expect(row).toBeVisible();
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/fit-${width}-${count}.png` });
  });
