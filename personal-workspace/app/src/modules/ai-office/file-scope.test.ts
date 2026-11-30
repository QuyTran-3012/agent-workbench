import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runHostCommand } from "./process"
import { assertFileScope, inspectFileScope, isAllowedFile, normalizeScopePath, scopeDigest, OutsidePlanError, OutsideProjectError } from "./file-scope"

let repo: string
const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, stdio: "pipe" }).toString().trim()
const write = (file: string, content = "changed") => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  fs.writeFileSync(path.join(repo, file), content)
}
const inspect = (extra = {}) => inspectFileScope({ worktreePath: repo, projectDir: "project/", generated: [],
  baseBranch: "main", allowedFiles: ["project/src/"], run: runHostCommand, ...extra })

describe("actual scope diff", () => {
beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-scope-"))
  git("init", "-b", "main")
  git("config", "user.name", "test")
  git("config", "user.email", "test@example.test")
  write("project/old.ts", "old")
  git("add", ".")
  git("commit", "-m", "base")
  git("checkout", "-b", "ai-office/test")
})
afterEach(() => fs.rmSync(repo, { recursive: true, force: true }))

  it.each(["off", "shadow", "on"] as const)("classifies all diff sources and enforces only strict scope (%s)", async (scopeMode) => {
    write("project/precommitted.ts")
    git("add", ".")
    git("commit", "-m", "agent work")
    fs.unlinkSync(path.join(repo, "project/old.ts"))
    write("project/src/added.ts")
    write("other-project/new.ts")
    const report = await inspect({ scopeMode })
    expect(report.deleted).toEqual(["project/old.ts"])
    expect(report.outsidePlan).toEqual(["project/old.ts", "project/precommitted.ts"])
    if (scopeMode === "on") expect(() => assertFileScope(report, ["src/"])).toThrow(OutsideProjectError)
    else expect(() => assertFileScope(report, ["src/"])).not.toThrow()
    fs.unlinkSync(path.join(repo, "other-project/new.ts"))
    const inside = await inspect({ scopeMode })
    if (scopeMode === "on") expect(() => assertFileScope(inside, ["src/"])).toThrow(OutsidePlanError)
    else expect(() => assertFileScope(inside)).not.toThrow()
  })
  it.each(["commit", "index"])("strict does not exempt generated/cache/ignore-pattern files in %s", async (source) => {
    const files = ["project/src/generated/evil.ts", "project/dist/x", "project/.vite/x", "project/marked.ts", "project/manifest.ts", ".vite/root"]
    for (const file of files) write(file, file.endsWith("marked.ts") ? "// @generated" : "output")
    git("add", ".")
    if (source === "commit") git("commit", "-m", "agent output")
    // Restoring working bytes to base must not hide HEAD/index changes.
    for (const file of files) fs.unlinkSync(path.join(repo, file))
    const report = await inspect({ scopeMode: "on", allowedFiles: ["safe.ts"], generated: ["manifest.ts"] })
    expect(report.outsidePlan).toEqual(files.filter((file) => file.startsWith("project/")).sort())
    expect(report.outsideProject).toEqual([".vite/root"])
    expect(report.ignored).toEqual([])
    expect(() => assertFileScope(report, ["src/"])).toThrow(OutsideProjectError)
    const allowed = await inspect({ scopeMode: "on", projectDir: "", allowedFiles: files, generated: ["project/manifest.ts"] })
    expect(() => assertFileScope(allowed, files)).not.toThrow()
  })
  it("strict keeps exemptions for unstaged output while off preserves old reports", async () => {
    write("project/dist/x")
    write("project/marked.ts", "// @generated")
    git("add", ".")
    git("commit", "-m", "output")
    const off = await inspect({ scopeMode: "off" })
    expect(off.outsidePlan).toEqual([])
    write("project/.vite/new")
    const strict = await inspect({ scopeMode: "on", baseCommit: git("rev-parse", "HEAD") })
    expect(strict.outsidePlan).toEqual([])
    write("project/extra.ts")
    expect((await inspect({ scopeMode: "off", allowedFiles: [] })).outsidePlan).toEqual([])
  })
  it("blocks empty strict scope and labels legacy report-only", async () => {
    const strict = await inspect({ scopeMode: "on", allowedFiles: [] })
    expect(() => assertFileScope(strict)).toThrow(/Empty allowedFiles/)
    const legacy = await inspect({ scopeMode: "on", legacyScope: true })
    expect(legacy.enforcement).toBe("legacy-report-only")
    expect(() => assertFileScope(legacy)).not.toThrow()
  })
  it("excludes prerequisites then catches deletes to their files", async () => {
    git("checkout", "-b", "ai-office/dep")
    write("project/dependency.ts", "dep")
    write("other-project/dependency.ts", "dep")
    git("add", ".")
    git("commit", "-m", "prerequisite")
    git("checkout", "ai-office/test")
    git("merge", "--no-edit", "ai-office/dep")
    write("project/src/own.ts")
    const inherited = await inspect({ dependencyBranches: ["ai-office/dep"] })
    expect(inherited.outsidePlan).toEqual([])
    expect(inherited.outsideProject).toEqual(["other-project/dependency.ts"])
    fs.unlinkSync(path.join(repo, "project/dependency.ts"))
    expect((await inspect({ dependencyBranches: ["ai-office/dep"] })).outsidePlan).toEqual(["project/dependency.ts"])
  })
  it("excludes generated and known caches only in the right project", async () => {
    write("project/app/src/generated/prisma/a.ts")
    write("project/app/new-generated.ts")
    write("project/.vitest-cache/a.json")
    write("node_modules/.vite/vitest/results.json")
    const report = await inspect({ scopeMode: "on", generated: ["project/app/new-generated.ts"] })
    expect(report.outsidePlan).toEqual([])
    expect(report.outsideProject).toEqual([])
    write("other-project/app/src/generated/a.ts")
    expect((await inspect()).outsideProject).toEqual(["other-project/app/src/generated/a.ts"])
    expect(git("diff", "--cached", "--name-only")).toBe("")
    expect(fs.existsSync(path.join(repo, "project/.gitignore"))).toBe(false)
  })
})

describe("scope paths", () => {
  it("normalizes prefixes, dot segments, Windows separators and directory boundaries", () => {
    expect(isAllowedFile("project/src/a.ts", [".\\project\\src\\"], "project/")).toBe(true)
    expect(isAllowedFile("project/src/a.ts", ["./src/"], "project/")).toBe(true)
    expect(isAllowedFile("project/src-other/a.ts", ["src/"], "project/")).toBe(false)
    for (const value of ["../a", "C:\\a", "/a", "a/../b", "a\0b", "."]) expect(normalizeScopePath(value)).toBeNull()
    expect(scopeDigest("p", "t", ["src/", "./src/"])).toBe(scopeDigest("p", "t", ["src/"]))
  })
})

describe("scope provenance with injected git output", () => {
  const files = ["project/src/generated/evil.ts", "project/dist/x", "project/.vite/x", "project/manifest.ts", "project/output.log", ".vite/root"]
  it.each(["HEAD", "index"].flatMap((source) => [false, true].map((dependency) => [source, dependency] as const)))("strict rejects exempt classes changed in %s even with restored working bytes (dependency: %s)", async (source, dependency) => {
    const run: typeof runHostCommand = async (_bin, args) => ({
      exitCode: 0, stdout: args.includes("--name-status") && (source === "HEAD" ? args.includes("HEAD") : args.includes("--cached"))
        ? files.map((file) => `A\0${file}\0`).join("")
        : args.includes("refs/heads/ai-office/dependency") && args.includes("--name-only") && (source === "HEAD" ? args.includes("HEAD") : args.includes("--cached"))
          ? files.join("\0") : "", stderr: "", timedOut: false, durationMs: 1,
    })
    const options = { worktreePath: path.join(os.tmpdir(), "aoc-injected-scope"), projectDir: "project/", generated: ["manifest.ts"],
      scopeMode: "on" as const, baseCommit: "a".repeat(40), allowedFiles: ["safe.ts"], dependencyBranches: dependency ? ["ai-office/dependency"] : [], run }
    const report = await inspectFileScope(options)
    expect(report.outsidePlan).toEqual(files.filter((file) => file.startsWith("project/")).sort())
    expect(report.outsideProject).toEqual([".vite/root"])
    expect(report.ignored).toEqual([])
    const allowed = await inspectFileScope({ ...options, projectDir: "", allowedFiles: files })
    expect(() => assertFileScope(allowed, files)).not.toThrow()
    const off = await inspectFileScope({ ...options, scopeMode: "off", allowedFiles: [] })
    expect(off.outsidePlan).toEqual([])
    expect(off.outsideProject).toEqual([])
    if (source === "index") {
      const compatibility = await inspectFileScope({ ...options, scopeMode: "off", allowedFiles: ["project/safe.ts"] })
      // Off keeps the old classifier: generated/dist/log output is exempt; in-project .vite is reported.
      expect(compatibility.outsidePlan).toEqual(["project/.vite/x"])
    }
  })
  it("strict exempts ignorable output present only in the working tree", async () => {
    const run: typeof runHostCommand = async (_bin, args) => ({
      exitCode: 0, stdout: args.includes("--name-status") && !args.includes("HEAD") && !args.includes("--cached")
        ? files.map((file) => `M\0${file}\0`).join("") : "", stderr: "", timedOut: false, durationMs: 1,
    })
    const report = await inspectFileScope({ worktreePath: path.join(os.tmpdir(), "aoc-injected-scope"), projectDir: "project/", generated: ["manifest.ts"],
      scopeMode: "on", baseCommit: "a".repeat(40), allowedFiles: ["safe.ts"], run })
    expect(report.outsidePlan).toEqual([])
    expect(report.outsideProject).toEqual([])
    expect(() => assertFileScope(report, ["safe.ts"])).not.toThrow()
  })
})
