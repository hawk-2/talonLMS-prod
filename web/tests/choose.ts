import type { FrameLocator, Page } from "@playwright/test";

/** Opens one school service's own page from the three buttons. */
export const choose = (
  page: Page | FrameLocator,
  name: "Blackbaud" | "Google Classroom" | "Canvas",
) => page.getByRole("button", { name, exact: true }).click();
