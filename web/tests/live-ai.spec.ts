import { expect, test, type Page } from "@playwright/test";

const work = [
  "Titration reading",
  "The Marrowick river fees",
  "Quadratic methods",
  "Character and setting",
  "A weekend account",
];
const LIVE = /Run Talon AI live/;
const SENTENCE = "The equivalence point occurs when the reacting amounts match that ratio.";

/** Stands in for the model service, and keeps what it's sent. `up` false is a service that's down. */
async function model(page: Page, up = true) {
  const asked: Record<string, any[]> = { estimate: [], ask: [], quiz: [], report: [] };
  const reply: Record<string, (body: any) => unknown> = {
    estimate: ({ title }) => ({
      ok: true,
      rating: { complexity: 6, volume: 6, reason: `A live reason about ${title}.` },
    }),
    ask: (body) => ({ ask: { change: "more", blockId: body.blocks[0].id, minutes: 10 } }),
    quiz: (body) => ({
      questions:
        body.source.id === "source-chem"
          ? [
              {
                id: "live-1",
                topic: "equivalence",
                sourceId: "source-chem",
                sourceSentence: SENTENCE,
                question: "When is the equivalence point reached?",
                choices: ["At the start", "When amounts match the ratio", "At night", "Never"],
                rightChoice: 1,
                explanation: "It depends on the ratio.",
              },
            ]
          : [],
    }),
    report: (body) => ({
      report: {
        summary: `A live summary: you worked on ${body.work.length} assignments.`,
        worked: `Titration reading had ${body.work[0].planned} minutes planned.`,
        today: [
          `Give Titration reading ${body.work[0].planned} minutes.`,
          `Check the ${body.work.length} assignments from this Flight.`,
        ],
      },
    }),
  };
  for (const [name, answer] of Object.entries(reply))
    await page.route(`**/${name}`, (route) => {
      const body = route.request().postDataJSON();
      asked[name]!.push(body);
      // The service keeps most of its daily limit for students.
      expect(route.request().headers()["x-talon-sample"]).toBe("1");
      return up ? route.fulfill({ json: answer(body) }) : route.fulfill({ status: 503 });
    });
  return asked;
}
const count = (asked: Record<string, any[]>) => Object.values(asked).flat().length;
async function openMock(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Turn on mock data" }).click();
  await expect(page.getByLabel(LIVE).first()).toBeVisible();
}
const goOn = (page: Page) => page.getByRole("button", { name: "Continue", exact: true }).click();
/** The same choice, on any page of mock data. */
async function turnOn(page: Page) {
  await page.getByText("Sample controls", { exact: true }).click();
  await page.locator(".sample-controls").getByLabel(LIVE).check();
}
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const width of [390, 1280])
  test.describe(`live AI in mock data at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, timezoneId: "America/New_York" });

    test("rates the sample homework live, and again after it's turned off", async ({ page }) => {
      const asked = await model(page);
      await openMock(page);
      await expect(page.getByLabel(LIVE).first()).toBeChecked();
      expect(await fits(page)).toBe(true);
      await page.screenshot({ path: test.info().outputPath("choice.png") });
      await goOn(page);
      await expect(page.getByText("Estimating…")).toHaveCount(0);
      expect(asked.estimate!.map((a) => a.title).toSorted()).toEqual(work.toSorted());
      await page.getByRole("button", { name: /Titration reading/ }).click();
      await expect(page.getByText("A live reason about Titration reading.")).toBeVisible();
      await page.screenshot({ path: test.info().outputPath("estimates.png") });
      // Going on makes them the plan's times. Turning it off still brings the saved ones back.
      await goOn(page);
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await page.getByLabel(LIVE).first().uncheck();
      await goOn(page);
      await page.getByRole("button", { name: /Titration reading/ }).click();
      await expect(page.getByText(/^A short four-paragraph reading/)).toBeVisible();
      expect(asked.estimate).toHaveLength(5);
    });

    test("changes the plan from the student's own words", async ({ page }) => {
      const asked = await model(page);
      await page.goto("/?scene=block-ending");
      const box = page.getByLabel("Ask Talon AI for a change");
      await expect(page.getByRole("heading", { name: "Titration reading" })).toBeVisible();
      await expect(box).toHaveCount(0);
      await turnOn(page);
      await box.fill("give me 10 more minutes");
      await page.getByText("Sample controls", { exact: true }).click();
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: test.info().outputPath("typed.png") });
      await box.press("Enter");
      await expect(page.getByText("Titration reading has 10 more minutes.")).toBeVisible();
      expect(asked.ask![0]).toMatchObject({ text: "give me 10 more minutes", now: "16:44" });
      expect(await fits(page)).toBe(true);
    });

    test("writes the quiz live and reviews what was missed", async ({ page }) => {
      await model(page);
      await page.goto("/?scene=quiz");
      await turnOn(page);
      await page.getByRole("button", { name: "Take quiz" }).click();
      await expect(page.getByText("When is the equivalence point reached?")).toBeVisible();
      // Each answer sits beside its letter, not at the far side of the button.
      const [letter, text] = await page
        .locator(".quiz .choice")
        .first()
        .evaluate((el) => [...el.children].map((c) => c.getBoundingClientRect()));
      expect(text!.left - letter!.right).toBeLessThan(24);
      await page.getByRole("button", { name: "At the start" }).click();
      for (let i = 0; i < 3; i++) await page.locator(".quiz .choice").first().click();
      await page.getByRole("button", { name: "Next day", exact: true }).click();
      await page.getByRole("button", { name: "Open equivalence review · 10 minutes" }).click();
      await page.getByRole("button", { name: "When amounts match the ratio" }).click();
      await expect(page.getByText("Correct.", { exact: true })).toBeVisible();
      await expect(page.getByText(SENTENCE)).toBeVisible();
    });

    test("writes the report live", async ({ page }) => {
      const asked = await model(page);
      await openMock(page);
      await page.getByText("Sample controls", { exact: true }).click();
      await page.getByRole("button", { name: "Jump to next-day" }).click();
      const report = page.getByRole("region", { name: "Written report" });
      await expect(report).toContainText("A live summary: you worked on 5 assignments.");
      expect(asked.report).toHaveLength(1);
      // The text is kept with the plan.
      await page.reload();
      await expect(report).toContainText("A live summary");
      expect(asked.report).toHaveLength(1);
      await report.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath("report.png") });
    });

    test("shows the saved replies and says so when the model is down", async ({ page }) => {
      await model(page, false);
      await openMock(page);
      await goOn(page);
      await expect(
        page.getByText("Talon AI didn't answer, so some of these are saved replies."),
      ).toBeVisible();
      await expect(page.getByText("rough", { exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: /Titration reading/ }).click();
      await expect(page.getByText(/^A short four-paragraph reading/)).toBeVisible();
      await page.screenshot({ path: test.info().outputPath("down.png") });
      await page.getByText("Sample controls", { exact: true }).click();
      await page.getByRole("button", { name: "Jump to next-day" }).click();
      await expect(page.getByText("Talon AI didn't answer. This is a saved report.")).toBeVisible();
      await expect(page.getByRole("region", { name: "Written report" })).toContainText(
        "You planned 140 minutes",
      );
      await page.getByRole("button", { name: "Jump to quiz" }).click();
      await page.getByRole("button", { name: "Take quiz" }).click();
      await expect(page.getByText("What defines the equivalence point?")).toBeVisible();
    });
  });

test("mock data asks nothing once it's turned off", async ({ page }) => {
  const asked = await model(page);
  await openMock(page);
  await page.getByLabel(LIVE).first().uncheck();
  // The choice lasts for the tab.
  await page.reload();
  await expect(page.getByLabel(LIVE).first()).not.toBeChecked();
  await goOn(page);
  await expect(page.getByText("Estimating…")).toHaveCount(0);
  await page.getByText("Sample controls", { exact: true }).click();
  await page.getByRole("button", { name: "Jump to next-day" }).click();
  await expect(page.getByText("You planned 140 minutes")).toBeVisible();
  await page.getByRole("button", { name: "Jump to quiz" }).click();
  await page.getByRole("button", { name: "Take quiz" }).click();
  await expect(page.getByText("What defines the equivalence point?")).toBeVisible();
  expect(count(asked)).toBe(0);
});

test("saved estimates from before, or from a time without an answer, are asked for again", async ({
  page,
}) => {
  const asked = await model(page);
  await openMock(page);
  let up = false;
  await page.route("**/estimate", (route) => (up ? route.fallback() : route.abort()));
  await goOn(page);
  await expect(page.getByText(/some of these are saved replies/)).toBeVisible();
  await goOn(page);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  up = true;
  await goOn(page);
  await page.getByRole("button", { name: /Titration reading/ }).click();
  await expect(page.getByText("A live reason about Titration reading.")).toBeVisible();
  expect(asked.estimate).toHaveLength(5);
});

test("a reload while estimates are on their way picks them up again", async ({ page }) => {
  await model(page);
  await page.route("**/estimate", () => {});
  await openMock(page);
  await goOn(page);
  await expect(page.getByText("Estimating…").first()).toBeVisible();
  await page.unroute("**/estimate");
  await model(page);
  await page.reload();
  await expect(page.getByText("Estimating…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeEnabled();
});

test("a scene link opens as it always has", async ({ page }) => {
  const asked = await model(page);
  await page.goto("/?scene=planning");
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
  await expect(page.locator(".goal").getByLabel(LIVE)).toHaveCount(0);
  await goOn(page);
  await expect(page.getByText("Estimating…")).toHaveCount(0);
  await page.goto("/?scene=next-day");
  await expect(page.getByText("You planned 140 minutes")).toBeVisible();
  expect(count(asked)).toBe(0);
});

test("skipping the quiz while it's being written stays skipped", async ({ page }) => {
  await model(page);
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route("**/quiz", async (route) => {
    await held;
    await route.fulfill({ json: { questions: [] } });
  });
  await page.goto("/?scene=quiz");
  await turnOn(page);
  await page.getByRole("button", { name: "Take quiz" }).click();
  await expect(page.getByText("Writing your quiz. This can take a minute.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("writing.png") });
  await page.getByRole("button", { name: "Skip quiz" }).click();
  await expect(page.getByRole("heading", { name: "Next-day report" })).toBeVisible();
  answer();
  await page.waitForTimeout(500);
  await expect(page.getByRole("heading", { name: "Next-day report" })).toBeVisible();
});
