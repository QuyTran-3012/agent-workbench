import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { loadWorktreeTestEnv } from "./target"

describe("loadWorktreeTestEnv", () => {
  const keys = ["DATABASE_URL_TEST", "SHADOW_DATABASE_URL"] as const
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]))

  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) {
        delete process.env[k]
      } else {
        process.env[k] = saved[k]
      }
    }
  })

  it("loads DATABASE_URL_TEST and SHADOW_DATABASE_URL from worktree .env without metadata or dump", () => {
    for (const k of keys) delete process.env[k]
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(
      envFile,
      [
        "DATABASE_URL=postgresql://tester:p@127.0.0.1:5434/mekong_contractors_test",
        "DATABASE_URL_TEST=postgresql://tester:p@127.0.0.1:5434/mekong_contractors_test",
        "SHADOW_DATABASE_URL=postgresql://tester:p@127.0.0.1:5434/mekong_contractors_shadow",
      ].join("\n") + "\n"
    )

    expect(loadWorktreeTestEnv(envFile)).toBe(true)
    expect(process.env.DATABASE_URL_TEST).toBe(
      "postgresql://tester:p@127.0.0.1:5434/mekong_contractors_test"
    )
    expect(process.env.SHADOW_DATABASE_URL).toBe(
      "postgresql://tester:p@127.0.0.1:5434/mekong_contractors_shadow"
    )
  })

  it("loads DATABASE_URL_TEST from worktree .env even when DATABASE_URL is absent", () => {
    for (const k of keys) delete process.env[k]
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(
      envFile,
      "DATABASE_URL_TEST=\"postgresql://tester:p@127.0.0.1:5434/mekong_contractors_test\"\n"
    )

    expect(loadWorktreeTestEnv(envFile)).toBe(true)
    expect(process.env.DATABASE_URL_TEST).toBe(
      "postgresql://tester:p@127.0.0.1:5434/mekong_contractors_test"
    )
  })

  it("does not override existing DATABASE_URL_TEST or SHADOW_DATABASE_URL", () => {
    process.env.DATABASE_URL_TEST = "postgresql://keep:p@127.0.0.1:5434/mekong_contractors_test"
    process.env.SHADOW_DATABASE_URL = "postgresql://keep:p@127.0.0.1:5434/mekong_contractors_shadow"
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-env-"))
    const envFile = path.join(dir, ".env")
    fs.writeFileSync(
      envFile,
      [
        "DATABASE_URL_TEST=postgresql://other:p@127.0.0.1:5434/mekong_contractors_test",
        "SHADOW_DATABASE_URL=postgresql://other:p@127.0.0.1:5434/mekong_contractors_shadow",
      ].join("\n") + "\n"
    )

    expect(loadWorktreeTestEnv(envFile)).toBe(false)
    expect(process.env.DATABASE_URL_TEST).toContain("keep")
    expect(process.env.SHADOW_DATABASE_URL).toContain("keep")
  })

  it("returns false when .env does not exist", () => {
    for (const k of keys) delete process.env[k]
    const missingEnv = path.join(os.tmpdir(), `mekong-missing-${Date.now()}`, ".env")
    expect(loadWorktreeTestEnv(missingEnv)).toBe(false)
  })
})
