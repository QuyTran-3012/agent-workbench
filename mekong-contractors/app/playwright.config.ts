import { defineConfig } from "@playwright/test";

const DEFAULT_E2E_PORT = "3101";
const DEFAULT_BASE_URL = `http://127.0.0.1:${DEFAULT_E2E_PORT}`;
const ALLOWED_QA_HOSTS = new Set(["127.0.0.1", "localhost"]);
const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ??
  process.env.BROWSER_QA_BASE_URL ??
  DEFAULT_BASE_URL;
const parsedBaseURL = new URL(baseURL);
if (!ALLOWED_QA_HOSTS.has(parsedBaseURL.hostname)) {
  throw new Error(
    `Unsafe Playwright baseURL hostname "${parsedBaseURL.hostname}". Allowed hosts: ${Array.from(ALLOWED_QA_HOSTS).join(", ")}`
  );
}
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
        reuseExistingServer: false,
        timeout: 60_000,
      },
});
