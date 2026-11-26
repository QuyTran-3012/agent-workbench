import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { loadLocalTestDbConfig, loadWorktreeTestEnv, requireDatabaseDump, resetTargetStateForTest } from "./target"

describe("loadLocalTestDbConfig (TASK-102)", () => {
  const keys = ["DATABASE_URL_TEST", "DATABASE_PROVISION_METADATA", "DATABASE_DUMP_PATH"]
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  afterEach(() => {
    for (const k of keys) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])
  })

  const homeWith = (config: object) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-home-"))
    fs.mkdirSync(path.join(home, ".config", "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(home, ".config", "mekong-contractors", "test-db.json"), JSON.stringify(config))
    return home
  }

  it("fills missing variables and stringifies objects", () => {
    for (const k of keys) delete process.env[k]
    const home = homeWith({ DATABASE_URL_TEST: "postgresql://u:p@127.0.0.1:5433/t", DATABASE_PROVISION_METADATA: { confirmed: true } })
    expect(loadLocalTestDbConfig(home)).toEqual(["DATABASE_URL_TEST", "DATABASE_PROVISION_METADATA"])
    expect(JSON.parse(process.env.DATABASE_PROVISION_METADATA!)).toEqual({ confirmed: true })
  })

  it("never overrides a variable that is already set", () => {
    process.env.DATABASE_URL_TEST = "postgresql://keep@127.0.0.1:5433/keep"
    const home = homeWith({ DATABASE_URL_TEST: "postgresql://other@127.0.0.1:5433/other" })
    expect(loadLocalTestDbConfig(home)).toEqual([])
    expect(process.env.DATABASE_URL_TEST).toContain("keep")
  })

  it("returns nothing when the file does not exist", () => {
    expect(loadLocalTestDbConfig(fs.mkdtempSync(path.join(os.tmpdir(), "mekong-empty-")))).toEqual([])
  })

  it("loads DATABASE_URL_TEST and synthesizes metadata from worktree .env", () => {
    const originalMeta = process.env.DATABASE_PROVISION_METADATA
    try {
      for (const k of keys) delete process.env[k]
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
      const envFile = path.join(dir, ".env")
      fs.writeFileSync(
        envFile,
        "DATABASE_URL=postgresql://dev_u:p@127.0.0.1:5434/my_app_dev\nDATABASE_URL_TEST=postgresql://test_u:p@127.0.0.1:5434/my_app_test\n"
      )
      expect(loadWorktreeTestEnv(envFile)).toBe(true)
      expect(process.env.DATABASE_URL_TEST).toBe("postgresql://test_u:p@127.0.0.1:5434/my_app_test")
      const meta = JSON.parse(process.env.DATABASE_PROVISION_METADATA!)
      expect(meta.confirmed).toBe(true)
      expect(meta.testTarget.database).toBe("my_app_test")
      expect(meta.devTarget.database).toBe("my_app_dev")
      expect(meta.devTarget.role).toBe("dev_u")
    } finally {
      if (originalMeta === undefined) delete process.env.DATABASE_PROVISION_METADATA
      else process.env.DATABASE_PROVISION_METADATA = originalMeta
    }
  })

  it("throws when worktree .env has the same host, port and database in both URLs for a non-test DATABASE_URL", () => {
    for (const k of keys) delete process.env[k]
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(
      envFile,
      "DATABASE_URL=postgresql://dev_u:p@127.0.0.1:5434/my_app_dev\nDATABASE_URL_TEST=postgresql://test_u:p@localhost:5434/my_app_dev\n"
    )
    expect(() => loadWorktreeTestEnv(envFile)).toThrow()
  })

  it("allows worktree .env when both DATABASE_URL and DATABASE_URL_TEST point to *_test and synthesizes isolated devTarget", () => {
    const originalMeta = process.env.DATABASE_PROVISION_METADATA
    try {
      for (const k of keys) delete process.env[k]
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
      const envFile = path.join(dir, ".env")
      fs.writeFileSync(
        envFile,
        "DATABASE_URL=postgresql://tester:p@127.0.0.1:5434/my_app_test\nDATABASE_URL_TEST=postgresql://tester:p@127.0.0.1:5434/my_app_test\n"
      )
      expect(loadWorktreeTestEnv(envFile)).toBe(true)
      const meta = JSON.parse(process.env.DATABASE_PROVISION_METADATA!)
      expect(meta.confirmed).toBe(true)
      expect(meta.testTarget.database).toBe("my_app_test")
      expect(meta.devTarget.database).toBe("my_app_dev")
      expect(meta.devTarget.role).toBe("tester_dev_isolated")
    } finally {
      if (originalMeta === undefined) delete process.env.DATABASE_PROVISION_METADATA
      else process.env.DATABASE_PROVISION_METADATA = originalMeta
    }
  })

  it("throws when worktree .env has the same role in both URLs", () => {
    for (const k of keys) delete process.env[k]
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(
      envFile,
      "DATABASE_URL=postgresql://same_u:p@127.0.0.1:5434/my_app_dev\nDATABASE_URL_TEST=postgresql://same_u:p@127.0.0.1:5434/my_app_test\n"
    )
    expect(() => loadWorktreeTestEnv(envFile)).toThrow()
  })

  it("throws when DATABASE_URL is missing from worktree .env", () => {
    for (const k of keys) delete process.env[k]
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(envFile, "DATABASE_URL_TEST=postgresql://test_u:p@127.0.0.1:5434/my_app_test\n")
    expect(() => loadWorktreeTestEnv(envFile)).toThrow()
  })

  it("rejects a non-empty dump file without pg_dump header", () => {
    resetTargetStateForTest()
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-dump-invalid-"))
    const fakeDump = path.join(dir, "my_app_test.sql")
    fs.writeFileSync(fakeDump, "x")
    process.env.DATABASE_DUMP_PATH = fakeDump
    expect(() => requireDatabaseDump("postgresql://test_u:p@127.0.0.1:5434/my_app_test")).toThrow(
      /PostgreSQL database dump/
    )
  })

  it("does not override existing DATABASE_URL_TEST when loading worktree .env", () => {
    process.env.DATABASE_URL_TEST = "postgresql://keep@127.0.0.1:5434/keep_test"
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(envFile, "DATABASE_URL_TEST=postgresql://other@127.0.0.1:5434/other_test\n")
    expect(loadWorktreeTestEnv(envFile)).toBe(false)
    expect(process.env.DATABASE_URL_TEST).toContain("keep_test")
  })
})
