import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./tests/server-only.ts", import.meta.url)
      ),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    // Integration suites share one explicitly isolated test database.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    exclude: ["node_modules/**", ".next/**", ".next-*/**", "tests/e2e/**"],
  },
})
