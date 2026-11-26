import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  createTestPrismaClient,
  getTestDatabaseConfig,
  isTestDbConfigured,
  requireTestDatabase,
  resetHarnessForTest,
  setDumpEvidence,
  setTestClientFactoryForTest,
  setTestDatabaseMetadata,
  validateTestDatabaseTarget,
  parseDatabaseUrl,
  type DatabaseProvisionMetadata,
  type TargetWithAliases,
} from "./harness"

describe("Integration Test Harness — Contract & Safety Rules (TASK-102)", () => {
  const dummyDumpDir = path.join(os.tmpdir(), `mekong-dump-test-${Date.now()}`)
  const dummyDumpFile = path.join(dummyDumpDir, "test_db.sql")

  const sampleMetadata: DatabaseProvisionMetadata = {
    confirmed: true,
    testTarget: {
      host: "localhost",
      port: 5433,
      database: "mekong_test",
      role: "test_user",
      aliases: [
        { host: "127.0.0.1", port: 5433, database: "mekong_test" },
      ],
    },
    devTarget: {
      host: "localhost",
      port: 5432,
      database: "mekong_dev",
      role: "dev_user",
      aliases: [
        { host: "127.0.0.1", port: 5432, database: "mekong_dev" },
      ],
    },
  }

  beforeEach(() => {
    resetHarnessForTest()
    fs.mkdirSync(dummyDumpDir, { recursive: true })
    fs.writeFileSync(dummyDumpFile, "-- PostgreSQL database dump\n")
  })

  afterEach(() => {
    resetHarnessForTest()
    try {
      if (fs.existsSync(dummyDumpFile)) fs.unlinkSync(dummyDumpFile)
      if (fs.existsSync(dummyDumpDir)) fs.rmdirSync(dummyDumpDir)
    } catch {}
  })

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
      setTestDatabaseMetadata(sampleMetadata)

      expect(isTestDbConfigured()).toBe(false)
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

  it("halts when test database metadata is missing", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(null)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Thiếu metadata cấp DB test/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("halts when test database metadata is unconfirmed", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata({
        ...sampleMetadata,
        confirmed: false,
      })

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Metadata cấp DB test chưa được xác nhận/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when test database matches development target and prevents factory invocation", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    try {
      process.env.DATABASE_URL_TEST = "postgresql://dev_user:pass@localhost:5432/mekong_dev"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => createTestPrismaClient()).toThrowError(
        /Từ chối kết nối: Đích DATABASE_URL_TEST trùng với đích development/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when metadata is missing devTarget (Finding 2)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const metadataWithoutDevTarget: DatabaseProvisionMetadata = {
      confirmed: true,
      testTarget: {
        host: "localhost",
        port: 5433,
        database: "mekong_test",
        role: "test_user",
      },
      devTarget: undefined as unknown as TargetWithAliases,
    }

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(metadataWithoutDevTarget)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Thiếu cấu hình devTarget trong metadata/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when test database name does not end with _test (Finding 2)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_dev"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Tên cơ sở dữ liệu test.*không hợp lệ.*kết thúc bằng '_test'/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when DATABASE_URL_TEST has no role specified (Finding 2)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Thiếu thông tin role/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when test database role matches development role (Finding 2)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      // test URL has role dev_user which is identical to metadata.devTarget.role
      process.env.DATABASE_URL_TEST = "postgresql://dev_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Role của DB test.*không được trùng với role của DB dev/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when DATABASE_URL_TEST contains query parameter overriding port (Finding 1)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test?port=5434"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /tham số truy vấn nguy hiểm.*port/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when DATABASE_URL_TEST contains query parameter overriding user (Finding 1)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test?user=mekong"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /tham số truy vấn nguy hiểm.*user/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects all dangerous query parameters in parseDatabaseUrl (Finding 1)", () => {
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
        parseDatabaseUrl(`postgresql://test_user:pass@localhost:5433/mekong_test?${key}=malicious`)
      ).toThrowError(new RegExp(`tham số truy vấn nguy hiểm.*${key}`, "i"))
    }
  })

  it("strictly rejects when DATABASE_URL contains dangerous query parameter overriding endpoint (Finding 1)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const originalDevUrl = process.env.DATABASE_URL
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      process.env.DATABASE_URL = "postgresql://dev_user:pass@localhost:5432/mekong_dev?port=5434"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /tham số truy vấn nguy hiểm.*port/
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

  it("strictly rejects when DATABASE_URL_TEST matches DATABASE_URL development endpoint", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const originalDevUrl = process.env.DATABASE_URL

    try {
      process.env.DATABASE_URL = "postgresql://test_user:pass@localhost:5433/mekong_test"
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => validateTestDatabaseTarget()).toThrowError(
        /Từ chối kết nối: Đích DATABASE_URL_TEST trùng với DATABASE_URL development hiện tại!/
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

  it("strictly rejects when test database matches development alias (127.0.0.1) and prevents factory invocation", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    try {
      // 127.0.0.1 instead of localhost
      process.env.DATABASE_URL_TEST = "postgresql://dev_user:pass@127.0.0.1:5432/mekong_dev"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => createTestPrismaClient()).toThrowError(
        /Từ chối kết nối: Đích DATABASE_URL_TEST trùng với đích development/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly rejects when test database is not in allowed test target list", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    try {
      // Different port/database not allowed (even with valid _test suffix)
      process.env.DATABASE_URL_TEST = "postgresql://other_user:pass@localhost:5434/other_test"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => createTestPrismaClient()).toThrowError(
        /không khớp với đích test cho phép/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("halts before connection if dump evidence is missing", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence(null)

      expect(() => createTestPrismaClient()).toThrowError(
        /Chưa có bằng chứng dump database thành công trước thao tác/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("halts before connection if dump file does not exist", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence({
        status: "success",
        dumpPath: "/nonexistent/path/to/dump.sql",
      })

      expect(() => createTestPrismaClient()).toThrowError(
        /Tệp dump không tồn tại trên hệ thống tệp/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("halts before connection if dump evidence target does not match test target", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockFactory = vi.fn()
    setTestClientFactoryForTest(mockFactory as unknown as (url: string) => PrismaClient)

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence({
        status: "success",
        dumpPath: dummyDumpFile,
        target: {
          host: "localhost",
          port: 5432,
          database: "mekong_dev", // Dumped dev DB instead of test DB!
        },
      })

      expect(() => createTestPrismaClient()).toThrowError(
        /Dump sai đích/
      )
      expect(mockFactory).not.toHaveBeenCalled()
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("accepts dedicated test database and invokes factory when confirmed metadata and valid dump proof are provided", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const mockClient = {
      $connect: vi.fn(),
      $disconnect: vi.fn(),
    } as unknown as PrismaClient
    const mockFactory = vi.fn().mockReturnValue(mockClient)
    setTestClientFactoryForTest(mockFactory)

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence({
        status: "success",
        dumpPath: dummyDumpFile,
        target: {
          host: "localhost",
          port: 5433,
          database: "mekong_test",
        },
      })

      expect(isTestDbConfigured()).toBe(true)
      const url = requireTestDatabase()
      expect(url).toBe("postgresql://test_user:pass@localhost:5433/mekong_test")

      const client = createTestPrismaClient()
      expect(client).toBe(mockClient)
      expect(mockFactory).toHaveBeenCalledTimes(1)
      expect(mockFactory).toHaveBeenCalledWith("postgresql://test_user:pass@localhost:5433/mekong_test", 5)
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly halts before connection if dump file exists but is empty (0 bytes) (Finding 3)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const emptyDumpFile = path.join(dummyDumpDir, "empty_dump.sql")
    fs.writeFileSync(emptyDumpFile, "")

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence({
        status: "success",
        dumpPath: emptyDumpFile,
        target: {
          host: "localhost",
          port: 5433,
          database: "mekong_test",
        },
      })

      expect(() => createTestPrismaClient()).toThrowError(
        /Tệp dump rỗng/
      )
    } finally {
      if (fs.existsSync(emptyDumpFile)) fs.unlinkSync(emptyDumpFile)
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("strictly halts when DATABASE_DUMP_PATH points to an unrelated file without matching database name or metadata (Finding 3)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    const originalDumpPath = process.env.DATABASE_DUMP_PATH
    const unrelatedDump = path.join(dummyDumpDir, "other_service_backup.sql")
    fs.writeFileSync(unrelatedDump, "-- PostgreSQL database dump\n")

    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      process.env.DATABASE_DUMP_PATH = unrelatedDump
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => createTestPrismaClient()).toThrowError(
        /không xác định được đích hoặc không khớp với cơ sở dữ liệu mục tiêu/
      )
    } finally {
      if (fs.existsSync(unrelatedDump)) fs.unlinkSync(unrelatedDump)
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
      if (originalDumpPath !== undefined) {
        process.env.DATABASE_DUMP_PATH = originalDumpPath
      } else {
        delete process.env.DATABASE_DUMP_PATH
      }
    }
  })
})
