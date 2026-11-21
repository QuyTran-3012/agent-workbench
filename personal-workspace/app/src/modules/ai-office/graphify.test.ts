import { describe, it, expect, vi } from "vitest"
import path from "node:path"
import {
  detectGraph,
  graphPromptLines,
  isGraphStage,
  isCommitMatch,
  updateGraphBeforePlanning,
  GRAPH_ENABLED_STAGES,
  type GraphFs,
  type GraphInfo,
} from "./graphify"
import type { PrismaClient } from "@/generated/prisma/client"

describe("graphify module", () => {
  describe("detectGraph", () => {
    it("returns available: false if mainRepoDir is empty", () => {
      expect(detectGraph("")).toEqual({ available: false })
      expect(detectGraph(null as unknown as string)).toEqual({ available: false })
    })

    it("returns available: false if graph.json is missing", () => {
      const fsMock: GraphFs = {
        existsSync: (p: string) => !p.endsWith("graph.json"),
        readFileSync: () => "",
      }
      const res = detectGraph("/repo", fsMock)
      expect(res.available).toBe(false)
    })

    it("returns available: false if tools/graphify.ps1 is missing", () => {
      const fsMock: GraphFs = {
        existsSync: (p: string) => !p.includes("graphify.ps1"),
        readFileSync: () => "",
      }
      const res = detectGraph("/repo", fsMock, "win32")
      expect(res.available).toBe(false)
    })

    it("uses tools/graphify.sh and bash outside Windows", () => {
      const fsMock: GraphFs = { existsSync: () => true, readFileSync: () => "" }
      const res = detectGraph("/repo", fsMock, "linux")
      expect(res.wrapperPath).toBe(path.join("/repo", "tools", "graphify.sh"))
      expect(graphPromptLines(res)[0]).toBe(
        `Before reading source files, run: bash ${res.wrapperPath} query "<question>"`
      )
    })

    it("returns available: true with commit: undefined when GRAPH_REPORT.md is missing", () => {
      const fsMock: GraphFs = {
        existsSync: (p: string) => !p.endsWith("GRAPH_REPORT.md"),
        readFileSync: () => "",
      }
      const res = detectGraph("/repo", fsMock, "win32")
      expect(res.available).toBe(true)
      expect(res.wrapperPath).toBe(path.join("/repo", "tools", "graphify.ps1"))
      expect(res.commit).toBeUndefined()
    })

    it("returns available: true and parses commit from GRAPH_REPORT.md", () => {
      const reportContent = `# Graph Report\n\n## Graph Freshness\n- Built from commit: \`529f455a\`\n`
      const fsMock: GraphFs = {
        existsSync: () => true,
        readFileSync: () => reportContent,
      }
      const res = detectGraph("/repo", fsMock, "win32")
      expect(res.available).toBe(true)
      expect(res.wrapperPath).toBe(path.join("/repo", "tools", "graphify.ps1"))
      expect(res.commit).toBe("529f455a")
    })

    it("parses unquoted commit and full sha from GRAPH_REPORT.md", () => {
      const reportContent = `- Built from commit 1a2b3c4d5e6f\n`
      const fsMock: GraphFs = {
        existsSync: () => true,
        readFileSync: () => reportContent,
      }
      const res = detectGraph("/repo", fsMock)
      expect(res.commit).toBe("1a2b3c4d5e6f")
    })
  })

  describe("graphPromptLines", () => {
    it("returns empty array when graph is unavailable", () => {
      expect(graphPromptLines({ available: false })).toEqual([])
      expect(graphPromptLines({ available: false, wrapperPath: "/repo/tools/graphify.ps1" })).toEqual([])
      expect(graphPromptLines({ available: true, wrapperPath: undefined })).toEqual([])
    })

    it("returns prompt lines with wrapperPath and commit when available", () => {
      const wrapperPath = "/repo/tools/graphify.ps1"
      const info: GraphInfo = { available: true, wrapperPath, commit: "529f455a" }
      const lines = graphPromptLines(info)

      expect(lines).toEqual([
        `Before reading source files, run: powershell -NoProfile -File ${wrapperPath} query "<question>"`,
        `(also: path "<A>" "<B>", explain "<concept>"). Graph built from commit 529f455a; it is a map only, read the real file before editing. Never run graphify update.`,
      ])
    })

    it("uses 'unknown' as sha when commit is undefined", () => {
      const wrapperPath = "/repo/tools/graphify.ps1"
      const info: GraphInfo = { available: true, wrapperPath, commit: undefined }
      const lines = graphPromptLines(info)

      expect(lines[1]).toContain("Graph built from commit unknown;")
    })
  })

  describe("isGraphStage and stages coverage", () => {
    const includedStages = ["requirements", "architecture", "planning", "implementation", "final-review"]
    const excludedStages = ["ui-design", "design-validation", "verification", "security", "git", "ux-research", "wireframe", "design-system"]

    it("includes only the 5 listed stages", () => {
      expect(Array.from(GRAPH_ENABLED_STAGES).sort()).toEqual(includedStages.sort())
    })

    for (const st of includedStages) {
      it(`returns true for ${st}`, () => {
        expect(isGraphStage(st)).toBe(true)
      })
    }

    for (const st of excludedStages) {
      it(`returns false for ${st}`, () => {
        expect(isGraphStage(st)).toBe(false)
      })
    }
  })

  describe("isCommitMatch", () => {
    it("matches exact commits", () => {
      expect(isCommitMatch("529f455a", "529f455a")).toBe(true)
    })

    it("matches short report sha against full git HEAD sha", () => {
      expect(isCommitMatch("529f455a", "529f455a9b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e")).toBe(true)
      expect(isCommitMatch("529F455A", "529f455a9b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e")).toBe(true)
    })

    it("returns false on mismatch or missing inputs", () => {
      expect(isCommitMatch("529f455a", "abcdef123456")).toBe(false)
      expect(isCommitMatch(undefined, "529f455a")).toBe(false)
      expect(isCommitMatch("529f455a", undefined)).toBe(false)
    })
  })

  describe("updateGraphBeforePlanning", () => {
    const defaultInfo: GraphInfo = {
      available: true,
      commit: "529f455a",
      wrapperPath: path.join("/repo", "tools", "graphify.ps1"),
    }

    it("skips update when graph is unavailable", async () => {
      const runProcess = vi.fn()
      const res = await updateGraphBeforePlanning({
        mainRepoDir: "/repo",
        info: { available: false },
        runProcess,
      })
      expect(res.available).toBe(false)
      expect(runProcess).not.toHaveBeenCalled()
    })

    it("skips update when report commit matches git rev-parse HEAD", async () => {
      const runGit = vi.fn().mockResolvedValue({
        exitCode: 0,
        stdout: "529f455a9b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e",
        stderr: "",
      })
      const runProcess = vi.fn()

      const res = await updateGraphBeforePlanning({
        mainRepoDir: "/repo",
        info: defaultInfo,
        run: runGit,
        runProcess,
      })

      expect(runGit).toHaveBeenCalledWith("git", ["rev-parse", "HEAD"], expect.anything())
      expect(runProcess).not.toHaveBeenCalled()
      expect(res).toBe(defaultInfo)
    })

    it("runs update when commit differs", async () => {
      const runGit = vi.fn().mockResolvedValue({
        exitCode: 0,
        stdout: "newcommit1234567890",
        stderr: "",
      })
      const runProcess = vi.fn().mockResolvedValue({
        exitCode: 0,
        stdout: "update completed",
        stderr: "",
      })

      const fsMock: GraphFs = {
        existsSync: () => true,
        // Report shows the old commit until the update process has run.
        readFileSync: () =>
          runProcess.mock.calls.length ? "- Built from commit: `newcommit123`\n" : "- Built from commit: `oldcommit`\n",
      }

      const res = await updateGraphBeforePlanning({
        mainRepoDir: "/repo",
        info: defaultInfo,
        run: runGit,
        runProcess,
        fsDeps: fsMock,
      })

      expect(runProcess).toHaveBeenCalledWith(
        expect.objectContaining({
          command: "powershell",
          args: ["-NoProfile", "-File", defaultInfo.wrapperPath, "update", "."],
          cwd: path.dirname(path.dirname(defaultInfo.wrapperPath!)),
        })
      )
      expect(res.commit).toBe("newcommit123")
    })

    it("emits warning on update failure and continues without throwing", async () => {
      const runGit = vi.fn().mockResolvedValue({
        exitCode: 0,
        stdout: "newcommit1234567890",
        stderr: "",
      })
      const runProcess = vi.fn().mockResolvedValue({
        exitCode: 1,
        stdout: "",
        stderr: "Python missing or execution failed",
      })
      const emitWarning = vi.fn().mockResolvedValue(undefined)

      const res = await updateGraphBeforePlanning({
        mainRepoDir: "/repo",
        info: defaultInfo,
        run: runGit,
        runProcess,
        emitWarning,
      })

      expect(emitWarning).toHaveBeenCalledWith(expect.stringContaining("Python missing"))
      expect(res).toBe(defaultInfo)
    })

    it("uses Postgres advisory lock via db client when available", async () => {
      const runGit = vi.fn().mockResolvedValue({
        exitCode: 0,
        stdout: "diffcommit",
        stderr: "",
      })
      const runProcess = vi.fn().mockResolvedValue({
        exitCode: 0,
        stdout: "ok",
        stderr: "",
      })

      const executeRaw = vi.fn().mockResolvedValue(1)
      const db = {
        $transaction: vi.fn(async (cb: (tx: unknown) => unknown) => {
          return cb({ $executeRaw: executeRaw })
        }),
        $executeRaw: executeRaw,
      } as unknown as PrismaClient

      await updateGraphBeforePlanning({
        mainRepoDir: "/repo",
        info: defaultInfo,
        db,
        run: runGit,
        runProcess,
      })

      expect(db.$transaction).toHaveBeenCalled()
      expect(executeRaw).toHaveBeenCalled()
      expect(runProcess).toHaveBeenCalled()
    })
  })
})
