import { expect, test, type Page } from "@playwright/test";
import { choose } from "./choose.ts";
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

// Browsers treat any .localhost name as secure, and Talon treats this one as a website.
const HOME = "http://hosted.localhost:4173/";
const RELAY = 4194;
const CALLBACK = "https://sts.sky.blackbaud.com/azureadb2c/v2/callback/bbid?state=s&code=c";
const homework = {
  sources: [{ id: "corvus", name: "Blackbaud", ok: true }],
  assignments: [
    {
      id: "corvus:1",
      title: "Acids reading",
      course: "Chemistry",
      source: "Blackbaud",
      status: "open",
      due: { date: "2026-12-22", time: "08:00" },
    },
  ],
  announcements: [],
  materials: [],
};

/** The school service, with the address its sign-in opens and the code it accepts. */
async function gateway(page: Page, address: string, relay = `ws://127.0.0.1:${RELAY}/`) {
  const finished: unknown[] = [];
  const context = page.context();
  await context.route("**/signin/config.json", (r) => r.fulfill({ json: { relay } }));
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    // Nobody types a code, so nothing should be sent as one.
    if (request.headers().authorization)
      return route.fulfill({ status: 400, json: { error: "unexpected code" } });
    const step = new URL(request.url()).pathname.split("/").at(-1);
    if (step === "start") return route.fulfill({ json: { url: address, attempt: "a1" } });
    if (step === "finish") {
      finished.push(request.postDataJSON());
      return route.fulfill({ json: { session: "s1", renewal: "r1", instance: "school" } });
    }
    if (step === "assignment") {
      // The first session runs out, and the renewed one is used from then on.
      if (request.headers()["x-talon-blackbaud-session"] !== "s2")
        return route.fulfill({ status: 403, json: { error: "denied" } });
      return route.fulfill({ json: { instructions: "Read pages 4 to 9." } });
    }
    if (step === "renew")
      return route.fulfill({ json: { session: "s2", renewal: "r2", instance: "school" } });
    if (step === "snapshot") reads++;
    if (step === "snapshot") return route.fulfill({ json: homework });
    return route.fulfill({ status: 401, json: { error: "expired" } });
  });
  return finished;
}
/** How many times the homework has been read. */
let reads = 0;
test.beforeEach(async ({ page }) => {
  reads = 0;
  // Answers the test log's question, which has its own test.
  await page
    .context()
    .addInitScript(() => localStorage.setItem("talon-choice-log", '{"recording":"off"}'));
});
async function start(page: Page) {
  await choose(page, "Blackbaud");
  await expect(page.getByText(/Talon's servers can't read your password/)).toBeVisible();
  await page.getByLabel("School username or email").fill("student");
  await page.getByRole("button", { name: "Link Blackbaud" }).click();
}
const goOn = (tab: Page) => tab.getByRole("button", { name: "Continue to sign-in" }).click();

for (const width of [390, 1280]) {
  test(`links Blackbaud from the website at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
    const finished = await gateway(page, CALLBACK);
    await page.goto(HOME);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide).toBeLessThanOrEqual(width);
    const opened = page.waitForEvent("popup");
    await start(page);
    const tab = await opened;
    await expect(tab.getByRole("heading", { name: "Before you sign in" })).toBeVisible();
    await expect(tab.locator("#page")).toBeHidden();
    expect(finished).toEqual([]);
    await goOn(tab);
    // The homework list opens by itself, and the homework is read once.
    await expect.poll(() => reads).toBe(1);
    expect(finished).toEqual([{ attempt: "a1", callback: CALLBACK }]);
    await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toBeVisible();
    expect(reads).toBe(1);

    // The sign-in lasts across visits, and only Settings ends it.
    await page.goto(`${HOME}?mode=demo`);
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeDisabled();
    await page.getByRole("button", { name: "Sign out of Blackbaud" }).click();
    await expect(page.getByRole("button", { name: "Turn on mock data" })).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem("talon-blackbaud"))).toBeNull();
  });
}

test("the school buttons don't wait for Talon AI to wake", async ({ page }) => {
  await gateway(page, CALLBACK);
  let asked = 0;
  // Asked once, and still waking.
  await page.context().route("**/ai/healthz", () => void asked++);
  await page.goto(HOME);
  await expect(page.getByRole("button", { name: "Blackbaud", exact: true })).toBeEnabled({
    timeout: 3000,
  });
  expect(asked).toBe(1);
});

test("Refresh reads again when the first read failed", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await gateway(page, CALLBACK);
  await page.context().route("**/api/snapshot", (route) => {
    if (reads++) return route.fulfill({ json: homework });
    const sources = [{ id: "corvus", name: "Blackbaud", ok: false, reason: "unavailable" }];
    return route.fulfill({ json: { ...homework, sources, assignments: [] } });
  });
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  await goOn(await opened);
  await expect(page.getByText("Blackbaud couldn't be read. Try Refresh.")).toBeVisible();
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toBeVisible();
});

test("tonight's work gets its instructions, renewing the sign-in if it ran out", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await gateway(page, CALLBACK);
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  await goOn(await opened);
  await page.getByRole("checkbox", { name: /Acids reading/ }).check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  await page.getByRole("button", { name: /Acids reading.*unplaced/ }).click();
  await expect(page.getByRole("dialog").getByText("Read pages 4 to 9.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("talon-blackbaud"))).toContain("r2");
});

test.describe("on an iPhone", () => {
  test.use({
    viewport: { width: 390, height: 760 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  });
  test("asks to be installed before linking, once", async ({ page }) => {
    await gateway(page, CALLBACK);
    await page.goto(HOME);
    const dialog = page.getByRole("dialog", { name: "Install Talon first" });
    await expect(dialog.getByRole("listitem")).toHaveCount(4);
    await dialog.getByRole("button", { name: "Got it" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Blackbaud", exact: true })).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
  test("the sign-in page fits without scrolling", async ({ page }) => {
    await gateway(page, CALLBACK);
    const url = "https://app.blackbaud.com/signin/";
    await page.goto(`${HOME}signin/#${new URLSearchParams({ url, attempt: "a" })}`);
    await expect(page.getByText("Hold the password box, tap AutoFill")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue to sign-in" })).toBeInViewport({
      ratio: 1,
    });
  });
});

/** Blackbaud drops the first login. Only a new sign-in, which gives s3, reads homework again. */
async function dropped(page: Page, address: string) {
  const finished = await gateway(page, CALLBACK);
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  await goOn(await opened);
  await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toBeVisible();
  const usernames: unknown[] = [];
  const context = page.context();
  await context.route("**/api/blackbaud/signin/renew", (r) =>
    r.fulfill({ status: 401, json: { error: "The Blackbaud sign-in has expired." } }),
  );
  await context.route("**/api/blackbaud/signin/start", (r) => {
    usernames.push(r.request().postDataJSON());
    return r.fulfill({ json: { url: address, attempt: "a3" } });
  });
  await context.route("**/api/blackbaud/signin/finish", (r) =>
    r.fulfill({ json: { session: "s3", renewal: "r3", instance: "school" } }),
  );
  await context.route("**/api/snapshot", (r) => {
    if (r.request().headers()["x-talon-blackbaud-session"] === "s3")
      return r.fulfill({ json: homework });
    const sources = [{ id: "corvus", name: "Blackbaud", ok: false, reason: "permission" }];
    return r.fulfill({ json: { ...homework, sources, assignments: [] } });
  });
  return { finished, usernames };
}
const login = (page: Page) => page.evaluate(() => localStorage.getItem("talon-blackbaud"));

test("a login Blackbaud dropped is made again without the student", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  const { usernames } = await dropped(page, CALLBACK);
  let popups = 0;
  page.on("popup", () => popups++);
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect.poll(() => login(page)).toContain("r3");
  await expect(page.getByText(/Blackbaud read/)).toBeVisible();
  expect(usernames).toEqual([{ username: "student" }]);
  expect(popups).toBe(0);
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("when the school wants a password, the username is already filled in", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  // Nothing answers here, as when the school's page waits for a person.
  await dropped(page, "https://app.blackbaud.com/signin/");
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.clock.runFor(30_000);
  await expect.poll(() => login(page)).toBeNull();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.goto(HOME + "?mode=live");
  const choice = page.getByRole("button", { name: "Blackbaud", exact: true });
  const again = page.getByRole("button", { name: /Link a school|Get new homework/ });
  await expect(choice.or(again).first()).toBeVisible();
  if (await again.isVisible()) await again.click();
  await choice.or(page.getByLabel("School username or email")).first().waitFor();
  if (await choice.isVisible()) await choice.click();
  await expect(page.getByLabel("School username or email")).toHaveValue("student");
});

test("cancelling a sign-in keeps this device's own login", async ({ page }) => {
  await gateway(page, "https://app.blackbaud.com/signin/");
  await page.addInitScript(() => localStorage.setItem("talon-device", "device-login"));
  await page.goto(HOME);
  await choose(page, "Blackbaud");
  await page.getByLabel("School username or email").fill("student");
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Link Blackbaud" }).click();
  await opened;
  await page.getByRole("button", { name: "Cancel Blackbaud sign-in" }).click();
  await expect(page.getByRole("button", { name: "Link Blackbaud" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("talon-device"))).toBe("device-login");
});

test("signing out clears the school's cookies and the username", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await gateway(page, CALLBACK);
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  await goOn(await opened);
  await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toBeVisible();
  const cookies = (put?: string) =>
    page.evaluate(
      (value) =>
        new Promise<unknown>((done, fail) => {
          const open = indexedDB.open("__scramjet_controller", 1);
          open.onupgradeneeded = () => open.result.createObjectStore("state");
          open.onerror = () => fail(open.error);
          open.onsuccess = () => {
            const store = open.result.transaction("state", "readwrite").objectStore("state");
            if (value) store.put({ updatedAt: 1, cookies: value }, "cookies");
            const got = store.get("cookies");
            got.onsuccess = () => {
              open.result.close();
              done(got.result ?? null);
            };
          };
        }),
      put,
    );
  expect(await cookies("{}")).not.toBeNull();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out of Blackbaud" }).click();
  await expect.poll(() => cookies()).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("talon-school-username"))).toBeNull();
});

test("a closed sign-in tab says so", async ({ page }) => {
  await gateway(page, "https://app.blackbaud.com/signin/");
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  await (await opened).close();
  await expect(page.getByRole("alert")).toHaveText(
    "The sign-in tab was closed before it finished.",
  );
});

test("the sign-in page only opens Blackbaud", async ({ page }) => {
  await gateway(page, CALLBACK);
  for (const url of [
    "https://example.com/",
    "https://blackbaud.com.example.com/",
    "http://a.blackbaud.com/",
  ]) {
    await page.goto(`${HOME}signin/#${new URLSearchParams({ url, attempt: "a" })}`);
    await expect(page.getByRole("status")).toHaveText(/press Link Blackbaud again/);
    await page.goto("about:blank");
  }
});

test.describe("with a hostile relay", () => {
  let relay: ChildProcess;
  test.beforeAll(async () => {
    relay = spawn("bun", ["web/tests/hosted-fixture.ts"], {
      cwd: path.resolve(import.meta.dirname, "../.."),
      env: { ...process.env, PORT: String(RELAY) },
      stdio: "ignore",
    });
    await expect
      .poll(
        () =>
          fetch(`http://127.0.0.1:${RELAY + 2}/`).then(
            (r) => r.ok,
            () => false,
          ),
        {
          timeout: 15_000,
        },
      )
      .toBe(true);
  });
  test.afterAll(() => void relay.kill());

  test("a fake certificate is refused before anything is sent", async ({ page }) => {
    await gateway(page, "https://app.blackbaud.com/signin/");
    const url = "https://app.blackbaud.com/signin/?secret=hunter2";
    await page.goto(`${HOME}signin/#${new URLSearchParams({ url, attempt: "a" })}`);
    await goOn(page);
    await expect(page.frameLocator("#page").getByText(/InvalidCertificate/)).toBeVisible();
    const seen = await (await fetch(`http://127.0.0.1:${RELAY + 2}/`)).json();
    expect(seen.dialled).toBeGreaterThan(0);
    expect(seen.got).toBe("");
  });
});

test("manual linking inside a cross-origin frame without popups", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  const url = "https://school.example/login";
  const finished = await gateway(page, url);
  await page.goto("http://127.0.0.1:4173/");
  await page.setContent(
    `<iframe sandbox="allow-scripts allow-same-origin allow-forms" src="${HOME}"></iframe>`,
  );
  const frame = page.frameLocator("iframe");
  await choose(frame, "Blackbaud");
  await frame.getByLabel("School username or email").fill("student");
  await frame.getByText("Copy sign-in link instead").click();
  await expect(frame.getByRole("textbox", { name: "Sign-in link" })).toHaveValue(url);
  const input = frame.getByLabel("Address from the error page");
  await input.fill("https://wrong.example/?code=c&state=s");
  await frame.getByRole("button", { name: "Finish sign-in" }).click();
  await expect(frame.getByText(/Paste the full Blackbaud/)).toBeVisible();
  expect(finished).toEqual([]);
  await input.fill(CALLBACK);
  await frame.getByRole("button", { name: "Finish sign-in" }).click();
  expect(finished).toEqual([{ attempt: "a1", callback: CALLBACK }]);
  await expect(frame.getByRole("checkbox", { name: "Chemistry" })).toBeVisible();
});

test("work marked complete at school leaves the list and the plan when the student comes back", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await gateway(page, CALLBACK);
  const second = { ...homework.assignments[0]!, id: "corvus:2", title: "Bases worksheet" };
  let done = false;
  await page.context().route("**/api/snapshot", (route) => {
    const first = { ...homework.assignments[0]!, status: done ? "submitted" : "open" };
    return route.fulfill({ json: { ...homework, assignments: [first, second] } });
  });
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  const tab = await opened;
  await goOn(tab);
  await page.getByRole("checkbox", { name: /Acids reading/ }).check();
  await page.getByRole("checkbox", { name: /Bases worksheet/ }).check();
  await page.getByRole("button", { name: "Plan 2 assignments" }).click();
  await expect(page.getByRole("button", { name: /Acids reading.*unplaced/ })).toBeEnabled();
  done = true;
  await page.clock.fastForward("02:00");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("Marked complete at school: Acids reading.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Acids reading/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Bases worksheet.*unplaced/ })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /Bases worksheet/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Acids reading/ })).toHaveCount(0);
});

test("reads the files a teacher attached, then rates the work they really hold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date("2026-12-21T18:00:30-05:00") });
  await gateway(page, CALLBACK);
  const attached = ["limits.pdf", "scan.pdf", "enzymes.docx", "lost.pdf", "scanned-pages.pdf"];
  const asked: string[] = [];
  let lost = true;
  const context = page.context();
  await context.route("**/api/blackbaud/assignment", (route) =>
    route.fulfill({
      json: {
        instructions: "Finish the attached sheet.",
        resources: attached,
        files: attached.map((name, i) => ({ id: `1:${i}`, name })),
      },
    }),
  );
  await context.route("**/api/blackbaud/file", (route) => {
    const { id } = route.request().postDataJSON() as { id: string };
    asked.push(id);
    const name = attached[Number(id.split(":")[1])]!;
    if (name === "lost.pdf" && lost) return route.fulfill({ status: 502, json: {} });
    const file = name === "lost.pdf" ? "limits.pdf" : name;
    return route.fulfill({
      contentType: "application/octet-stream",
      body: readFileSync(path.join(import.meta.dirname, "files", file)),
    });
  });
  await context.route("**/ai/healthz", (route) => route.fulfill({ json: { ok: true } }));
  const rated: string[] = [];
  await context.route("**/estimate", (route) => {
    const { instructions } = route.request().postDataJSON() as { instructions: string };
    rated.push(instructions);
    const rating = { complexity: 3, volume: 3, reason: "The limits sheet has eight problems." };
    return route.fulfill({ json: { ok: true, rating } });
  });
  await page.goto(HOME);
  const opened = page.waitForEvent("popup");
  await start(page);
  await goOn(await opened);
  await page.getByRole("checkbox", { name: /Acids reading/ }).check();
  await page.getByRole("button", { name: "Plan 1 assignment" }).click();
  await expect.poll(() => rated.length, { timeout: 25_000 }).toBe(1);
  expect(rated[0]).toContain("Attached file: limits.pdf (2 pages, ");
  expect(rated[0]).toContain("Show your work for every problem on this sheet.");
  expect(rated[0]).toContain("\n8. Find the limit of (x^2 - 64) / (x - 8) as x approaches 8.");
  expect(rated[0]).toContain("scan.pdf (2 pages). Talon couldn't read what's inside.");
  expect(rated[0]).toContain(
    "Enzymes & heat\nAn enzyme lowers the energy a reaction needs to start.",
  );
  // Pictures of pages are read too, whichever way the scanner packed them.
  expect(rated[0]).toMatch(/Attached file: scanned-pages\.pdf \(\d pages, /);
  expect(rated[0]).toContain(
    "An enzyme lowers the energy that a chemical reaction needs to begin.",
  );
  expect(rated[0]).toContain("4. Predict what happens to pepsin in the small intestine.");
  expect(rated[0]).toContain("Attached file: lost.pdf. Talon couldn't read what's inside.");

  // The one that failed is read the next time Talon opens, and the time is worked out again.
  lost = false;
  await page.getByRole("button", { name: /Acids reading.*unplaced/ }).click();
  const details = page.getByRole("dialog");
  await expect(details.getByText(/8\. Find the limit/)).toBeVisible();
  await page.reload();
  await expect.poll(() => rated.length, { timeout: 15_000 }).toBe(2);
  expect(rated[1]).toContain("Attached file: lost.pdf (2 pages, ");
  expect(asked.filter((id) => id === "1:3").length).toBe(2);
});
