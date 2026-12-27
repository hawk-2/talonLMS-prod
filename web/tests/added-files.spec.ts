import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { choose } from "./choose.ts";

const HOME = "http://hosted.localhost:4173/";
const DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
const fixture = (name: string) => path.join(import.meta.dirname, "files", name);
async function shot(page: Page, name: string) {
  if (!process.env.S) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${process.env.S}/files-${name}.png` });
}

/** A made-up Google with one assignment, whose two files only open once they're picked. */
async function google(page: Page, picker = "test-key") {
  const world = {
    rated: [] as string[],
    scopes: [] as string[],
    opened: [] as string[],
    outside: [] as string[],
  };
  const context = page.context();
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await context.addInitScript(() =>
    localStorage.setItem("talon-choice-log", '{"recording":"off"}'),
  );
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization",
  };
  await context.route(/^https:/, (route) => {
    world.outside.push(route.request().url());
    return route.abort();
  });
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "ws://127.0.0.1:4245/", google: "123-client", picker } }),
  );
  await context.route("https://accounts.google.com/**", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    world.scopes.push(asked.get("scope")!);
    const answer = new URLSearchParams({
      state: asked.get("state")!,
      access_token: asked.get("scope") === DRIVE_FILE ? "drive-token" : "class-token",
      expires_in: "3599",
      scope: asked.get("scope")!,
    });
    const next = JSON.stringify(`${asked.get("redirect_uri")}#${answer}`);
    return route.fulfill({
      contentType: "text/html",
      body: `<script>location.replace(${next})</script>`,
    });
  });
  // Stands in for Google's list, and picks everything it was asked to show.
  await context.route("https://apis.google.com/js/api.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `
        const asked = (window.askedPicker = {});
        class DocsView { setFileIds(ids) { asked.ids = ids; return this; } }
        class PickerBuilder {
          addView() { return this; } enableFeature() { return this; } setTitle() { return this; }
          setOrigin() { return this; }
          setOAuthToken(v) { asked.token = v; return this; }
          setDeveloperKey(v) { asked.key = v; return this; }
          setAppId(v) { asked.app = v; return this; }
          setCallback(v) { this.done = v; return this; }
          build() {
            const pick = () => this.done({ action: "picked", docs: [
              { id: "doc", name: "Cell notes", mimeType: "application/vnd.google-apps.document" },
              { id: "pdf", name: "Cells packet.pdf", mimeType: "application/pdf" },
            ] });
            return { dispose() {}, setVisible() { this.shown || setTimeout(pick, 50); } };
          }
        }
        window.google = { picker: { DocsView, PickerBuilder,
          Feature: { MULTISELECT_ENABLED: "m" }, Action: { PICKED: "picked", CANCEL: "cancel" } } };
        window.gapi = { load: (_, on) => on.callback() };`,
    }),
  );
  await context.route("https://www.googleapis.com/drive/**", (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const url = new URL(route.request().url());
    world.opened.push(`${route.request().headers().authorization} ${url.pathname}`);
    return route.fulfill(
      url.pathname.endsWith("/export")
        ? {
            headers: cors,
            body: "Label the nucleus, the membrane and the ribosomes on both cells.",
          }
        : { headers: cors, body: readFileSync(fixture("limits.pdf")) },
    );
  });
  await context.route("https://classroom.googleapis.com/**", (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const { pathname } = new URL(route.request().url());
    const work = {
      id: "10",
      title: "Cells worksheet",
      description: "Label both cells.",
      materials: [
        { driveFile: { driveFile: { id: "doc", title: "Cell notes" } } },
        { driveFile: { driveFile: { id: "pdf", title: "Cells packet.pdf" } } },
      ],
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
    return route.fulfill({ json, headers: cors });
  });
  for (const own of ["**/api/**", "**/students/**"])
    await context.route(own, (r) => r.fulfill({ status: 503, json: { error: "down" } }));
  await context.route("**/ai/healthz", (r) => r.fulfill({ json: { ok: true } }));
  await context.route("**/estimate", (route) => {
    const { instructions } = route.request().postDataJSON() as { instructions: string };
    world.rated.push(instructions);
    const rating = { complexity: 3, volume: 3, reason: "Two cells to label." };
    return route.fulfill({ json: { ok: true, rating } });
  });
  return world;
}
/** From the first screen to the open pop-up for the one assignment. */
async function openWork(page: Page) {
  await page.goto(HOME);
  await choose(page, "Google Classroom");
  await page.getByRole("button", { name: "Link Google Classroom" }).click();
  await page.getByRole("checkbox", { name: /Cells worksheet/ }).check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  await page.getByRole("button", { name: /Cells worksheet.*unplaced/ }).click();
  return page.getByRole("dialog");
}

for (const [width, height] of [
  [390, 844],
  [1280, 720],
] as const) {
  test(`opens the Classroom files a student picks at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const world = await google(page);
    const sheet = await openWork(page);
    await expect.poll(() => world.rated.length).toBe(1);
    expect(world.rated[0]).toContain("Attached file: Cell notes. Talon couldn't read");
    // Signing in never asks for Drive. Only the button does, and only for the files picked.
    expect(world.scopes.join()).not.toContain("drive");
    await shot(page, `before-${width}`);
    await sheet.getByRole("button", { name: "Open files from Google" }).click();
    await expect(sheet.getByText("Talon read 2 files.")).toBeVisible({ timeout: 15_000 });
    expect(world.scopes.at(-1)).toBe(DRIVE_FILE);
    expect(await page.evaluate(() => (window as any).askedPicker)).toEqual({
      ids: "doc,pdf",
      token: "drive-token",
      key: "test-key",
      app: "123",
    });
    expect(world.opened.toSorted()).toEqual([
      "Bearer drive-token /drive/v3/files/doc/export",
      "Bearer drive-token /drive/v3/files/pdf",
    ]);
    await expect.poll(() => world.rated.length).toBe(2);
    expect(world.rated[1]).toContain("Label the nucleus, the membrane");
    expect(world.rated[1]).toContain("8. Find the limit of");
    expect(world.rated[1]).not.toContain("couldn't read");
    await expect(sheet.getByRole("button", { name: "Open files from Google" })).toHaveCount(0);
    await shot(page, `after-${width}`);
    // The words stay for next time. The permission to open files doesn't.
    const saved = await page.evaluate(() => JSON.stringify(localStorage));
    expect(saved).toContain("Label the nucleus");
    expect(saved).not.toContain("drive-token");
    expect(world.outside).toEqual([]);
  });

  test(`reads a photo of a textbook page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const world = await google(page, "");
    const sheet = await openWork(page);
    await expect.poll(() => world.rated.length).toBe(1);
    // Without its key, this copy can't show Google's list.
    await expect(sheet.getByRole("button", { name: "Open files from Google" })).toHaveCount(0);
    const add = async (...names: string[]) => {
      const asked = page.waitForEvent("filechooser");
      await sheet.getByRole("button", { name: "Add a file or photo" }).click();
      await (await asked).setFiles(names.map(fixture));
    };
    await add("textbook-page.jpg");
    await expect(sheet.getByText(/Talon read textbook-page\.jpg \(\d+ words\)\./)).toBeVisible({
      timeout: 25_000,
    });
    await expect.poll(() => world.rated.length).toBe(2);
    expect(world.rated[1]).toContain("Jefferson refused to pay more");
    expect(world.rated[1]).toContain("Label both cells.");
    await shot(page, `photo-${width}`);

    // It's still there after a reload, though Google's page is read again.
    await page.reload();
    await page.getByRole("button", { name: /Cells worksheet.*unplaced/ }).click();
    await expect(sheet.getByText(/Jefferson refused to pay more/)).toBeVisible();
    await add("scan.pdf");
    await expect(sheet.getByText(/Talon couldn't read scan\.pdf\./)).toBeVisible();
    await expect(sheet.getByText(/Jefferson refused to pay more/)).toBeVisible();
    await shot(page, `unread-${width}`);
    // No picture, and nothing else, went to another site.
    expect(world.outside).toEqual([]);
  });
}

test("Google's list opens from Assignment details, which come back after", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await google(page);
  await openWork(page);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Topics", exact: true }).click();
  await page.getByRole("button", { name: /Biology/ }).click();
  await page.locator(".class-work button.work-link").click();
  const details = page.getByRole("dialog");
  await details.getByRole("button", { name: "Open files from Google" }).click();
  await expect(details.getByText("Talon read 2 files.")).toBeVisible({ timeout: 15_000 });
  await expect(details.getByText(/Label the nucleus, the membrane/)).toBeVisible();
  await details.getByText("Talon read 2 files.").scrollIntoViewIfNeeded();
  await shot(page, "details-390");
});
