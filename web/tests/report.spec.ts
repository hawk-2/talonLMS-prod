import { expect, test, type Page, type Route } from "@playwright/test";
import type { ReportFacts, Written } from "../src/core/written-report/index.ts";

test("Settings offers Report a bug without scrolling on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=demo");
  await page.getByRole("button", { name: "Settings" }).click();
  const link = page.getByRole("link", { name: "Report a bug" });
  await expect(link).toBeInViewport({ ratio: 1 });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(link).toHaveAttribute(
    "href",
    /^https:\/\/github\.com\/hawk-2\/talonLMS-prod\/issues\/new\?template=bug_report\.md&body=/,
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

const HOSTED = "http://hosted.localhost:4173/";

/** What a model could write from the facts it was sent. */
function answer({ work, next }: ReportFacts): Written {
  const planned = work.reduce((n, w) => n + w.planned, 0);
  const worked = work.reduce((n, w) => n + (w.worked ?? 0), 0);
  const left = next[0]!;
  return {
    summary: `You planned ${planned} minutes across 2 assignments and worked ${worked}. ${work[0]!.title} is finished, and ${left.title} isn't.`,
    worked: `You finished ${work[0]!.title} in ${work[0]!.worked} minutes, with ${work[0]!.planned} planned.`,
    today: [
      `Start with ${left.title}, which needs about ${left.minutes} minutes.`,
      `Plan ${work[0]!.worked} minutes for work like ${work[0]!.title}, since that's what it took.`,
    ],
  };
}

/** Plans two assignments added by hand, finishes the first, and opens the report. */
async function finishFlight(page: Page, reply: (route: Route) => unknown) {
  await page.addInitScript(() => {
    localStorage.setItem("talon-choice-log", '{"recording":"off"}');
    localStorage.setItem("talon-alerts-asked", "1");
  });
  await page.route("**/api/**", (r) => r.fulfill({ status: 404, body: "no" }));
  await page.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:1/" } }),
  );
  await page.route("**/ai/healthz", (r) => r.fulfill({ json: { ok: true } }));
  await page.route("**/estimate", (r) =>
    r.fulfill({
      json: { ok: true, rating: { complexity: 3, volume: 3, reason: "One page of questions." } },
    }),
  );
  const sent: ReportFacts[] = [];
  await page.route("**/report", (r) => {
    sent.push(r.request().postDataJSON());
    return reply(r);
  });
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await page.goto(HOSTED);
  const install = page.getByRole("button", { name: "Got it" });
  if (await install.isVisible()) await install.click();
  await page.getByRole("button", { name: "Add my homework by hand" }).click();
  for (const title of ["Cell respiration worksheet", "Essay draft"]) {
    if (!(await page.getByLabel("Title").isVisible()))
      await page.getByText("Add other work").click();
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Class", { exact: true }).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add work" }).click();
  }
  await page.getByRole("button", { name: "Plan 2 assignments" }).click();
  await expect(
    page.getByRole("button", { name: /unplaced/ }).filter({ hasText: /\d\s*min/ }),
  ).toHaveCount(2);
  for (const [title, steps] of [
    ["Cell respiration", 0],
    ["Essay draft", 30],
  ] as const) {
    await page.getByRole("button", { name: new RegExp(`${title}.*unplaced`) }).focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i <= steps; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
  }
  await page.getByRole("button", { name: "Confirm Flight" }).click();
  await expect(page.getByRole("heading", { name: "Flight in progress" })).toBeVisible();
  await page.clock.fastForward("12:00");
  await page.getByRole("button", { name: "Hold to finish" }).focus();
  await page.keyboard.down("Enter");
  await page.waitForTimeout(1500);
  await page.keyboard.up("Enter");
  const schedule = page.getByRole("button", { name: "Flight schedule" });
  if (await schedule.isVisible()) await schedule.click();
  await page.getByRole("button", { name: "End Flight" }).click();
  await page.getByRole("button", { name: "See report" }).click();
  return sent;
}
const written = (page: Page) => page.getByRole("region", { name: "Written report" });
const nextSteps = (page: Page) => page.getByRole("heading", { name: "What's next" });
const top = (page: Page) =>
  nextSteps(page).evaluate((e) => e.getBoundingClientRect().top + scrollY);

for (const [width, height] of [
  [390, 844],
  [1280, 900],
] as const)
  test.describe(`Talon AI's report at ${width}px`, () => {
    test.use({ viewport: { width, height }, timezoneId: "America/New_York" });

    test("arrives without moving the page, and is only asked for once", async ({ page }) => {
      let send = () => {};
      const ready = new Promise<void>((resolve) => (send = resolve));
      const sent = await finishFlight(page, async (route) => {
        await ready;
        await route.fulfill({ json: { report: answer(route.request().postDataJSON()) } });
      });
      // The numbers don't wait for it.
      await expect(page.getByText("Combined rating")).toBeVisible();
      await expect(page.getByText("Planned and worked")).toBeVisible();
      await expect(written(page)).toContainText("Writing your report…");
      const before = await top(page);
      if (process.env.S)
        await page.screenshot({ path: `${process.env.S}/writing-${width}.png`, fullPage: true });
      send();
      await expect(written(page)).toContainText("Written by Talon AI");
      expect(await top(page)).toBe(before);
      const text = answer(sent[0]!);
      for (const line of [text.summary, text.worked, ...text.today])
        await expect(written(page).getByText(line, { exact: true })).toBeVisible();
      // Read the same night, the advice is for the next day.
      await expect(written(page).getByRole("heading", { name: "For tomorrow" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(sent[0]).toMatchObject({
        work: [
          { title: "Cell respiration worksheet", finished: true, breaks: 0 },
          { title: "Essay draft", finished: false },
        ],
        next: [{ title: "Essay draft" }],
      });
      if (process.env.S)
        await page.screenshot({ path: `${process.env.S}/written-${width}.png`, fullPage: true });

      await page.reload();
      await expect(written(page)).toContainText(text.summary);
      await page.clock.fastForward("16:00:00");
      await expect(written(page).getByRole("heading", { name: "For today" })).toBeVisible();
      if (process.env.S)
        await page.screenshot({ path: `${process.env.S}/morning-${width}.png`, fullPage: true });
      // The next day starts on Home, with the report one tap away.
      await page.reload();
      await expect(page.getByText("Your report is ready.")).toBeVisible();
      await page.getByRole("button", { name: /^Last Flight/ }).click();
      await expect(written(page)).toContainText(text.summary);
      await page.waitForTimeout(500);
      expect(sent).toHaveLength(1);
    });

    test("one that fails leaves the plain page, and is tried again on the next visit", async ({
      page,
    }) => {
      let reply = (route: Route): Promise<void> => route.abort();
      const sent = await finishFlight(page, (route) => reply(route));
      const plain = page.getByText("You made time for your work.");
      await expect(plain).toBeVisible();
      await expect(page.getByText("Talon AI couldn't write this report.")).toBeVisible();
      await expect(written(page)).toHaveCount(0);
      await expect(page.getByText("Combined rating")).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
      await page.clock.runFor(10_000);
      expect(sent).toHaveLength(1);

      // Text with a number nobody gave it isn't shown.
      reply = (route) => {
        const text = answer(route.request().postDataJSON());
        return route.fulfill({ json: { report: { ...text, worked: "You saved 777 minutes." } } });
      };
      await page.reload();
      await expect(page.getByText("Talon AI couldn't write this report.")).toBeVisible();
      await expect(page.getByText("777")).toHaveCount(0);
      expect(sent).toHaveLength(2);

      reply = (route) =>
        route.fulfill({ json: { report: answer(route.request().postDataJSON()) } });
      await page.reload();
      await expect(written(page)).toContainText("Written by Talon AI");
      expect(sent).toHaveLength(3);
    });
  });

test("a quiz taken later gets a new report, up to three", async ({ page }) => {
  const sent = await finishFlight(page, (route) =>
    route.fulfill({ json: { report: answer(route.request().postDataJSON()) } }),
  );
  await expect(written(page)).toContainText("Written by Talon AI");
  /** Records a quiz with this many right answers, as finishing one does. */
  const quiz = (right: number) =>
    page.evaluate(async (right) => {
      const app = document.querySelector("talon-app") as any;
      const question = (i: number) => ({
        id: `q${i}`,
        topic: "respiration",
        sourceSentence: "s",
        sourceId: "s",
        question: "q",
        choices: ["a", "b", "c", "d"],
        rightChoice: 0,
        explanation: "e",
      });
      app.state = {
        ...app.state,
        quizAttempts: [
          {
            flightId: app.completedRunner.flight.roundId,
            questions: [0, 1, 2, 3].map(question),
            answers: [0, 1, 2, 3].map((i) => (i < right ? 0 : 1)),
            takenAt: app.clock.now().toISOString(),
            skipped: false,
          },
        ],
      };
      await app.loadReport(true);
    }, right);
  await quiz(1);
  await expect(written(page)).toContainText("Written by Talon AI");
  expect(sent[1]!.quiz).toEqual([{ topic: "respiration", correct: 1, total: 4 }]);
  await quiz(2);
  await expect(written(page)).toContainText("Written by Talon AI");
  await quiz(3);
  await expect(page.getByText("You made time for your work.")).toBeVisible();
  expect(sent).toHaveLength(3);
});

test("a report that arrives after its Flight was replaced isn't put on another one", async ({
  page,
}) => {
  let send = () => {};
  const ready = new Promise<void>((resolve) => (send = resolve));
  await finishFlight(page, async (route) => {
    await ready;
    await route.fulfill({ json: { report: answer(route.request().postDataJSON()) } });
  });
  await expect(written(page)).toContainText("Writing your report…");
  // Another device's plan has a different Flight under the same name.
  await page.evaluate(() => {
    const app = document.querySelector("talon-app") as any;
    const confirmedAt = "2026-12-21T22:00:00.000Z";
    app.state = {
      ...app.state,
      flights: app.state.flights.map((f: object) => ({ ...f, confirmedAt })),
    };
  });
  const reply = page.waitForResponse("**/report");
  send();
  await (await reply).finished();
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(() =>
      (document.querySelector("talon-app") as any).state.flights.map((f: any) => f.written),
    ),
  ).toEqual([undefined]);
  await expect(written(page)).toHaveCount(0);
});

test("the sample evening shows the report saved with it, and never asks for one", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (r) => r.url().endsWith("/report") && asked.push(r.url()));
  await page.goto("/?scene=next-day");
  await expect(
    written(page).getByText("You planned 140 minutes across 5 assignments"),
  ).toBeVisible();
  await expect(written(page)).toContainText("Written by Talon AI");
  await expect(written(page).getByRole("listitem")).toHaveCount(3);
  expect(asked).toEqual([]);
});
