import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const HOME = "https://talon-lms.vercel.app/";
const folder = path.resolve(import.meta.dirname, "../../extension");
let browser: BrowserContext;
let profile: string;

test.beforeEach(async () => {
  profile = mkdtempSync(path.join(tmpdir(), "talon-extension-"));
  browser = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH,
    channel: process.env.CHROMIUM_PATH ? undefined : "chromium",
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"],
  });
  // Stands in for the real site, so the test stays offline.
  await browser.route(`${HOME}**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<title>Talon</title><script>addEventListener("message", (e) => {
        if (e.data?.type === "hello") postMessage({ source: "talon-page", type: "block", block: null }, location.origin);
      })</script>`,
    }),
  );
});
test.afterEach(async () => {
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
});

test("the guide opens after installing, saves sites and connects an open tab", async () => {
  const talon = browser.pages()[0]!;
  await talon.goto(HOME);
  const opened = browser.waitForEvent("page");
  const session = await browser.browser()!.newBrowserCDPSession();
  await session.send("Extensions.loadUnpacked" as never, { path: folder } as never);
  const guide = await opened;
  await expect(guide.getByRole("heading", { name: "Set up Talon" })).toBeVisible();

  await expect(guide.getByRole("checkbox")).toHaveCount(8);
  await guide.getByRole("checkbox", { name: "Discord" }).uncheck();
  await guide.reload();
  await expect(guide.getByRole("checkbox", { name: "Discord" })).not.toBeChecked();
  await expect(guide.getByRole("checkbox", { name: "YouTube" })).toBeChecked();

  // The tab was open before the extension, so it's reloaded instead of opened twice.
  await guide.getByRole("button", { name: "Open Talon" }).click();
  await expect(guide.getByText("Connected. You can close this tab.")).toBeVisible();
  expect(browser.pages().filter((page) => page.url() === HOME)).toHaveLength(1);

  await guide.setViewportSize({ width: 320, height: 700 });
  expect(await guide.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
