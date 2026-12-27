import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";

// The button isn't part of this test: a small page calls the reader the way a button would.
const ORIGIN = "http://127.0.0.1:4176";
const PAGE = `${ORIGIN}/tests/google.html`;

let server: ChildProcess;
test.beforeAll(async () => {
  server = spawn(
    "bun",
    ["run", "--cwd", "web", "dev", "--host", "127.0.0.1", "--port", "4176", "--strictPort"],
    { stdio: "ignore" },
  );
  for (let tries = 0; tries < 100; tries++) {
    try {
      if ((await fetch(PAGE)).ok) return;
    } catch {
      /* Wait for Vite. */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Google test server did not start");
});
test.afterAll(() => server?.kill());

type Reply = Record<string, string>;
/** Stands in for Google. `answer` turns the sign-in address into what Google sends back. */
async function google(
  context: BrowserContext,
  answer: (asked: URLSearchParams) => Reply | undefined,
  headers: Record<string, string> = {},
) {
  const asked: URLSearchParams[] = [];
  const tokens: (string | undefined)[] = [];
  await context.route("**/signin/config.json", (r) =>
    r.fulfill({ json: { relay: "", google: "test-client" } }),
  );
  await context.route("https://accounts.google.com/**", (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(query);
    const reply = answer(query);
    const to = `${query.get("redirect_uri")}#${new URLSearchParams(reply)}`;
    return route.fulfill({
      contentType: "text/html",
      headers,
      body: `<p>Pretend Google</p>${reply ? `<script>window.sawOpener?.(Boolean(window.opener)); setTimeout(() => location.replace(${JSON.stringify(to)}), 300)</script>` : ""}`,
    });
  });
  await context.route("https://classroom.googleapis.com/**", (route) => {
    const allow = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: { ...allow, "access-control-allow-headers": "authorization" },
      });
    tokens.push(route.request().headers().authorization);
    const { pathname } = new URL(route.request().url());
    const json = pathname.endsWith("/courses")
      ? { courses: [{ id: "1", name: "Biology" }] }
      : pathname.endsWith("/courseWork")
        ? { courseWork: [{ id: "10", title: "Cells" }] }
        : {};
    return route.fulfill({ json, headers: allow });
  });
  return { asked, tokens };
}
const granted = (asked: URLSearchParams): Reply => ({
  state: asked.get("state")!,
  access_token: "pretend-token",
  token_type: "Bearer",
  expires_in: "3599",
  scope: asked.get("scope")!,
});
async function press(page: Page) {
  await page.goto(PAGE);
  await expect(page.getByRole("status")).toHaveText("Ready");
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Link" }).click();
  return opened;
}

for (const [name, headers, cutOff] of [
  ["links in a window that closes itself", {}, false],
  [
    "links when Google's page cuts its window off from Talon",
    { "cross-origin-opener-policy": "same-origin" },
    true,
  ],
] as const)
  test(name, async ({ page, context }) => {
    const { asked, tokens } = await google(context, granted, headers);
    const openers: boolean[] = [];
    await context.exposeFunction("sawOpener", (has: boolean) => void openers.push(has));
    const popup = await press(page);
    await expect(page.getByRole("status")).toHaveText("Linked: merlin:1:10 Cells");
    await expect.poll(() => popup.isClosed()).toBe(true);
    expect(openers).toEqual([!cutOff]);
    expect(asked[0]!.get("response_type")).toBe("token id_token");
    expect(asked[0]!.get("redirect_uri")).toBe(`${ORIGIN}/google/`);
    expect(new Set(tokens)).toEqual(new Set(["Bearer pretend-token"]));
    // A reload keeps the link, and only this key holds the login.
    const holding = await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => localStorage[key].includes("pretend-token")),
    );
    expect(holding).toEqual(["talon-google"]);
  });

test("says so when permission is refused or only partly given", async ({ page, context }) => {
  let reply = (asked: URLSearchParams): Reply => ({
    state: asked.get("state")!,
    error: "access_denied",
  });
  await google(context, (asked) => reply(asked));
  await press(page);
  await expect(page.getByRole("status")).toContainText("wasn't given permission");
  reply = (asked) => ({ ...granted(asked), scope: asked.get("scope")!.split(" ")[0]! });
  await page.getByRole("button", { name: "Link" }).click();
  await expect(page.getByRole("status")).toContainText("every box ticked");
  expect(await page.evaluate(() => localStorage.getItem("talon-google"))).toBeNull();
});

test("ignores an answer to a sign-in it didn't start", async ({ page, context }) => {
  await google(context, (asked) => ({ ...granted(asked), state: "someone-else" }));
  await press(page);
  // The window closes itself, which is all Talon can tell the student.
  await expect(page.getByRole("status")).toContainText("closed before it finished");
  expect(await page.evaluate(() => localStorage.getItem("talon-google"))).toBeNull();
});

test("notices a window the student closes, and one the browser blocks", async ({
  page,
  context,
}) => {
  await google(context, () => undefined);
  const popup = await press(page);
  await expect(popup.getByText("Pretend Google")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Waiting");
  await popup.close();
  await expect(page.getByRole("status")).toContainText("closed before it finished");
  await page.evaluate(() => (window.open = () => null));
  await page.getByRole("button", { name: "Link" }).click();
  await expect(page.getByRole("status")).toContainText("Allow pop-ups");
});

test("the built page clears the login from its address", async ({ page }) => {
  await page.goto("/google/#access_token=pretend-token&state=s");
  await expect(page.getByRole("status")).toContainText("You can close this window");
  expect(page.url()).not.toContain("pretend-token");
  await page.goto("/google/?again");
  await expect(page.getByRole("status")).toContainText("Go back to Talon");
});
