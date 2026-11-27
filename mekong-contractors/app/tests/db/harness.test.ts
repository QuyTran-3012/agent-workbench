import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  createTestPrismaClient,
  getTestDatabaseConfig,
  isTestDbConfigured,
  parseDatabaseUrl,
  requireTestDatabase,
  resetHarnessForTest,
  setTestClientFactoryForTest,
  validateTestDatabaseTarget,
} from "./harness"

describe("Integration Test Harness — Contract & Safety Rules", () => {
  const savedTestUrl = process.env.DATABASE_URL_TEST
  const savedDevUrl = process.env.DATABASE_URL

  beforeEach(() => {
    resetHarnessForTest()
  })

  afterEach(() => {
    resetHarnessForTest()
    if (savedTestUrl !== undefined) {
      process.env.DATABASE_URL_TEST = savedTestUrl
    } else {
      delete process.env.DATABASE_URL_TEST
    }
    if (savedDevUrl !== undefined) {
      process.env.DATABASE_URL = savedDevUrl
    } else {
      delete process.env.DATABASE_URL
    }
  })

  it("correctly identifies whether dedicated test DB is configured without accessing secret values", () => {
    const config = getTestDatabaseConfig()
    expect(config).toHaveProperty("isConfigured")
    expect(typeof config.isConfigured).toBe("boolean")
    expect(isTestDbConfigured()).toBe(config.isConfigured)
  })

  it("strictly halts and refuses fallback when test database is not granted", () => {
    delete process.env.DATABASE_URL_TEST
    process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_contractors_dev"

    expect(isTestDbConfigured()).toBe(false)
    expect(() => requireTestDatabase()).toThrowError(
      /Dừng: DB test riêng chưa được cấp \(DATABASE_URL_TEST chưa được cấu hình\)/
    )
  })

  it("strictly rejects non-mekong_contractors_test databases and prevents factory invocation", () => {
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    for (const badDb of [
      "mekong_contractors_dev",
      "mekong_contractors_shadow",
      "mekong_test",
      "other_test",
    ]) {
      process.env.DATABASE_URL_TEST = `postgresql://test_user:secretpass@localhost:5434/${badDb}`
      expect(() => createTestPrismaClient()).toThrowError(
        /Tên cơ sở dữ liệu test.*không hợp lệ.*mekong_contractors_test/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    }
  })

  it("strictly rejects when DATABASE_URL_TEST has no role specified", () => {
    process.env.DATABASE_URL_TEST = "postgresql://localhost:5434/mekong_contractors_test"

    expect(() => validateTestDatabaseTarget()).toThrowError(/Thiếu thông tin role/)
  })

  it("strictly rejects when DATABASE_URL_TEST contains query parameter overriding port", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://test_user:pass@localhost:5434/mekong_contractors_test?port=5435"

    expect(() => validateTestDatabaseTarget()).toThrowError(
      /tham số truy vấn nguy hiểm.*port/
    )
  })

  it("strictly rejects when DATABASE_URL_TEST contains query parameter overriding user", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://test_user:pass@localhost:5434/mekong_contractors_test?user=mekong"

    expect(() => validateTestDatabaseTarget()).toThrowError(
      /tham số truy vấn nguy hiểm.*user/
    )
  })

  it("strictly rejects all dangerous query parameters in parseDatabaseUrl", () => {
    const dangerousKeys = [
      "host",
      "hostaddr",
      "port",
      "user",
      "dbname",
      "database",
      "options",
      "service",
      "password",
    ]
    for (const key of dangerousKeys) {
      expect(() =>
        parseDatabaseUrl(
          `postgresql://test_user:pass@localhost:5434/mekong_contractors_test?${key}=malicious`
        )
      ).toThrowError(new RegExp(`tham số truy vấn nguy hiểm.*${key}`, "i"))
    }
  })

  it("allows DATABASE_URL_TEST when it equals DATABASE_URL and both point to mekong_contractors_test without metadata or dump", () => {
    const mockClient = {
      $connect: vi.fn(),
      $disconnect: vi.fn(),
    } as unknown as PrismaClient
    const mockFactory = vi.fn().mockReturnValue(mockClient)
    setTestClientFactoryForTest(mockFactory)

    const testUrl = "postgresql://test_user:supersecret@localhost:5434/mekong_contractors_test"
    process.env.DATABASE_URL = testUrl
    process.env.DATABASE_URL_TEST = testUrl

    expect(isTestDbConfigured()).toBe(true)
    expect(requireTestDatabase()).toBe(testUrl)

    const client = createTestPrismaClient()
    expect(client).toBe(mockClient)
    expect(mockFactory).toHaveBeenCalledTimes(1)
    expect(mockFactory).toHaveBeenCalledWith(testUrl, 5)
  })

  it("never leaks database URL or password in error messages", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://test_user:top_secret_pw@localhost:5434/mekong_contractors_dev"

    let capturedMessage = ""
    try {
      validateTestDatabaseTarget()
    } catch (err) {
      capturedMessage = (err as Error).message
    }
    expect(capturedMessage).not.toBe("")
    expect(capturedMessage).not.toContain("top_secret_pw")
    expect(capturedMessage).not.toContain("postgresql://")

    process.env.DATABASE_URL_TEST = "not a valid url with secret_pw"
    capturedMessage = ""
    try {
      validateTestDatabaseTarget()
    } catch (err) {
      capturedMessage = (err as Error).message
    }
    expect(capturedMessage).not.toBe("")
    expect(capturedMessage).not.toContain("secret_pw")
  })
})
