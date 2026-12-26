import { expect, test, type Page } from "@playwright/test";
import { choose } from "./choose.ts";

const HOME = "http://hosted.localhost:4173/";
const NOW = new Date("2026-12-21T18:00:30-05:00");

/** A made-up Google. Its page only answers once `open` is true. */
async function google(page: Page) {
  const world = { open: true, expired: false };
  const context = page.context();
  await page.clock.install({ time: NOW });
  await context.addInitScript(() =>
    localStorage.setItem("talon-choice-log", '{"recording":"off"}'),
  );
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:4245/", google: "test-client" } }),
  );
  await context.route("https://accounts.google.com/**", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const answer = new URLSearchParams({
      state: asked.get("state")!,
      access_token: "pretend-token",
      expires_in: "3599",
      scope: asked.get("scope")!,
    });
    const go = `<script>location.replace(${JSON.stringify(`${asked.get("redirect_uri")}#${answer}`)})</script>`;
    return route.fulfill({
      contentType: "text/html",
      body: `<p>Pretend Google</p>${world.open ? go : ""}`,
    });
  });
  await context.route("https://oauth2.googleapis.com/**", (r) => r.fulfill({ body: "" }));
  await context.route("https://classroom.googleapis.com/**", (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (world.expired) return route.fulfill({ status: 401, json: {}, headers });
    const { pathname } = new URL(route.request().url());
    const work = {
      id: "10",
      title: "Cells worksheet",
      description: "Label both cells.",
      dueDate: { year: 2026, month: 12, day: 23 },
      dueTime: { hours: 4, minutes: 59 },
    };
    const json = pathname.endsWith("/courses")
      ? { courses: [{ id: "1", name: "Biology" }] }
      : pathname.endsWith("/courseWork")
        ? { courseWork: [work] }
        : pathname.endsWith("/courseWork/10")
          ? work
          : {};
    return route.fulfill({ json, headers });
  });
  for (const own of ["**/api/**", "**/students/**"])
    await context.route(own, (r) => r.fulfill({ status: 503, json: { error: "down" } }));
  return world;
}
const linkButton = (page: Page) => page.getByRole("button", { name: "Link Google Classroom" });

for (const [width, height] of [
  [390, 844],
  [1280, 720],
] as const)
  test(`links Google Classroom from Talon's own screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const world = await google(page);
    await page.goto(HOME);
    await choose(page, "Google Classroom");
    await expect(page.getByText("You sign in on Google's own page.")).toBeVisible();
    if (process.env.S) await page.screenshot({ path: `${process.env.S}/google-${width}.png` });
    if (width > 900) {
      const card = page.locator(".connect");
      expect(await card.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
    }

    // Cancel closes Google's window and links nothing.
    world.open = false;
    const first = page.waitForEvent("popup");
    await linkButton(page).click();
    const popup = await first;
    await page.getByRole("button", { name: "Cancel Google Classroom sign-in" }).click();
    await expect.poll(() => popup.isClosed()).toBe(true);
    await expect(linkButton(page)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("talon-google"))).toBeNull();

    world.open = true;
    await linkButton(page).click();
    const work = page.getByRole("checkbox", { name: /Cells worksheet.*Biology/ });
    await expect(work).toBeVisible();

    // What the teacher wrote opens from the plan.
    await work.check();
    await page.getByRole("button", { name: "Plan 1 assignment" }).click();
    await page.getByRole("button", { name: /Cells worksheet.*unplaced/ }).click();
    await expect(page.getByRole("dialog").getByText("Label both cells.")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
    expect(await page.evaluate(() => localStorage.getItem("talon-live-ui"))).not.toContain(
      "pretend-token",
    );

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Sign out of Google Classroom" }).click();
    await expect(page.getByText("No school is linked.")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("talon-google"))).toBeNull();
  });

for (const [how, end] of [
  ["Google refuses it", (world: { expired: boolean }) => void (world.expired = true)],
  ["an hour passes", (_: unknown, page: Page) => page.clock.fastForward(3_600_000)],
] as const)
  test(`the login can be linked again after ${how}`, async ({ page }) => {
    const world = await google(page);
    await page.goto(HOME);
    await choose(page, "Google Classroom");
    await linkButton(page).click();
    const work = page.getByRole("checkbox", { name: /Cells worksheet/ });
    await expect(work).toBeVisible();
    await expect(page.getByText(/Google Classroom read/)).toBeVisible();

    await end(world, page);
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(page.getByText(/Google Classroom needs linking again/)).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(work).toBeVisible();

    world.expired = false;
    await page.getByRole("button", { name: "Link Google Classroom again" }).click();
    await expect(page.getByRole("alert")).toHaveText(/Google's sign-in ran out/);
    await linkButton(page).click();
    await expect(page.getByText(/Google Classroom read/)).toBeVisible();
    await expect(page.getByText(/needs linking again/)).toHaveCount(0);
  });

for (const width of [390, 1280])
  test(`the privacy page opens from the link screen at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await google(page);
    await page.goto(HOME);
    await page.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(`${HOME}privacy/`);
    await expect(page.getByRole("heading", { name: "Google Classroom" })).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
    await page.getByRole("link", { name: "Open Talon" }).click();
    await expect(page.getByRole("button", { name: "Google Classroom" })).toBeVisible();
  });
