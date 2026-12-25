import { expect, test, type Page } from "@playwright/test";

const chart = (page: Page) => page.getByRole("region", { name: "Your estimates over time" });

for (const width of [320, 390, 1280])
  test(`the sample report charts estimates against real times at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/?scene=next-day");
    await expect(chart(page)).toContainText("Made-up history");
    await expect(chart(page)).toContainText(
      "Over your last 3 evenings, you were off by about 4 min an assignment. Before that, it was about 14 min.",
    );
    // Six earlier assignments and the sample evening's five.
    const dots = chart(page).locator(".dots i");
    await expect(dots).toHaveCount(11);
    const row = chart(page).getByRole("listitem").filter({ hasText: "Quadratic methods" });
    await expect(row).toBeHidden();
    await chart(page).getByText("See the times").click();
    await expect(row).toContainText("45 min, estimated 30");
    const dates = await chart(page)
      .locator(".accuracy-chart .date")
      .evaluateAll((all) =>
        all.map((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          const { left, right } = range.getBoundingClientRect();
          return { left, right };
        }),
      );
    for (const [i, date] of dates.entries())
      if (i) expect(date.left).toBeGreaterThan(dates[i - 1]!.right);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

test("a dot is above the line when work ran longer, below when it ran shorter", async ({
  page,
}) => {
  await page.goto("/?scene=next-day");
  const middle = await chart(page)
    .locator(".dots")
    .first()
    .evaluate((e) => {
      const box = e.getBoundingClientRect();
      return box.top + box.height / 2;
    });
  const ends = (title: string) =>
    chart(page)
      .locator(`.dots i[title^="${title}"]`)
      .evaluate((e) => {
        const { top, bottom } = e.getBoundingClientRect();
        return { top, bottom };
      });
  // Both were 15 minutes off, which is as far as this chart goes.
  const longer = await ends("Quadratic methods");
  expect(longer.bottom).toBeCloseTo(middle, 0);
  expect(longer.top).toBeCloseTo(middle - 80, 0);
  const shorter = await ends("Trade routes");
  expect(shorter.top).toBeCloseTo(middle, 0);
  expect(shorter.bottom).toBeCloseTo(middle + 80, 0);
});

test("a student's own report never gets the made-up history", async ({ page }) => {
  await page.goto("/?scene=next-day");
  await expect(chart(page)).toBeVisible();
  // The same records in a student's account: only the last evening has real estimates.
  await page.evaluate(() => {
    const app = document.querySelector("talon-app") as any;
    app.mode = "live";
    app.requestUpdate();
  });
  await expect(page.getByText("Planned and worked")).toBeVisible();
  await expect(page.getByText("Sample group")).toHaveCount(0);
  await expect(chart(page)).toHaveCount(0);
  // With estimates of their own for the earlier work, they get a chart that isn't marked made-up.
  await page.evaluate(() => {
    const app = document.querySelector("talon-app") as any;
    const earlier = app.state.finishedWork.filter((w: any) => w.assignmentId.startsWith("past-"));
    app.state = {
      ...app.state,
      estimates: [
        ...app.state.estimates,
        ...earlier.map((w: any) => ({ assignmentId: w.assignmentId, finalMinutes: 30 })),
      ],
    };
  });
  await expect(chart(page).locator(".dots i")).toHaveCount(11);
  await expect(chart(page)).not.toContainText("Made-up history");
});
