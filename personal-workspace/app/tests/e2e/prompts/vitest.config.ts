import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../../../src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("../../server-only.ts", import.meta.url)
      ),
    },
  },
  test: {
    environment: "node",
    setupFiles: [fileURLToPath(new URL("../../setup.ts", import.meta.url))],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    include: ["tests/e2e/prompts/**/*.test.{ts,tsx}"],
  },
})
