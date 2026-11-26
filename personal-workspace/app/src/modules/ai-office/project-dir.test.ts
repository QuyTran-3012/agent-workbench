import { describe, expect, it } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { HostCommandRunner } from "./process"
import { projectPathIn, resolveProjectDir } from "./project-dir"

function fakeRun(result: { exitCode: number; stdout: string; stderr?: string }): HostCommandRunner {
  return async () => ({
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr ?? "",
    durationMs: 1,
    timedOut: false,
  })
}

describe("resolveProjectDir", () => {
  it("resolves subfolder prefix", async () => {
    const dir = await resolveProjectDir("/repo/mekong-contractors", fakeRun({ exitCode: 0, stdout: "mekong-contractors/\n" }))
    expect(dir).toBe("mekong-contractors/")
  })

  it("resolves empty prefix to worktree root", async () => {
    const wt = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-pdir-"))
    try {
      const dir = await resolveProjectDir("/repo", fakeRun({ exitCode: 0, stdout: "\n" }))
      expect(dir).toBe("")
      expect(await projectPathIn(wt, dir)).toBe(wt)
    } finally {
      fs.rmSync(wt, { recursive: true, force: true })
    }
  })

  it("throws on non-git repoRoot", async () => {
    await expect(
      resolveProjectDir("/missing-repo", fakeRun({ exitCode: 128, stdout: "", stderr: "fatal: not a git repository" }))
    ).rejects.toThrow(/repo_root không tồn tại/)
  })
})
