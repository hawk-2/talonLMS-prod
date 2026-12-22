import { expect, test } from "@playwright/test";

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
