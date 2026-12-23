import { expect, test, type Page } from "@playwright/test";

/** Four evenings of made-up work: 5 PM goes badly after swim practice, 7 PM goes well. */
async function openReport(page: Page, evenings: number[]) {
  await page.goto("/?scene=next-day");
  await page.locator("talon-app").waitFor();
  await expect(page.getByText("Combined rating")).toBeVisible();
  await page.evaluate((days) => {
    const app = document.querySelector("talon-app") as any;
    const math = app.state.assignments.find((a: any) => /math/i.test(a.course));
    const at = (d: number, t: string) => `2026-12-${d}T${t}:00-05:00`;
    app.state = {
      ...app.state,
      fixedEvents: days.map((d: number) => ({
        id: `swim-${d}`,
        title: "Swim practice",
        start: at(d, "15:00"),
        end: at(d, "16:45"),
      })),
      flights: days.map((d: number) => ({
        roundId: `night-${d}`,
        stopTime: at(d, "22:00"),
        confirmedAt: at(d, "16:50"),
        blocks: ["17", "19"].map((h) => ({
          id: `${d}-${h}`,
          kind: "homework",
          assignmentId: math.id,
          start: at(d, `${h}:00`),
          end: at(d, `${h}:50`),
          locked: false,
          state: "done",
        })),
        breaks: [
          { id: `b-${d}`, start: at(d, "17:10"), plannedMinutes: 0, actualEnd: at(d, "17:35") },
        ],
      })),
    };
  }, evenings);
}

for (const [width, height] of [
  [1440, 900],
  [320, 640],
] as const)
  test(`the report shows best hours, least efficient hours and advice at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openReport(page, [14, 15, 16]);
    const habits = page.getByRole("region", { name: "When you work best" });
    await expect(habits).toContainText(/best hours were\s+7 to 8\sPM\s+100% on task/);
    await expect(habits).toContainText(/least efficient hours were\s+5 to 6\sPM\s+50% on task/);
    await expect(habits).toContainText(
      "Try not to plan Mathematics homework right after Swim practice.",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

test("the report keeps quiet about hours after one evening", async ({ page }) => {
  await openReport(page, [14]);
  await expect(page.getByRole("region", { name: "When you work best" })).toHaveCount(0);
  await expect(page.getByText("Combined rating")).toBeVisible();
});
