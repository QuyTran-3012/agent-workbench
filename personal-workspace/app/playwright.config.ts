import { defineConfig } from "@playwright/test"

// Used by the AI Office browser-qa stage and for running its generated specs by hand.
// No webServer on purpose: the target app is started separately (see docs/ai-office/browser-qa.md).
export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "browser-qa/**/*.spec.ts",
  outputDir: "./test-results",
  reporter: [["list"]],
  use: {
    baseURL: process.env.BROWSER_QA_BASE_URL ?? "http://localhost:3100",
    channel: "chrome", // the Chrome already installed on this machine; no browser download
    screenshot: "only-on-failure",
    trace: "off",
  },
})
