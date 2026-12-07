import { describe, it, expect, vi, afterEach } from "vitest"
import * as proc from "./process"
import {
  reapUnenqueuedTasks,
  reapOrphanedAgentRuns,
  runReaperPass,
} from "./reaper"
import type { PrismaClient } from "@/generated/prisma/client"
import type { PgBoss } from "pg-boss"

describe("AI Office Supervisor Reaper", () => {
  it("recovers unenqueued tasks stranded in QUEUED state during web crash window", async () => {
    const mockTasks = [
      {
        id: "task-crashed-1",
        projectId: "proj-1",
        key: "TASK-1",
        phase: "implementation",
        state: "QUEUED",
        version: 1,
        runs: [
          {
            id: "run-crashed-1",
            attempt: 1,
            idempotencyKey: "idem-crash-1",
            status: "pending",
            createdAt: new Date(Date.now() - 10_000),
          },
        ],
      },
    ]

    const mockDb = {
      aiOfficeTask: {
        findMany: vi.fn().mockResolvedValue(mockTasks),
      },
    } as unknown as PrismaClient

    const mockSend = vi.fn().mockResolvedValue("boss-recovered-id")
    const mockBoss = {
      send: mockSend,
    } as unknown as PgBoss

    const recovered = await reapUnenqueuedTasks(mockDb, mockBoss, {
      gracePeriodMs: 5_000,
    })

    expect(recovered).toEqual(["task-crashed-1"])
    expect(mockSend).toHaveBeenCalledWith(
      "ai-office",
      expect.objectContaining({
        taskId: "task-crashed-1",
        taskRunId: "run-crashed-1",
        idempotencyKey: "idem-crash-1",
      }),
      expect.anything()
    )
  })

  it("reaps orphaned agent runs with expired heartbeats and marks task FAILED", async () => {
    const staleAgentRun = {
      id: "agent-run-stale-1",
      taskRunId: "task-run-1",
      status: "running",
      heartbeatAt: new Date(Date.now() - 120_000), // 2 mins ago
      taskRun: {
        id: "task-run-1",
        task: {
          id: "task-1",
          projectId: "proj-1",
          state: "RUNNING",
          version: 2,
        },
      },
    }

    const mockTx = {
      aiOfficeAgentRun: {
        findUnique: vi.fn().mockResolvedValue({ id: "agent-run-stale-1", status: "running" }),
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeTaskRun: {
        findUnique: vi.fn().mockResolvedValue({ id: "task-run-1", status: "running" }),
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeTask: {
        findUnique: vi.fn().mockResolvedValue({ id: "task-1", projectId: "proj-1", state: "RUNNING", version: 2 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "task-1", state: "FAILED", version: 3 }),
      },
      aiOfficeEvent: {
        create: vi.fn().mockResolvedValue({ id: BigInt(99), projectId: "proj-1", taskId: "task-1", type: "task.failed", createdAt: new Date() }),
      },
      aiOfficeAuditLog: {
        create: vi.fn().mockResolvedValue({}),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
    }

    const mockDb = {
      aiOfficeAgentRun: {
        findMany: vi.fn().mockResolvedValue([staleAgentRun]),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn().mockImplementation(async (callback) => callback(mockTx)),
    } as unknown as PrismaClient

    const reaped = await reapOrphanedAgentRuns(mockDb, {
      heartbeatTimeoutMs: 60_000,
    })

    expect(reaped).toEqual(["agent-run-stale-1"])
    expect(mockTx.aiOfficeAgentRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "agent-run-stale-1" },
        data: expect.objectContaining({
          status: "timed_out",
          errorKind: "timeout",
        }),
      })
    )
    expect(mockTx.aiOfficeTaskRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "task-run-1" },
        data: expect.objectContaining({
          status: "failed",
        }),
      })
    )
    // closes the stage in the event stream so the Overview graph stops spinning
    expect(mockTx.aiOfficeEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ type: "run.failed" }) })
    )
  })

  it("does not overwrite taskRun or task when taskRun has succeeded and task is COMPLETED", async () => {
    const staleAgentRun = {
      id: "agent-run-stale-old",
      taskRunId: "task-run-succeeded",
      status: "running",
      heartbeatAt: new Date(Date.now() - 120_000),
      taskRun: {
        id: "task-run-succeeded",
        task: {
          id: "task-completed-1",
          projectId: "proj-1",
          state: "COMPLETED",
          version: 5,
        },
      },
    }

    const mockTx = {
      aiOfficeAgentRun: {
        findUnique: vi.fn().mockResolvedValue({ id: "agent-run-stale-old", status: "running" }),
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeTaskRun: {
        findUnique: vi.fn().mockResolvedValue({ id: "task-run-succeeded", status: "succeeded" }),
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeTask: {
        findUnique: vi.fn().mockResolvedValue({ id: "task-completed-1", state: "COMPLETED", version: 5 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      aiOfficeEvent: {
        create: vi.fn().mockResolvedValue({ id: BigInt(100) }),
      },
      aiOfficeAuditLog: {
        create: vi.fn().mockResolvedValue({}),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
    }

    const mockDb = {
      aiOfficeAgentRun: {
        findMany: vi.fn().mockResolvedValue([staleAgentRun]),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn().mockImplementation(async (callback) => callback(mockTx)),
    } as unknown as PrismaClient

    const reaped = await reapOrphanedAgentRuns(mockDb, {
      heartbeatTimeoutMs: 60_000,
    })

    expect(reaped).toEqual(["agent-run-stale-old"])
    // agent run is marked timed_out
    expect(mockTx.aiOfficeAgentRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "agent-run-stale-old" },
        data: expect.objectContaining({ status: "timed_out" }),
      })
    )
    // taskRun was already succeeded -> must not be marked failed
    expect(mockTx.aiOfficeTaskRun.update).not.toHaveBeenCalled()
    // task was already COMPLETED -> must not be updated to FAILED
    expect(mockTx.aiOfficeTask.updateMany).not.toHaveBeenCalled()
  })

  it("combines recovery and orphan reaping in runReaperPass", async () => {
    const mockDb = {
      aiOfficeTask: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeAgentRun: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaClient

    const result = await runReaperPass(mockDb, null, {
      unenqueuedGracePeriodMs: 5_000,
      heartbeatTimeoutMs: 60_000,
    })

    expect(result.unenqueuedRecovered).toEqual([])
    expect(result.orphansReaped).toEqual([])
  })

  describe("process kill during reap", () => {
    afterEach(() => vi.restoreAllMocks())

    const makeRun = (id: string) => ({
      id,
      taskRunId: `tr-${id}`,
      status: "running",
      heartbeatAt: new Date(Date.now() - 120_000),
      taskRun: { id: `tr-${id}`, task: { id: `t-${id}`, projectId: "p", state: "RUNNING", version: 1 } },
    })
    const makeDb = (runs: unknown[], order: string[]) => {
      const tx = {
        aiOfficeAgentRun: {
          findUnique: vi.fn().mockResolvedValue({ status: "running" }),
          update: vi.fn().mockImplementation(async () => { order.push("update") }),
        },
        aiOfficeTaskRun: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() },
        aiOfficeTask: { findUnique: vi.fn().mockResolvedValue(null) },
        aiOfficeEvent: { create: vi.fn().mockResolvedValue({ id: BigInt(1), createdAt: new Date() }) },
        $executeRaw: vi.fn().mockResolvedValue(1),
      }
      return {
        aiOfficeAgentRun: { findMany: vi.fn().mockResolvedValue(runs) },
        $transaction: vi.fn().mockImplementation(async (cb) => cb(tx)),
      } as unknown as PrismaClient
    }

    it("kills the process before marking timed_out, outside the transaction", async () => {
      const order: string[] = []
      const kill = vi.spyOn(proc, "killOwnedProcessTree").mockImplementation(async (_d, id) => {
        order.push(`kill:${id}`)
        return "killed"
      })
      const db = makeDb([makeRun("a")], order)
      expect(await reapOrphanedAgentRuns(db)).toEqual(["a"])
      expect(kill).toHaveBeenCalledWith(db, "a")
      expect(order).toEqual(["kill:a", "update"])
    })

    it("does not fail the reap when the run is no longer running", async () => {
      vi.spyOn(proc, "killOwnedProcessTree").mockResolvedValue("not_running")
      const order: string[] = []
      const db = makeDb([makeRun("a")], order)
      await reapOrphanedAgentRuns(db)
      expect(proc.killOwnedProcessTree).toHaveBeenCalledTimes(1)
    })

    it("a throwing or failed kill leaves that run for the next pass and does not abort others", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {})
      vi.spyOn(proc, "killOwnedProcessTree").mockImplementation(async (_d, id) => {
        if (id === "a") throw new Error("spawn boom")
        if (id === "b") return "kill_failed"
        return "killed"
      })
      const order: string[] = []
      const db = makeDb([makeRun("a"), makeRun("b"), makeRun("c")], order)
      expect(await reapOrphanedAgentRuns(db)).toEqual(["c"])
      expect(order).toEqual(["update"])
    })
  })
})
