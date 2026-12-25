import { expect, test } from "@playwright/test";

// Blackbaud's email screen makes its logo this way: an image with an empty address, which a
// style finds and fills in.
const SCREEN = `<!doctype html><html><head><style>
  img { width: 120px; height: 38px }
  img[src=""] { content: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='38'/%3E") }
</style></head><body><script>
  const logo = document.createElement("img");
  logo.id = "logo";
  logo.setAttribute("alt", "");
  logo.setAttribute("src", "");
  const photo = document.createElement("img");
  photo.id = "photo";
  photo.setAttribute("src", "/photo.png");
  document.body.append(logo, photo);
</script></body></html>`;

test("Blackbaud's logo shows on its email screen", async ({ page }) => {
  await page
    .context()
    .route("**/signin/config.json", (r) => r.fulfill({ json: { relay: "ws://127.0.0.1:9/" } }));
  const url = "https://app.blackbaud.com/signin/";
  await page.goto(
    `http://hosted.localhost:4173/signin/#${new URLSearchParams({ url, attempt: "a" })}`,
  );
  await page.getByRole("button", { name: "Continue to sign-in" }).click();
  await expect(page.getByRole("status")).toHaveText("Sign in below with your school account.");
  // Nothing listens at that relay, so the first try fails.
  const inside = page.frameLocator("#page");
  await expect(inside.getByText(/failed to connect/)).toBeVisible();
  const photo = page.waitForRequest(/photo\.png/);
  // Answers for Blackbaud, whose certificate a test can't have.
  await page.evaluate(
    ([html, address]) => {
      const element = document.querySelector("#page")!;
      const frame = Object.getOwnPropertySymbols(element)
        .map((key) => (element as any)[key])
        .find((value) => value?.controller);
      frame.controller.setTransport({
        ready: true,
        init: async () => {},
        request: async () => ({
          body: new Response(html).body,
          headers: [["content-type", "text/html"]],
          status: 200,
          statusText: "OK",
        }),
      });
      frame.go(address);
    },
    [SCREEN, url] as const,
  );
  await expect(inside.locator("#logo")).toBeVisible();
  // The style applies only while the address is really empty.
  await expect
    .poll(() => inside.locator("#logo").evaluate((image) => getComputedStyle(image).content))
    .toContain("data:image/svg+xml");
  // Every other image still goes through the encrypted relay.
  expect((await photo).url()).toContain("/signin/~/");
});
