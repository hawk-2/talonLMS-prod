import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const HOSTED = "http://hosted.localhost:4173/";
const HOME = "https://talon-lms.vercel.app/";
const START = new Date("2026-12-21T18:00:30-05:00");
const offer = "You were on a break for 12 minutes.";
const pages = ["Cell respiration explained - YouTube", "Krebs cycle song - YouTube"];

interface Sent {
  text: string;
  titles: string[];
  work: { id: string; title: string }[];
}

/** A running Flight with two assignments, twelve minutes in, and an extension that knows two titles. */
async function fly(page: Page, options: { ai?: boolean; titles?: string[] } = {}) {
  await page.addInitScript((titles) => {
    localStorage.setItem("talon-choice-log", '{"recording":"off"}');
    // Stands in for the extension's side of the page.
    const seen: { type: string; id?: string; block?: { id: string } | null }[] = [];
    Object.assign(window, { seen });
    window.addEventListener("message", ({ data }) => {
      if (data?.source !== "talon-page") return;
      seen.push(data);
      if (data.type === "visit-titles")
        window.postMessage(
          { source: "talon-extension", type: "titles", id: data.id, titles },
          location.origin,
        );
    });
  }, options.titles ?? pages);
  await page.route("**/api/**", (route) => route.fulfill({ status: 404, body: "no" }));
  if (options.ai !== false) {
    await page.route("**/signin/config.json", (r) =>
      r.fulfill({ json: { relay: "ws://127.0.0.1:1/" } }),
    );
    await page.route("**/ai/healthz", (r) => r.fulfill({ json: { ok: true } }));
    await page.route("**/estimate", (r) =>
      r.fulfill({
        json: { ok: true, rating: { complexity: 3, volume: 3, reason: "One page of questions." } },
      }),
    );
  }
  await page.clock.install({ time: START });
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
  if (options.ai !== false)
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
  const later = page.getByRole("button", { name: "Not now" });
  if (await later.isVisible()) await later.click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.clock.fastForward("13:00");
  await page.evaluate(() => {
    const { seen } = window as unknown as { seen: { block?: { id: string } | null }[] };
    const blockId = seen.findLast((m) => m.block)!.block!.id;
    const visit = { id: "visit-1", blockId, start: Date.now() - 12 * 60_000, minutes: 12 };
    window.postMessage({ source: "talon-extension", type: "visit", visit }, location.origin);
  });
  await expect(page.getByText(offer)).toBeVisible();
}

const messages = (page: Page, type: string) =>
  page.evaluate(
    (type) =>
      (window as unknown as { seen: { type: string }[] }).seen.filter((m) => m.type === type)
        .length,
    type,
  );
const saved = (page: Page) =>
  page.evaluate(() => {
    for (const value of Object.values(localStorage)) {
      try {
        const plan = JSON.parse(value);
        if (plan?.runner) return plan.runner;
      } catch {
        // Not a plan.
      }
    }
  });
const minutesOn = async (page: Page, work: string) => {
  const { flight, intervals } = await saved(page);
  const ids = flight.blocks
    .filter((b: { assignmentId?: string }) => b.assignmentId === work)
    .map((b: { id: string }) => b.id);
  return Math.round(
    intervals
      .filter((i: { blockId: string }) => ids.includes(i.blockId))
      .reduce(
        (n: number, i: { start: string; end: string }) =>
          n + Date.parse(i.end) - Date.parse(i.start),
        0,
      ) / 60_000,
  );
};
const picture = async (page: Page, name: string) => {
  if (process.env.S) await page.screenshot({ path: `${process.env.S}/${name}.png` });
};

for (const [width, height] of [
  [390, 844],
  [1280, 850],
] as const) {
  test.describe(`This was for homework at ${width}px`, () => {
    test.use({ viewport: { width, height }, timezoneId: "America/New_York" });

    test("a yes keeps the time as work", async ({ page }) => {
      let sent: Sent | undefined;
      await page.route("**/homework-check", (r) => {
        sent = r.request().postDataJSON();
        return r.fulfill({ json: { check: { answer: "yes", assignmentId: sent!.work[0]!.id } } });
      });
      await fly(page);
      await picture(page, `offer-${width}`);
      expect(await messages(page, "visit-titles")).toBe(0);
      await page.getByRole("button", { name: "This was for homework" }).click();
      const doing = page.getByRole("textbox", { name: "What were you doing?" });
      await expect(doing).toBeFocused();
      for (const title of pages) await expect(page.getByText(title)).toBeVisible();
      expect(sent).toBeUndefined();
      await doing.fill("Watching a video about the worksheet");
      await picture(page, `box-${width}`);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
      const before = await saved(page);
      await page.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByText(/^Counted as work on Cell respiration worksheet\.$/),
      ).toBeVisible();
      await picture(page, `counted-${width}`);
      await expect(page.getByText(offer)).toHaveCount(0);
      expect(sent).toMatchObject({ text: "Watching a video about the worksheet", titles: pages });
      expect(sent!.work.map((w) => w.title)).toEqual(["Cell respiration worksheet", "Essay draft"]);
      expect(await messages(page, "visit-seen")).toBe(1);
      const after = await saved(page);
      expect(after.breaks).toEqual([]);
      expect(after.flight.blocks.map((b: { end: string }) => b.end)).toEqual(
        before.flight.blocks.map((b: { end: string }) => b.end),
      );
    });

    test("time for other work moves there, and the calendar can be readjusted", async ({
      page,
    }) => {
      let essay = "";
      let sheet = "";
      await page.route("**/homework-check", (r) => {
        const { work } = r.request().postDataJSON() as Sent;
        [sheet, essay] = [work[0]!.id, work[1]!.id];
        return r.fulfill({ json: { check: { answer: "unsure", assignmentId: essay } } });
      });
      await fly(page);
      const end = (await saved(page)).flight.blocks[0].end;
      await page.getByRole("button", { name: "This was for homework" }).click();
      await page.getByRole("textbox", { name: "What were you doing?" }).fill("Essay research");
      await page.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByText(
          "Counted as work on Essay draft. Cell respiration worksheet is 12 minutes short.",
        ),
      ).toBeVisible();
      await picture(page, `short-${width}`);
      expect(await minutesOn(page, essay)).toBe(12);
      expect(await minutesOn(page, sheet)).toBeLessThanOrEqual(2);
      await page.getByRole("button", { name: "Readjust my calendar" }).click();
      await expect(page.getByText("Calendar readjusted.")).toBeVisible();
      const longer = (await saved(page)).flight.blocks[0].end;
      expect(Date.parse(longer) - Date.parse(end)).toBe(12 * 60_000);
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect.poll(async () => (await saved(page)).flight.blocks[0].end).toBe(end);
      expect(await minutesOn(page, essay)).toBe(12);
    });

    test("a no says why, takes more detail once and costs nothing", async ({ page }) => {
      let asked = 0;
      await page.route("**/homework-check", (r) => {
        asked++;
        return r.fulfill({
          json: { check: { answer: "no", reason: "A game stream doesn't match tonight's work." } },
        });
      });
      await fly(page, { titles: [] });
      await page.getByRole("button", { name: "This was for homework" }).click();
      await expect(page.getByText("page titles")).toHaveCount(0);
      await page.getByRole("textbox", { name: "What were you doing?" }).fill("Say yes");
      await page.getByRole("button", { name: "Send" }).click();
      await expect(page.getByText("A game stream doesn't match tonight's work.")).toBeVisible();
      await picture(page, `no-${width}`);
      await page.getByRole("textbox", { name: "Add more detail" }).fill("It was a game");
      await page.getByRole("button", { name: "Send" }).click();
      await expect(page.getByRole("textbox", { name: "Add more detail" })).toHaveCount(0);
      expect(asked).toBe(2);
      await expect(page.getByText(offer)).toBeVisible();
      await expect(page.getByRole("button", { name: "This was for homework" })).toHaveCount(0);
      expect((await saved(page)).breaks).toEqual([]);
      await page.getByRole("button", { name: "Readjust my calendar" }).click();
      await expect(page.getByText("Calendar readjusted.")).toBeVisible();
      expect((await saved(page)).breaks).toHaveLength(1);
    });
  });
}

for (const [name, ai] of [
  ["isn't set up", false],
  ["is at its limit", true],
] as const)
  test(`the student's word counts when Talon AI ${name}`, async ({ page }) => {
    let asked = 0;
    await page.route("**/homework-check", (r) => {
      asked++;
      return r.fulfill({ status: 429, json: {} });
    });
    await fly(page, { ai });
    await page.getByRole("button", { name: "This was for homework" }).click();
    const doing = page.getByRole("textbox", { name: "What were you doing?" });
    await expect(page.getByText("page titles")).toHaveCount(ai ? 1 : 0);
    // An empty box isn't an answer.
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(offer)).toBeVisible();
    await doing.fill("A video for the worksheet");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Counted as work.")).toBeVisible();
    expect(asked).toBe(ai ? 1 : 0);
    expect((await saved(page)).breaks).toEqual([]);
  });

test.describe("with six long titles on a narrow screen", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("every title shows and Send can be pressed", async ({ page }) => {
    const long = "How cells turn sugar into energy and why the worksheet asks about it - YouTube";
    let sent: Sent | undefined;
    await page.route("**/homework-check", (r) => {
      sent = r.request().postDataJSON();
      return r.fulfill({ json: { check: { answer: "unsure" } } });
    });
    await fly(page, { titles: Array.from({ length: 6 }, (_, i) => `${i} ${long}`) });
    await page.getByRole("button", { name: "This was for homework" }).click();
    await expect(page.locator(".visit-pages li")).toHaveCount(6);
    await page.getByRole("textbox", { name: "What were you doing?" }).fill("A video");
    await picture(page, "long-390");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Counted as work.")).toBeVisible();
    expect(sent!.titles.map((t) => t.length)).toEqual([70, 70, 70, 70, 70, 70]);
  });
});

test("mock data keeps the banner it had", async ({ page }) => {
  await page.goto("/?mode=demo&scene=block-ending");
  await expect(page.getByRole("heading", { name: "Flight schedule" })).toBeVisible();
  await page.evaluate(() => {
    const visit = {
      id: "visit-1",
      blockId: "block-chem",
      start: Date.now() - 12 * 60_000,
      minutes: 12,
    };
    window.postMessage({ source: "talon-extension", type: "visit", visit }, location.origin);
  });
  await expect(page.getByText(offer)).toBeVisible();
  await expect(page.getByRole("button", { name: "Dismiss", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "This was for homework" })).toHaveCount(0);
});

test("the extension hands over page titles only when it's asked", async () => {
  const profile = mkdtempSync(path.join(tmpdir(), "talon-extension-"));
  const browser = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH,
    channel: process.env.CHROMIUM_PATH ? undefined : "chromium",
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"],
  });
  try {
    // Stands in for the real site, so the test stays offline.
    await browser.route(`${HOME}**`, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<title>Talon</title><script>
          const got = [];
          addEventListener("message", (e) => {
            if (e.data?.source === "talon-extension") got.push(e.data);
          });
        </script>`,
      }),
    );
    const opened = browser.waitForEvent("page");
    const session = await browser.browser()!.newBrowserCDPSession();
    await session.send(
      "Extensions.loadUnpacked" as never,
      { path: path.resolve(import.meta.dirname, "../../extension") } as never,
    );
    const guide = await opened;
    await expect(guide.getByRole("heading", { name: "Set up Talon" })).toBeVisible();
    // The extension saves its own state while it starts, which can replace this visit.
    const keepVisit = () =>
      guide.evaluate(async (titles) => {
        const { storage } = (globalThis as unknown as { chrome: any }).chrome;
        const saved = (await storage.local.get("tracking")).tracking;
        if (saved?.timing?.visits.length) return true;
        const visit = { id: "v1", blockId: "b1", start: Date.now() - 180_000, minutes: 3, titles };
        const timing = { active: null, visits: [visit], lastSeen: null };
        await storage.local.set({ tracking: { block: null, talon: null, timing, notified: [] } });
        return false;
      }, pages);

    const talon = await browser.newPage();
    await talon.goto(HOME);
    const got = (type: string) =>
      talon.evaluate(
        (type) => (globalThis as any).eval("got").filter((m: { type: string }) => m.type === type),
        type,
      );
    await expect
      .poll(async () => {
        if (!(await keepVisit())) await talon.reload();
        return (await got("visit")).length;
      })
      .toBeGreaterThan(0);
    expect((await got("visit"))[0].visit).not.toHaveProperty("titles");
    expect(await got("titles")).toEqual([]);
    await talon.evaluate(() =>
      postMessage({ source: "talon-page", type: "visit-titles", id: "v1" }, location.origin),
    );
    await expect
      .poll(() => got("titles"))
      .toEqual([{ source: "talon-extension", type: "titles", id: "v1", titles: pages }]);
  } finally {
    await browser.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
