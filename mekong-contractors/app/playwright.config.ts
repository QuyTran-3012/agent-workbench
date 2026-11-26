import { defineConfig } from "@playwright/test";

const DEFAULT_E2E_PORT = "3101";
const DEFAULT_BASE_URL = `http://127.0.0.1:${DEFAULT_E2E_PORT}`;
const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ??
  process.env.BROWSER_QA_BASE_URL ??
  DEFAULT_BASE_URL;
const hasExternalServer = Boolean(
  process.env.PLAYWRIGHT_BASE_URL || process.env.BROWSER_QA_BASE_URL
);

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    channel: "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: hasExternalServer
    ? undefined
    : {
        command: `npm run dev -- --port ${DEFAULT_E2E_PORT} --hostname 127.0.0.1`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
