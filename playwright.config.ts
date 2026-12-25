import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./web/tests",
  use: {
    baseURL: "http://127.0.0.1:4173",
    browserName: "chromium",
    // The opening would cover each test's first two seconds. hawk.spec.ts turns motion back on.
    contextOptions: { reducedMotion: "reduce" },
    // Playwright's cut-down headless browser refuses every notification. The full one asks.
    ...(process.env.CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } }
      : { channel: "chromium" }),
  },
  webServer: {
    command: "bun run --cwd web preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
  },
});
