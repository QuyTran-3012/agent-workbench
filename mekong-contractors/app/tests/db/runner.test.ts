import { afterEach, describe, expect, it } from "vitest"
import { assertNoForbiddenFlags, checkPreconditions } from "./runner"

describe("Database Operation Runner — Precondition & Safety Gates", () => {
  const savedTestUrl = process.env.DATABASE_URL_TEST
  const savedDevUrl = process.env.DATABASE_URL

  afterEach(() => {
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

  it("blocks reset, drop, and --accept-data-loss when target is missing or not _test/_shadow (e.g. mekong_contractors_dev)", () => {
    for (const target of [undefined, "", "mekong_contractors_dev", "postgres"]) {
      expect(() => assertNoForbiddenFlags(["migrate", "reset"], target)).toThrowError(
        /Các lệnh reset, drop, hoặc accept-data-loss/
      )
      expect(() => assertNoForbiddenFlags(["db", "push", "--force-reset"], target)).toThrowError(
        /Các lệnh reset, drop, hoặc accept-data-loss/
      )
      expect(() => assertNoForbiddenFlags(["drop", "database"], target)).toThrowError(
        /Các lệnh reset, drop, hoặc accept-data-loss/
      )
      expect(() => assertNoForbiddenFlags(["--accept-data-loss"], target)).toThrowError(
        /Các lệnh reset, drop, hoặc accept-data-loss/
      )
    }

    // Safe arguments pass without false positives on substrings like drop_x or reset_schema
    expect(() => assertNoForbiddenFlags(["--name", "add_field"])).not.toThrow()
    expect(() => assertNoForbiddenFlags(["--name", "drop_x"])).not.toThrow()
    expect(() => assertNoForbiddenFlags(["--name", "reset_schema"])).not.toThrow()
  })

  it("allows migrate reset, db push --force-reset, drop, and --accept-data-loss on _test and _shadow databases", () => {
    for (const target of ["mekong_contractors_test", "mekong_contractors_shadow"]) {
      expect(() => assertNoForbiddenFlags(["migrate", "reset"], target)).not.toThrow()
      expect(() => assertNoForbiddenFlags(["db", "push", "--force-reset"], target)).not.toThrow()
      expect(() => assertNoForbiddenFlags(["drop", "database"], target)).not.toThrow()
      expect(() => assertNoForbiddenFlags(["--accept-data-loss"], target)).not.toThrow()
    }
  })

  it("blocks migrate, deploy, status, and integration when DATABASE_URL_TEST is missing", () => {
    delete process.env.DATABASE_URL_TEST
    process.env.DATABASE_URL = "postgresql://dev_user:secret@localhost:5432/mekong_contractors_dev"

    for (const cmd of ["migrate", "deploy", "status", "integration"]) {
      expect(() => checkPreconditions(cmd)).toThrowError(
        /DB test riêng chưa được cấp/
      )
    }
  })

  it("blocks runner commands when DATABASE_URL_TEST points to mekong_contractors_dev or another non-test DB", () => {
    process.env.DATABASE_URL_TEST = "postgresql://dev_user:pass@localhost:5432/mekong_contractors_dev"

    for (const cmd of ["migrate", "deploy", "status", "integration"]) {
      expect(() => checkPreconditions(cmd)).toThrowError(
        /Tên cơ sở dữ liệu test.*không hợp lệ.*mekong_contractors_test/
      )
    }
  })

  it("allows migrate, deploy, and status using DATABASE_URL_TEST without metadata or dump", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://test_user:secret@localhost:5434/mekong_contractors_test"

    const migrateResult = checkPreconditions("migrate", ["--create-only"])
    expect(migrateResult.subcommand).toBe("npx")
    expect(migrateResult.args).toEqual([
      "prisma",
      "migrate",
      "dev",
      "--config",
      "prisma.config.ts",
      "--create-only",
    ])
    expect(migrateResult.targetDatabase).toBe("mekong_contractors_test")

    const deployResult = checkPreconditions("deploy")
    expect(deployResult.args).toEqual([
      "prisma",
      "migrate",
      "deploy",
      "--config",
      "prisma.config.ts",
    ])

    const statusResult = checkPreconditions("status")
    expect(statusResult.args).toEqual([
      "prisma",
      "migrate",
      "status",
      "--config",
      "prisma.config.ts",
    ])

    expect(() => checkPreconditions("migrate", ["--accept-data-loss"])).not.toThrow()
  })

  it("allows integration and prepares vitest subprocess using DATABASE_URL_TEST without metadata or dump", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://test_user:pass@localhost:5434/mekong_contractors_test"

    const result = checkPreconditions("integration")
    expect(result.subcommand).toBe("npx")
    expect(result.args).toEqual(["vitest", "run", "tests/db/integration.test.ts"])
    expect(result.targetDatabase).toBe("mekong_contractors_test")
  })

  it("blocks dangerous extra arguments starting with --config, --schema, --url, --root, or -c without leaking URLs", () => {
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

    let capturedMessage = ""
    try {
      checkPreconditions("migrate", ["--url=postgresql://u:top_secret_pw@localhost:5434/db"])
    } catch (err) {
      capturedMessage = (err as Error).message
    }
    expect(capturedMessage).toMatch(/Từ chối tham số không hợp lệ/)
    expect(capturedMessage).not.toContain("top_secret_pw")
    expect(capturedMessage).not.toContain("postgresql://")
  })

  it("blocks positional arguments for integration command to prevent swapping test files", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://test_user:pass@localhost:5434/mekong_contractors_test"

    expect(() => checkPreconditions("integration", ["tests/db/other.test.ts"])).toThrowError(
      /Từ chối tham số vị trí/
    )
  })
})
