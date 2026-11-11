import { describe, expect, it } from "vitest"
import { parseCliArgs, verifyTargetDatabase } from "./import-prompts"

describe("import-prompts CLI arguments and guards", () => {
  it("fails when --target-db is missing", () => {
    expect(() => parseCliArgs([])).toThrowError("CLI_ARG_ERROR: --target-db is required")
  })

  it("fails when mode is invalid", () => {
    expect(() =>
      parseCliArgs(["--target-db", "personal_workspace", "--mode", "invalid_mode"])
    ).toThrowError("CLI_ARG_ERROR: Invalid mode 'invalid_mode'")
  })

  it("parses valid CLI options correctly", () => {
    const opts = parseCliArgs([
      "--target-db",
      "personal_workspace",
      "--mode",
      "pilot",
      "--sources",
      "meigen,youmind",
      "--pilot-limit",
      "15",
      "--actor-email",
      "admin@personal-workspace.local",
    ])

    expect(opts.targetDb).toBe("personal_workspace")
    expect(opts.mode).toBe("pilot")
    expect(opts.sources).toEqual(["meigen", "youmind"])
    expect(opts.pilotLimit).toBe(15)
    expect(opts.actorEmail).toBe("admin@personal-workspace.local")
  })

  it("guards against target DB mismatch", () => {
    expect(() =>
      verifyTargetDatabase(
        "postgresql://user:pass@localhost:5432/personal_workspace?schema=public",
        "personal_workspace_test"
      )
    ).toThrowError("TARGET_DB_MISMATCH")

    expect(() =>
      verifyTargetDatabase(
        "postgresql://user:pass@localhost:5432/personal_workspace_test?schema=public",
        "personal_workspace_test"
      )
    ).not.toThrow()
  })
})
