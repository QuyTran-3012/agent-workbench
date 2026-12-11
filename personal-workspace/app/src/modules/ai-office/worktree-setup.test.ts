import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const runNodeScriptMock = vi.fn()
vi.mock("./process", () => ({
  runNodeScript: (...args: unknown[]) => runNodeScriptMock(...args),
}))

import { prepareWorktree } from "./worktree-setup"

const tmpDirs: string[] = []
function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-prep-"))
  tmpDirs.push(dir)
  return dir
}
/** A node_modules installed after the lockfile, as npm leaves it. */
function installed(dir: string) {
  fs.mkdirSync(path.join(dir, "node_modules"), { recursive: true })
  fs.writeFileSync(path.join(dir, "node_modules", ".package-lock.json"), "{}")
}

beforeEach(() => {
  runNodeScriptMock.mockReset().mockResolvedValue({
    exitCode: 0,
    stdout: "",
    stderr: "",
    durationMs: 1,
    timedOut: false,
  })
})

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe("prepareWorktree", () => {
  it("does nothing without a package-lock", async () => {
    const dir = makeTmpDir()
    await expect(prepareWorktree(dir)).resolves.toEqual({ generated: [] })
    expect(runNodeScriptMock).not.toHaveBeenCalled()
  })

  it("skips when node_modules already exists", async () => {
    const dir = makeTmpDir()
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    installed(dir)
    await expect(prepareWorktree(dir)).resolves.toEqual({ generated: [] })
    expect(runNodeScriptMock).not.toHaveBeenCalled()
  })

  it("prepares both project root and app", async () => {
    const dir = makeTmpDir()
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    fs.mkdirSync(path.join(dir, "app"))
    fs.writeFileSync(path.join(dir, "app", "package-lock.json"), "{}")

    await expect(prepareWorktree(dir)).resolves.toEqual({ generated: [] })

    const npmCalls = runNodeScriptMock.mock.calls.filter(
      (c) => Array.isArray(c[1]) && c[1][0] === "ci"
    )
    expect(npmCalls).toHaveLength(2)
    expect(npmCalls.map((c) => (c[2] as { cwd: string }).cwd)).toEqual([
      dir,
      path.join(dir, "app"),
    ])
  })

  it("skips a folder that already has node_modules but still prepares the other", async () => {
    const dir = makeTmpDir()
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    installed(dir)
    fs.mkdirSync(path.join(dir, "app"))
    fs.writeFileSync(path.join(dir, "app", "package-lock.json"), "{}")

    await expect(prepareWorktree(dir)).resolves.toEqual({ generated: [] })

    const npmCalls = runNodeScriptMock.mock.calls.filter(
      (c) => Array.isArray(c[1]) && c[1][0] === "ci"
    )
    expect(npmCalls).toHaveLength(1)
    expect((npmCalls[0][2] as { cwd: string }).cwd).toBe(path.join(dir, "app"))
  })

  it("reinstalls when the lockfile is newer than the last install", async () => {
    const dir = makeTmpDir()
    installed(dir)
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    const old = new Date(Date.now() - 60_000)
    fs.utimesSync(path.join(dir, "node_modules", ".package-lock.json"), old, old)
    await prepareWorktree(dir)
    expect(runNodeScriptMock.mock.calls.filter((c) => (c[1] as string[])[0] === "ci")).toHaveLength(1)
  })

  it("regenerates the Prisma client even when node_modules is up to date", async () => {
    const dir = makeTmpDir()
    fs.mkdirSync(path.join(dir, "prisma"))
    fs.writeFileSync(path.join(dir, "prisma", "schema.prisma"), "")
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    installed(dir)
    const prismaBin = path.join(dir, "node_modules", "prisma", "build", "index.js")
    fs.mkdirSync(path.dirname(prismaBin), { recursive: true })
    fs.writeFileSync(prismaBin, "")
    await prepareWorktree(dir)
    expect(runNodeScriptMock.mock.calls.map((c) => (c[1] as string[])[0])).toEqual(["generate"])
  })

  it("never reinstalls into a symlinked node_modules", async () => {
    const dir = makeTmpDir()
    const shared = makeTmpDir()
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    fs.symlinkSync(shared, path.join(dir, "node_modules"))
    await prepareWorktree(dir)
    expect(runNodeScriptMock).not.toHaveBeenCalled()
  })

  it("reports files created by prisma generate", async () => {
    const dir = makeTmpDir()
    const appDir = path.join(dir, "app")
    fs.mkdirSync(path.join(appDir, "prisma"), { recursive: true })
    fs.writeFileSync(path.join(appDir, "package-lock.json"), "{}")
    fs.writeFileSync(path.join(appDir, "prisma", "schema.prisma"), "")

    runNodeScriptMock.mockImplementation(async (_script: string, args: string[], opts: { cwd: string }) => {
      if (args[0] === "ci") {
        const prismaBin = path.join(opts.cwd, "node_modules", "prisma", "build", "index.js")
        fs.mkdirSync(path.dirname(prismaBin), { recursive: true })
        fs.writeFileSync(prismaBin, "")
      } else if (args[0] === "generate") {
        const genFile = path.join(opts.cwd, "src", "generated", "prisma", "client.ts")
        fs.mkdirSync(path.dirname(genFile), { recursive: true })
        fs.writeFileSync(genFile, "// generated")
      }
      return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
    })

    const result = await prepareWorktree(dir)
    expect(result.generated).toContain("app/src/generated/prisma/client.ts")
    expect(result.generated.some((f) => f.startsWith("node_modules/") || f.includes("/node_modules/"))).toBe(false)
  })
})
