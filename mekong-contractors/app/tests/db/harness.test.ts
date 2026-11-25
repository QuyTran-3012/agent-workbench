import { describe, expect, it } from "vitest"
import {
  getTestDatabaseConfig,
  isTestDbConfigured,
  requireTestDatabase,
} from "./harness"

describe("Integration Test Harness — Contract & Safety Rules (TASK-102)", () => {
  it("correctly identifies whether dedicated test DB is configured without accessing secret values", () => {
    const config = getTestDatabaseConfig()
    expect(config).toHaveProperty("isConfigured")
    expect(typeof config.isConfigured).toBe("boolean")
    expect(isTestDbConfigured()).toBe(config.isConfigured)
  })

  it("strictly halts and refuses fallback when test database is not granted", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const originalDevUrl = process.env.DATABASE_URL

    try {
      delete process.env.DATABASE_URL_TEST
      process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_dev"

      // Must be false
      expect(isTestDbConfigured()).toBe(false)

      // Must halt / throw error explicitly mentioning DATABASE_URL_TEST and safety rule
      expect(() => requireTestDatabase()).toThrowError(
        /Dừng: DB test riêng chưa được cấp \(DATABASE_URL_TEST chưa được cấu hình\)/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }

      if (originalDevUrl !== undefined) {
        process.env.DATABASE_URL = originalDevUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("accepts dedicated test database when granted in environment", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:test_pass@localhost:5433/mekong_test"

      expect(isTestDbConfigured()).toBe(true)
      const url = requireTestDatabase()
      expect(url).toBe("postgresql://test_user:test_pass@localhost:5433/mekong_test")
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })
})
