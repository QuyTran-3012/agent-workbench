import { describe, expect, it, vi } from "vitest"
import { DependencyNotReadyError, mergeDependencyBranches } from "./dependency-merge"
import type { HostCommandRunner } from "./process"

function runner(handler: (args: string[]) => { exitCode: number; stdout?: string; stderr?: string }) {
  const calls: string[][] = []
  const run = vi.fn(async (_bin: string, args: string[]) => {
    calls.push(args)
    const r = handler(args)
    return { exitCode: r.exitCode, stdout: r.stdout ?? "", stderr: r.stderr ?? "", durationMs: 1, timedOut: false }
  }) as unknown as HostCommandRunner
  return { run, calls }
}

const dep = (over: Partial<{ key: string; branch: string | null; state: string }> = {}) => ({
  key: "TASK-102",
  branch: "ai-office/TASK-102",
  state: "COMPLETED",
  ...over,
})

describe("mergeDependencyBranches", () => {
  it("skips a branch that HEAD already contains", async () => {
    const { run, calls } = runner(() => ({ exitCode: 0 }))
    const res = await mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep()], run })
    expect(res).toEqual({ merged: [], alreadyIncluded: ["TASK-102"] })
    expect(calls.some((a) => a[0] === "merge")).toBe(false)
  })

  it("merges a COMPLETED prerequisite that is not in HEAD yet", async () => {
    const { run, calls } = runner((args) => (args[0] === "merge-base" ? { exitCode: 1 } : { exitCode: 0 }))
    const res = await mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep()], run })
    expect(res.merged).toEqual(["TASK-102"])
    expect(calls.find((a) => a[0] === "merge")).toContain("refs/heads/ai-office/TASK-102")
  })

  it("refuses a prerequisite that is not COMPLETED", async () => {
    const { run } = runner(() => ({ exitCode: 0 }))
    await expect(
      mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep({ state: "RUNNING" })], run })
    ).rejects.toThrow(/TASK-102 chưa COMPLETED/)
  })

  it("refuses a branch outside the ai-office/ prefix or a missing branch", async () => {
    const { run } = runner(() => ({ exitCode: 0 }))
    await expect(
      mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep({ branch: "main" })], run })
    ).rejects.toBeInstanceOf(DependencyNotReadyError)
    await expect(
      mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep({ branch: null })], run })
    ).rejects.toThrow(/không có nhánh hợp lệ/)
    const gone = runner((args) => (args[0] === "rev-parse" ? { exitCode: 1 } : { exitCode: 0 }))
    await expect(
      mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep()], run: gone.run })
    ).rejects.toThrow(/không còn trong repo/)
  })

  it("aborts the merge and names the task on a conflict", async () => {
    const { run, calls } = runner((args) => {
      if (args[0] === "merge-base") return { exitCode: 1 }
      if (args[0] === "merge" && args[1] !== "--abort") return { exitCode: 1, stderr: "CONFLICT (content): a.ts" }
      return { exitCode: 0 }
    })
    await expect(mergeDependencyBranches({ worktreePath: "/wt", dependencies: [dep()], run })).rejects.toThrow(
      /TASK-102.*xung đột/
    )
    expect(calls.some((a) => a[0] === "merge" && a[1] === "--abort")).toBe(true)
  })
})
