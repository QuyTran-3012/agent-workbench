import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  assertNoForbiddenFlags,
  checkPreconditions,
} from "./runner"
import {
  resetTargetStateForTest,
  setDumpEvidence,
  setTestDatabaseMetadata,
  type DatabaseProvisionMetadata,
} from "./target"

describe("Database Operation Runner — Precondition & Safety Gates (TASK-102 Finding 2)", () => {
  const dummyDumpDir = path.join(os.tmpdir(), `mekong-runner-dump-${Date.now()}`)
  const dummyDevDump = path.join(dummyDumpDir, "dev_db.sql")
  const dummyTestDump = path.join(dummyDumpDir, "test_db.sql")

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
    resetTargetStateForTest()
    fs.mkdirSync(dummyDumpDir, { recursive: true })
    fs.writeFileSync(dummyDevDump, "-- PostgreSQL database dump\n")
    fs.writeFileSync(dummyTestDump, "-- PostgreSQL database dump\n")
  })

  afterEach(() => {
    resetTargetStateForTest()
    try {
      if (fs.existsSync(dummyDevDump)) fs.unlinkSync(dummyDevDump)
      if (fs.existsSync(dummyTestDump)) fs.unlinkSync(dummyTestDump)
      if (fs.existsSync(dummyDumpDir)) fs.rmdirSync(dummyDumpDir)
    } catch {}
  })

  it("strictly blocks commands containing reset, drop, or --accept-data-loss", () => {
    expect(() => assertNoForbiddenFlags(["migrate", "reset"])).toThrowError(
      /Các lệnh reset, drop, hoặc accept-data-loss bị nghiêm cấm/
    )
    expect(() => assertNoForbiddenFlags(["--force-reset"])).toThrowError(
      /Các lệnh reset, drop, hoặc accept-data-loss bị nghiêm cấm/
    )
    expect(() => assertNoForbiddenFlags(["drop", "database"])).toThrowError(
      /Các lệnh reset, drop, hoặc accept-data-loss bị nghiêm cấm/
    )
    expect(() => assertNoForbiddenFlags(["--accept-data-loss"])).toThrowError(
      /Các lệnh reset, drop, hoặc accept-data-loss bị nghiêm cấm/
    )
    // Safe arguments pass without false positives on substrings like drop_x or reset_schema
    expect(() => assertNoForbiddenFlags(["--name", "add_field"])).not.toThrow()
    expect(() => assertNoForbiddenFlags(["--name", "drop_x"])).not.toThrow()
    expect(() => assertNoForbiddenFlags(["--name", "reset_schema"])).not.toThrow()
  })

  it("blocks migrate when DATABASE_URL is missing", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      delete process.env.DATABASE_URL
      expect(() => checkPreconditions("migrate")).toThrowError(
        /DATABASE_URL is required for database operations/
      )
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("blocks migrate when dump evidence is missing", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_dev"
      setDumpEvidence(null)

      expect(() => checkPreconditions("migrate")).toThrowError(
        /Chưa có bằng chứng dump database thành công trước thao tác DB/
      )
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("blocks migrate when dump file does not exist on disk", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_dev"
      setDumpEvidence({
        status: "success",
        dumpPath: "/nonexistent/path/dev.sql",
      })

      expect(() => checkPreconditions("migrate")).toThrowError(
        /Tệp dump không tồn tại trên hệ thống tệp/
      )
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("blocks migrate when dump target does not match target database", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_dev"
      setDumpEvidence({
        status: "success",
        dumpPath: dummyDevDump,
        target: {
          host: "localhost",
          port: 5433,
          database: "mekong_test", // Wrong target!
        },
      })

      expect(() => checkPreconditions("migrate")).toThrowError(
        /Dump sai đích/
      )
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("allows migrate and records dump path when dump proof is valid", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_dev"
      setDumpEvidence({
        status: "success",
        dumpPath: dummyDevDump,
        target: {
          host: "localhost",
          port: 5432,
          database: "mekong_dev",
        },
      })

      const result = checkPreconditions("migrate", ["--create-only"])
      expect(result.subcommand).toBe("npx")
      expect(result.args).toEqual([
        "prisma",
        "migrate",
        "dev",
        "--config",
        "prisma.config.ts",
        "--create-only",
      ])
      expect(result.dumpPath).toBe(dummyDevDump)
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("blocks integration when test DB is not configured", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      delete process.env.DATABASE_URL_TEST
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => checkPreconditions("integration")).toThrowError(
        /DB test riêng chưa được cấp/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("blocks integration when test DB points to dev target", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://dev_user:pass@localhost:5432/mekong_dev"
      setTestDatabaseMetadata(sampleMetadata)

      expect(() => checkPreconditions("integration")).toThrowError(
        /Từ chối kết nối: Đích DATABASE_URL_TEST trùng với đích development/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("blocks integration when dump evidence is missing for test DB", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence(null)

      expect(() => checkPreconditions("integration")).toThrowError(
        /Chưa có bằng chứng dump database thành công trước thao tác DB/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("allows integration and prepares vitest subprocess when test DB and dump proof are valid", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence({
        status: "success",
        dumpPath: dummyTestDump,
        target: {
          host: "localhost",
          port: 5433,
          database: "mekong_test",
        },
      })

      const result = checkPreconditions("integration")
      expect(result.subcommand).toBe("npx")
      expect(result.args).toEqual(["vitest", "run", "tests/db/integration.test.ts"])
      expect(result.dumpPath).toBe(dummyTestDump)
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })

  it("blocks dangerous extra arguments starting with --config, --schema, --url, --root, or -c (Finding 2)", () => {
    expect(() => checkPreconditions("migrate", ["--config", "malicious.config.ts"])).toThrowError(
      /Từ chối tham số không hợp lệ/
    )
    expect(() => checkPreconditions("migrate", ["--config=malicious.config.ts"])).toThrowError(
      /Từ chối tham số không hợp lệ/
    )
    expect(() => checkPreconditions("migrate", ["--schema", "other.prisma"])).toThrowError(
      /Từ chối tham số không hợp lệ/
    )
    expect(() => checkPreconditions("migrate", ["--url", "postgresql://bad"])).toThrowError(
      /Từ chối tham số không hợp lệ/
    )
    expect(() => checkPreconditions("migrate", ["--root", "/tmp"])).toThrowError(
      /Từ chối tham số không hợp lệ/
    )
    expect(() => checkPreconditions("migrate", ["-c", "other.ts"])).toThrowError(
      /Từ chối tham số không hợp lệ/
    )
  })

  it("blocks positional arguments for integration command to prevent swapping test files (Finding 2)", () => {
    const originalTestUrl = process.env.DATABASE_URL_TEST
    try {
      process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@localhost:5433/mekong_test"
      setTestDatabaseMetadata(sampleMetadata)
      setDumpEvidence({
        status: "success",
        dumpPath: dummyTestDump,
        target: {
          host: "localhost",
          port: 5433,
          database: "mekong_test",
        },
      })

      expect(() => checkPreconditions("integration", ["tests/db/other.test.ts"])).toThrowError(
        /Từ chối tham số vị trí/
      )
    } finally {
      if (originalTestUrl !== undefined) {
        process.env.DATABASE_URL_TEST = originalTestUrl
      } else {
        delete process.env.DATABASE_URL_TEST
      }
    }
  })
})
