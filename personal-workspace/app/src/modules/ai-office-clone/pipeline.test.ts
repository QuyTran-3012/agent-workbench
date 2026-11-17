import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"

vi.mock("@/server/db", () => ({ prisma: {} }))
vi.mock("./events", () => ({ recordEvent: vi.fn() }))
vi.mock("./audit", () => ({ recordAuditLog: vi.fn().mockResolvedValue({}) }))
vi.mock("./process", async (orig) => {
  const actual = await orig<typeof import("./process")>()
  return { ...actual, killOwnedProcessTree: vi.fn(actual.killOwnedProcessTree) }
})

import { recordEvent } from "./events"
import { killOwnedProcessTree } from "./process"
import { createFakeStageRunner, DEFAULT_FAKE_SCRIPT, fakeHandoffStep, type FakeStageStep } from "./adapters/fake"
import { createRealStageRunner } from "./adapters/real-runner"
import type { StageRunner } from "./adapters/types"
import { runTaskPipeline, RESUME_MODE, type PipelineDeps } from "./pipeline"

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

/** Minimal in-memory Prisma stand-in with transaction rollback. */
function makeDb() {
  let state = {
    tasks: [{ id: "t1", projectId: "p1", planId: "plan1", key: "TASK-1", title: "T", state: "QUEUED", version: 1, branch: null, worktreePath: null }] as Row[],
    taskRuns: [{ id: "r1", taskId: "t1", attempt: 1, status: "pending", profileSnapshot: { profiles: [] } }] as Row[],
    agentRuns: [] as Row[],
    handoffs: [] as Row[],
    artifacts: [] as Row[],
  }
  let seq = 0
  const match = (row: Row, where: Row) =>
    Object.entries(where).every(([k, v]) => (v && typeof v === "object" && "notIn" in v ? !v.notIn.includes(row[k]) : row[k] === v))
  const one = (rows: Row[], where: Row) => rows.find((r) => match(r, where)) ?? null
  const must = (rows: Row[], where: Row) => {
    const r = one(rows, where)
    if (!r) throw new Error("not found")
    return r
  }
  const apply = (row: Row, data: Row) => {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "increment" in v) row[k] += v.increment
      else row[k] = v
    }
    return row
  }
  const db: Row = {
    aiOfficeCloneTask: {
      findUnique: async ({ where }: Row) => one(state.tasks, where),
      findUniqueOrThrow: async ({ where }: Row) => ({ ...must(state.tasks, where) }),
      updateMany: async ({ where, data }: Row) => {
        const r = one(state.tasks, where)
        if (!r) return { count: 0 }
        apply(r, data)
        return { count: 1 }
      },
      update: async ({ where, data }: Row) => apply(must(state.tasks, where), data),
    },
    aiOfficeCloneTaskRun: {
      findUniqueOrThrow: async ({ where }: Row) => ({ ...must(state.taskRuns, where) }),
      update: async ({ where, data }: Row) => apply(must(state.taskRuns, where), data),
    },
    aiOfficeCloneProject: {
      findUniqueOrThrow: async () => ({ id: "p1", key: "proj", repoRoot: "/repo", defaultBranch: "main", protectedBranches: ["main"] }),
    },
    aiOfficeCloneAgentProfile: { findMany: async () => [] },
    aiOfficeCloneAgentRun: {
      create: async ({ data }: Row) => {
        const row = { id: `ar-${++seq}`, seq, pid: null, ...data }
        state.agentRuns.push(row)
        return { ...row }
      },
      update: async ({ where, data }: Row) => apply(must(state.agentRuns, where), data),
      findUnique: async ({ where }: Row) => one(state.agentRuns, where),
      findFirst: async ({ where }: Row) => [...state.agentRuns].filter((r) => match(r, where)).sort((a, b) => b.seq - a.seq)[0] ?? null,
      count: async ({ where }: Row) => state.agentRuns.filter((r) => match(r, where)).length,
    },
    aiOfficeCloneHandoff: {
      create: async ({ data }: Row) => {
        state.handoffs.push({ id: `h-${++seq}`, ...data })
        return { id: `h-${seq}` }
      },
    },
    aiOfficeCloneArtifact: { create: async ({ data }: Row) => void state.artifacts.push(data) },
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
      const snap = structuredClone(state)
      try {
        return await cb(db)
      } catch (e) {
        state = snap
        throw e
      }
    },
  }
  return {
    db: db as unknown as PrismaClient,
    get: () => state,
    setTaskState: (s: string) => {
      const t = state.tasks[0]
      t.state = s
      t.version += 1
    },
  }
}

let tmp: string
let events: Row[]
const commit = vi.fn()

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-pipe-"))
  events = []
  vi.mocked(recordEvent).mockImplementation(async (_tx, p) => {
    events.push(p)
    return {} as never
  })
  commit.mockReset().mockResolvedValue({ sha: "abc123" })
  vi.mocked(killOwnedProcessTree).mockClear()
})
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

const deps = (extra: PipelineDeps = {}): PipelineDeps => ({
  ensureWorktree: async () => ({ path: path.join(tmp, "wt"), branch: "ai-office-clone/TASK-1", created: true }),
  commit,
  heartbeatMs: 10,
  ...extra,
})
const go = (h: ReturnType<typeof makeDb>, runner: StageRunner, extra?: PipelineDeps) =>
  runTaskPipeline(
    h.db,
    { taskRunId: "r1", runner, artifactsRoot: path.join(tmp, "art"), worktreesRoot: path.join(tmp, "wts"), signal: new AbortController().signal },
    deps(extra)
  )
const stagesRun = (h: ReturnType<typeof makeDb>) => h.get().agentRuns.map((r) => r.stage)
const script = (over: Record<string, FakeStageStep[]>) => ({ ...DEFAULT_FAKE_SCRIPT, ...over })
const failingTests = fakeHandoffStep({ "test-report.json": '{"passed":1,"failed":2}' })
const changes = fakeHandoffStep({ "final-review.md": "Verdict: changes" })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe("runTaskPipeline", () => {
  it("fake chain reaches COMPLETED with 5 accepted handoffs in stage order", async () => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h)).toEqual(["implementation", "verification", "security", "git", "final-review"])
    expect(h.get().handoffs.map((x) => x.status)).toEqual(Array(5).fill("accepted"))
    expect(h.get().artifacts.some((a) => a.path.endsWith("git-receipt.json"))).toBe(true)
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ branch: "ai-office-clone/TASK-1" }))
    expect(h.get().taskRuns[0].status).toBe("succeeded")
    const moves = events.filter((e) => e.type === "task.state_changed").map((e) => e.payload.to)
    expect(moves).toEqual(["RUNNING", "VERIFYING", "REVIEWING", "COMPLETED"])
    const started = events.filter((e) => e.type === "run.started")
    expect(started[0].payload).toMatchObject({ stage: "implementation", role: "developer", cli: "claude" })
    expect(started[0].payload.agentRunId).toBeTruthy()
  })

  it("failing verification loops back at most 3 times then FAILED(test_fail)", async () => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(script({ verification: [failingTests] })))
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(4)
    expect(stagesRun(h).filter((s) => s === "verification")).toHaveLength(4)
    expect(events.filter((e) => e.type === "test.failed")).toHaveLength(3)
    expect(events.find((e) => e.type === "task.failed")?.payload.errorKind).toBe("test_fail")
  })

  it("passes the test report to the next implementation as a bug report", async () => {
    const h = makeDb()
    const seen: string[] = []
    const inner = createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]] }))
    const res = await go(h, async (req) => {
      if (req.stage === "implementation") seen.push(fs.readFileSync(req.promptFile, "utf8"))
      return inner(req)
    })
    expect(res.finalState).toBe("COMPLETED")
    expect(seen[0]).not.toContain("Bug report")
    expect(seen[1]).toContain('"failed":2')
  })

  it("final-review changes count toward the same 3-cycle budget", async () => {
    const h = makeDb()
    const res = await go(
      h,
      createFakeStageRunner(script({ verification: [failingTests, DEFAULT_FAKE_SCRIPT.verification[0]], "final-review": [changes] }))
    )
    expect(res.finalState).toBe("FAILED")
    // 1 verification loop + 2 review loops use the 3 cycles: 4 implementation runs in total
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(4)
    expect(stagesRun(h).filter((s) => s === "final-review")).toHaveLength(3)
    const moves = events.filter((e) => e.type === "task.state_changed").map((e) => `${e.payload.from}>${e.payload.to}`)
    expect(moves).toContain("REVIEWING>RUNNING")
    expect(moves.at(-1)).toBe("REVIEWING>FAILED")
  })

  it("a rejected handoff never advances state", async () => {
    const h = makeDb()
    const bad: FakeStageStep = {
      exitCode: 0,
      writeFiles: { "implementation.md": "x", "changed-files.json": "[]" },
      handoff: {
        fromRole: "developer",
        toRole: "qa",
        claimedChecks: {},
        artifacts: [
          { path: "implementation.md", type: "md", sha256: "0".repeat(64) },
          { path: "changed-files.json", type: "json", sha256: "0".repeat(64) },
        ],
      },
    }
    const res = await go(h, createFakeStageRunner(script({ implementation: [bad] })))
    expect(res.finalState).toBe("FAILED")
    expect(stagesRun(h)).toEqual(["implementation"])
    expect(h.get().handoffs.map((x) => x.status)).toEqual(["rejected"])
    expect(h.get().agentRuns[0]).toMatchObject({ status: "failed" })
  })

  it("pipeline is idempotent when the same job is delivered twice", async () => {
    const h = makeDb()
    const inner = createFakeStageRunner(DEFAULT_FAKE_SCRIPT)
    const spy = vi.fn(inner)
    await go(h, spy)
    const again = await go(h, spy)
    expect(again.finalState).toBe("COMPLETED")
    expect(spy).toHaveBeenCalledTimes(5)
  })

  it("cancel during implementation kills the tree and ends CANCELLED", async () => {
    const h = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 400 }
    const p = go(h, createFakeStageRunner(script({ implementation: [slow] })))
    await wait(60)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCELLED")
    expect(killOwnedProcessTree).toHaveBeenCalledWith(expect.anything(), "ar-1")
    expect(stagesRun(h)).toEqual(["implementation"])
    expect(h.get().agentRuns[0].status).toBe("cancelled")
    expect(h.get().taskRuns[0].status).toBe("cancelled")
  })

  it("does not report CANCELLED when the process could not be killed", async () => {
    const h = makeDb()
    vi.mocked(killOwnedProcessTree).mockResolvedValueOnce("kill_failed")
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 400 }
    const p = go(h, createFakeStageRunner(script({ implementation: [slow] })))
    await wait(60)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCEL_REQUESTED")
    expect(h.get().tasks[0].state).toBe("CANCEL_REQUESTED")
    expect(h.get().agentRuns[0].status).toBe("running")
  })

  it("pause ends PAUSED and resume restarts the interrupted stage", async () => {
    expect(RESUME_MODE).toBe("restart-stage")
    const h = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 400 }
    const runner = createFakeStageRunner(script({ implementation: [slow, DEFAULT_FAKE_SCRIPT.implementation[0]] }))
    const p = go(h, runner)
    await wait(60)
    h.setTaskState("PAUSE_REQUESTED")
    expect((await p).finalState).toBe("PAUSED")
    expect(h.get().agentRuns[0].status).toBe("paused")

    h.setTaskState("QUEUED") // resume
    const res = await go(h, runner)
    expect(res.finalState).toBe("COMPLETED")
    expect(stagesRun(h).filter((s) => s === "implementation")).toHaveLength(2)
    expect(h.get().agentRuns[0].status).toBe("paused")
  })

  it("re-validates skills before a stage and fails the task as blocked", async () => {
    const h = makeDb()
    const validateSkills = vi.fn().mockResolvedValue({ ok: false, issues: [{ skill: "ghost", code: "hash_mismatch" }] })
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT), { validateSkills })
    expect(res.finalState).toBe("FAILED")
    expect(validateSkills).toHaveBeenCalledWith(expect.objectContaining({ stage: "implementation", cli: "claude" }))
    expect(h.get().agentRuns).toHaveLength(0)
    expect(events.find((e) => e.type === "task.failed")?.payload).toMatchObject({ errorKind: "blocked" })
  })

  it("real runner marks FAILED with errorKind blocked, no spawn", async () => {
    const h = makeDb()
    const res = await go(h, createRealStageRunner())
    expect(res.finalState).toBe("FAILED")
    expect(h.get().agentRuns).toHaveLength(1)
    expect(h.get().agentRuns[0]).toMatchObject({ status: "failed", errorKind: "blocked", pid: null })
    expect(events.find((e) => e.type === "run.failed")?.payload).toMatchObject({ errorKind: "blocked", stage: "implementation" })
  })

  it("fails the task as blocked when the commit hits a protected branch", async () => {
    const h = makeDb()
    const { ProtectedBranchError } = await import("./git-policy")
    commit.mockRejectedValue(new ProtectedBranchError("main"))
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("FAILED")
    expect(events.find((e) => e.type === "task.failed")?.payload.errorKind).toBe("blocked")
    expect(stagesRun(h)).not.toContain("final-review")
  })

  it("pause then resume does not burn a fix cycle", async () => {
    const h = makeDb()
    const slow = { ...DEFAULT_FAKE_SCRIPT.implementation[0], delayMs: 300 }
    const runner = createFakeStageRunner(script({ implementation: [slow, DEFAULT_FAKE_SCRIPT.implementation[0]], verification: [failingTests] }))
    const p = go(h, runner)
    await wait(60)
    h.setTaskState("PAUSE_REQUESTED")
    expect((await p).finalState).toBe("PAUSED")
    h.setTaskState("QUEUED")
    const res = await go(h, runner)
    expect(res.finalState).toBe("FAILED")
    const impl = h.get().agentRuns.filter((r) => r.stage === "implementation")
    expect(impl.filter((r) => r.status !== "paused")).toHaveLength(4) // 1 first run + 3 real fix cycles
  })

  it("a runner that ignores abort never yields CANCELLED", async () => {
    const h = makeDb()
    const stubborn: StageRunner = () => wait(300).then(() => ({ exitCode: 0, timedOut: false, stdoutTail: "" }))
    const p = go(h, stubborn, { abortGraceMs: 30 })
    await wait(60)
    h.setTaskState("CANCEL_REQUESTED")
    const res = await p
    expect(res.finalState).toBe("CANCEL_REQUESTED")
    expect(h.get().tasks[0].state).toBe("CANCEL_REQUESTED")
    expect(h.get().agentRuns[0].status).toBe("running")
  })

  it("a runner that settles after abort ends CANCELLED, and the pid is recorded at spawn", async () => {
    const h = makeDb()
    let pidSeen: unknown
    const obedient: StageRunner = async (req) => {
      req.onSpawn?.(4242)
      await wait(20)
      pidSeen = h.get().agentRuns[0].pid
      await new Promise<void>((r) => req.signal.addEventListener("abort", () => r(), { once: true }))
      return { exitCode: 1, timedOut: false, stdoutTail: "" }
    }
    const p = go(h, obedient)
    await wait(80)
    h.setTaskState("CANCEL_REQUESTED")
    expect((await p).finalState).toBe("CANCELLED")
    expect(pidSeen).toBe(4242)
    expect(killOwnedProcessTree).toHaveBeenCalled()
  })

  it("redacts secrets from a git failure reason", async () => {
    const h = makeDb()
    commit.mockRejectedValue(new Error("fatal: push failed token=abc123supersecret"))
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("FAILED")
    const reason = events.find((e) => e.type === "task.failed")?.payload.reason as string
    expect(reason).toContain("REDACTED")
    expect(reason).not.toContain("abc123supersecret")
  })

  it.each([
    ["conflicting verdicts", "Verdict: approve\nVerdict: changes"],
    ["no verdict", "looks fine"],
  ])("final-review with %s fails the handoff (check_failed)", async (_n, body) => {
    const h = makeDb()
    const res = await go(h, createFakeStageRunner(script({ "final-review": [fakeHandoffStep({ "final-review.md": body })] })))
    expect(res.finalState).toBe("FAILED")
    expect(h.get().handoffs.at(-1)).toMatchObject({ status: "rejected" })
    expect(h.get().handoffs.at(-1)?.rejectReason ?? "").toBeDefined()
  })

  it("a control request hitting the final transaction does not leave the agent run running", async () => {
    const h = makeDb()
    commit.mockImplementation(async () => {
      h.setTaskState("PAUSE_REQUESTED")
      return { sha: "abc123" }
    })
    const res = await go(h, createFakeStageRunner(DEFAULT_FAKE_SCRIPT))
    expect(res.finalState).toBe("PAUSED")
    const gitRun = h.get().agentRuns.find((r) => r.stage === "git")
    expect(gitRun?.status).toBe("paused")
  })
})
