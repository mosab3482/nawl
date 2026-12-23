import { defineConfig, devices } from "@playwright/test";

/** Every worker starts a server and a database of its own, so the tests can run side by side. Run “npm run build” first. */
export default defineConfig({
  testDir: ".",
  outputDir: "./results",
  fullyParallel: true,
  workers: 2,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { outputFolder: "./report", open: "never" }]] : "list",
  // E2E_CHANNEL=chrome or msedge uses a browser that is already installed.
  use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL, locale: "en-GB", trace: process.env.CI ? "on-first-retry" : "off" },
});
