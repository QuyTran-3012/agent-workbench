import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { startPromptWorker, withTimeout } from "../../../../worker/prompts-main"
import {
  DEFAULT_WORKER_HEARTBEAT_TIMEOUT_MS,
  markWorkerOffline,
  pruneStaleHeartbeats,
  recordWorkerHeartbeat,
  resolveCrawlerWorkerOverview,
  resolveWorkerStatusFromLiveness,
  type WorkerLivenessRecord,
} from "./worker-heartbeat"

describe("Worker Heartbeat: Pure Status Resolution", () => {
  it("resolves to 'idle' when worker process is alive and activeRunsCount is 0", () => {
    const status = resolveWorkerStatusFromLiveness({
      isAlive: true,
      aliveWorkers: [{ status: "idle", activeRunsCount: 0 }],
    })
    expect(status).toBe("idle")
  })

  it("resolves to 'running' when worker process is alive and activeRunsCount > 0", () => {
    const status = resolveWorkerStatusFromLiveness({
      isAlive: true,
      aliveWorkers: [{ status: "running", activeRunsCount: 1 }],
    })
    expect(status).toBe("running")
  })

  it("resolves to 'idle' when living worker is idle even if database has stale running jobs", () => {
    // Problem 1: An orphaned job in DB MUST NEVER make an idle living worker report 'running'
    const status = resolveWorkerStatusFromLiveness({
      isAlive: true,
      aliveWorkers: [{ status: "idle", activeRunsCount: 0 }],
      activeRunsCount: 5, // stale runs in DB
    })
    expect(status).toBe("idle")
  })

  it("resolves to 'offline' when worker process is dead even if stale running jobs exist in DB", () => {
    const status = resolveWorkerStatusFromLiveness({
      isAlive: false,
      aliveWorkers: [],
      activeRunsCount: 3, // stale runs left behind by dead worker
    })
    expect(status).toBe("offline")
  })

  it("resolves multiple workers: 'running' if at least one is running, 'idle' if all are idle", () => {
    // 1 idle, 1 running -> running
    const mixedStatus = resolveWorkerStatusFromLiveness({
      isAlive: true,
      aliveWorkers: [
        { status: "idle", activeRunsCount: 0 },
        { status: "running", activeRunsCount: 1 },
      ],
    })
    expect(mixedStatus).toBe("running")

    // Both idle -> idle
    const allIdleStatus = resolveWorkerStatusFromLiveness({
      isAlive: true,
      aliveWorkers: [
        { status: "idle", activeRunsCount: 0 },
        { status: "idle", activeRunsCount: 0 },
      ],
    })
    expect(allIdleStatus).toBe("idle")

    // Empty list -> offline
    const emptyStatus = resolveWorkerStatusFromLiveness({
      isAlive: false,
      aliveWorkers: [],
    })
    expect(emptyStatus).toBe("offline")
  })
})

describe("Worker Heartbeat: withTimeout Utility & Timer Hygiene (Review Point 2)", () => {
  it("succeeds before deadline, clears timer immediately, and does NOT call onTimeout", async () => {
    const onTimeout = vi.fn()
    const operation = new Promise<string>((resolve) => {
      setTimeout(() => resolve("fast_success"), 15)
    })

    const result = await withTimeout(operation, 80, onTimeout)
    expect(result.timedOut).toBe(false)
    expect(result.value).toBe("fast_success")

    // Wait past the 80ms deadline to verify timer was cleared and callback was never executed
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(onTimeout).not.toHaveBeenCalled()
  })

  it("times out when operation exceeds deadline, calls onTimeout, and signals abort", async () => {
    const onTimeout = vi.fn()
    const received: { signal?: AbortSignal } = {}

    const operation = (signal: AbortSignal) => {
      received.signal = signal
      return new Promise<string>(() => {}) // hangs indefinitely
    }

    const result = await withTimeout(operation, 25, onTimeout)
    expect(result.timedOut).toBe(true)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(received.signal?.aborted).toBe(true)
  })

  it("safely handles late rejection after timeout without unhandled rejection error", async () => {
    let rejectLate!: (err: Error) => void
    const operation = new Promise<string>((_, reject) => {
      rejectLate = reject
    })

    const result = await withTimeout(operation, 20)
    expect(result.timedOut).toBe(true)

    // Reject late after timeout already resolved
    rejectLate(new Error("Late error after deadline"))
    await new Promise((resolve) => setTimeout(resolve, 30))
  })

  it("re-throws error if operation rejects before timeout deadline", async () => {
    const onTimeout = vi.fn()
    const operation = new Promise<string>((_, reject) => {
      setTimeout(() => reject(new Error("Immediate failure")), 10)
    })

    await expect(withTimeout(operation, 50, onTimeout)).rejects.toThrow("Immediate failure")
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(onTimeout).not.toHaveBeenCalled()
  })
})

describe("Worker Heartbeat: Mock DB Operations, Race Protection & Access Control", () => {
  let mockDb: {
    crawlWorkerHeartbeat: {
      upsert: ReturnType<typeof vi.fn>
      updateMany: ReturnType<typeof vi.fn>
      deleteMany: ReturnType<typeof vi.fn>
      findMany: ReturnType<typeof vi.fn>
      findFirst: ReturnType<typeof vi.fn>
      findUnique: ReturnType<typeof vi.fn>
    }
    crawlSourceRun: {
      count: ReturnType<typeof vi.fn>
    }
  }
  let heartbeatStore: Map<string, WorkerLivenessRecord>

  beforeEach(() => {
    heartbeatStore = new Map()
    mockDb = {
      crawlWorkerHeartbeat: {
        upsert: vi.fn(async ({ where, create, update }) => {
          const existing = heartbeatStore.get(where.workerId)
          if (existing) {
            const updated: WorkerLivenessRecord = {
              ...existing,
              ...update,
              lastHeartbeatAt: update.lastHeartbeatAt ?? new Date(),
            }
            heartbeatStore.set(where.workerId, updated)
            return updated
          }
          const created: WorkerLivenessRecord = {
            workerId: create.workerId,
            hostname: create.hostname ?? null,
            pid: create.pid ?? null,
            status: create.status ?? "idle",
            activeRunsCount: create.activeRunsCount ?? 0,
            lastHeartbeatAt: create.lastHeartbeatAt ?? new Date(),
            startedAt: create.startedAt ?? new Date(),
            metadataJson: create.metadataJson ?? null,
          }
          heartbeatStore.set(where.workerId, created)
          return created
        }),
        updateMany: vi.fn(async ({ where, data }) => {
          let count = 0
          for (const [id, record] of heartbeatStore.entries()) {
            if (where.workerId && id !== where.workerId) continue
            if (where.status?.not && record.status === where.status.not) continue
            if (where.lastHeartbeatAt?.lte && record.lastHeartbeatAt > where.lastHeartbeatAt.lte) {
              continue
            }
            heartbeatStore.set(id, { ...record, ...data })
            count++
          }
          return { count }
        }),
        deleteMany: vi.fn(async ({ where }) => {
          let count = 0
          const cutoff = where.lastHeartbeatAt?.lt
          if (cutoff) {
            for (const [id, record] of heartbeatStore.entries()) {
              if (record.lastHeartbeatAt < cutoff) {
                heartbeatStore.delete(id)
                count++
              }
            }
          }
          return { count }
        }),
        findMany: vi.fn(async ({ where }) => {
          const results: WorkerLivenessRecord[] = []
          const threshold = where.lastHeartbeatAt?.gte
          for (const record of heartbeatStore.values()) {
            if (where.status?.not && record.status === where.status.not) {
              continue
            }
            if (threshold && record.lastHeartbeatAt < threshold) {
              continue
            }
            results.push(record)
          }
          return results.sort(
            (a, b) => b.lastHeartbeatAt.getTime() - a.lastHeartbeatAt.getTime()
          )
        }),
        findFirst: vi.fn(async () => {
          const all = Array.from(heartbeatStore.values())
          if (all.length === 0) return null
          return all.sort(
            (a, b) => b.lastHeartbeatAt.getTime() - a.lastHeartbeatAt.getTime()
          )[0]
        }),
        findUnique: vi.fn(async ({ where }) => {
          return heartbeatStore.get(where.workerId) ?? null
        }),
      },
      crawlSourceRun: {
        count: vi.fn(async () => 0),
      },
    }
  })

  it("records process heartbeat and prunes stale records", async () => {
    const record = await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "worker-1",
      status: "idle",
      activeRunsCount: 0,
      pid: 1234,
      hostname: "test-host",
    })

    expect(record.workerId).toBe("worker-1")
    expect(record.status).toBe("idle")
    expect(record.pid).toBe(1234)
    expect(record.hostname).toBe("test-host")
  })

  it("marks worker offline explicitly on clean shutdown", async () => {
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "worker-1",
      status: "running",
      activeRunsCount: 1,
    })

    await markWorkerOffline(mockDb as unknown as PrismaClient, "worker-1")

    const stored = heartbeatStore.get("worker-1")
    expect(stored?.status).toBe("offline")
    expect(stored?.activeRunsCount).toBe(0)
  })

  it("Problem 2: protects against race condition when a delayed heartbeat arrives after markWorkerOffline", async () => {
    // 1. Worker is active
    const t0 = new Date(Date.now() - 1000)
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "race-worker",
      status: "running",
      activeRunsCount: 1,
      heartbeatAt: t0,
    })

    // 2. Shutdown happens: worker is marked offline
    await markWorkerOffline(mockDb as unknown as PrismaClient, "race-worker")
    expect(heartbeatStore.get("race-worker")?.status).toBe("offline")

    // 3. Delayed heartbeat generated at t0 arrives LATE (after shutdown)
    const delayedResult = await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "race-worker",
      status: "idle",
      activeRunsCount: 0,
      heartbeatAt: t0,
      allowOfflineOverwrite: false,
    })

    // Status MUST remain offline!
    expect(delayedResult.status).toBe("offline")
    expect(heartbeatStore.get("race-worker")?.status).toBe("offline")
  })

  it("Problem 2: protects against out-of-order heartbeats overwriting newer timestamps", async () => {
    const t1 = new Date(Date.now() - 5000)
    const t2 = new Date(Date.now() - 1000)

    // Newer heartbeat t2 arrives first
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "order-worker",
      status: "running",
      activeRunsCount: 1,
      heartbeatAt: t2,
    })

    // Older heartbeat t1 arrives delayed
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "order-worker",
      status: "idle",
      activeRunsCount: 0,
      heartbeatAt: t1,
    })

    // Timestamp and status in DB must stay from newer heartbeat t2
    const stored = heartbeatStore.get("order-worker")
    expect(stored?.lastHeartbeatAt.getTime()).toBe(t2.getTime())
    expect(stored?.status).toBe("running")
  })

  it("Problem 1: live worker is 'idle' even when database has orphaned running jobs from past workers", async () => {
    // Live worker sending idle heartbeat
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "live-idle-worker",
      status: "idle",
      activeRunsCount: 0,
      heartbeatAt: new Date(),
    })

    // DB has 3 orphaned running jobs from a past crashed worker
    mockDb.crawlSourceRun.count = vi.fn(async () => 3)

    const overview = await resolveCrawlerWorkerOverview(
      mockDb as unknown as PrismaClient,
      { viewerIsAdmin: true }
    )

    // Status MUST be 'idle', not 'running'!
    expect(overview.status).toBe("idle")
    expect(overview.isAlive).toBe(true)
    expect(overview.activeRunsCount).toBe(0)
    expect(overview.dbRunningRunsCount).toBe(3)
    expect(overview.staleRunsCount).toBe(3)
  })

  it("Problem 1: dead worker with stale running jobs reports 'offline'", async () => {
    const staleDate = new Date(Date.now() - 60_000)
    heartbeatStore.set("dead-worker", {
      workerId: "dead-worker",
      status: "running",
      activeRunsCount: 1,
      lastHeartbeatAt: staleDate,
      startedAt: staleDate,
      hostname: "crashed-host",
      pid: 1111,
      metadataJson: null,
    })

    // DB has 2 stale jobs
    mockDb.crawlSourceRun.count = vi.fn(async () => 2)

    const overview = await resolveCrawlerWorkerOverview(
      mockDb as unknown as PrismaClient,
      { viewerIsAdmin: true, timeoutMs: DEFAULT_WORKER_HEARTBEAT_TIMEOUT_MS }
    )

    expect(overview.status).toBe("offline")
    expect(overview.isAlive).toBe(false)
    expect(overview.staleRunsCount).toBe(2)
  })

  it("Problem 1: handles multiple workers correctly (1 idle, 1 running)", async () => {
    const now = new Date()
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "worker-idle",
      status: "idle",
      activeRunsCount: 0,
      heartbeatAt: now,
    })
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "worker-active",
      status: "running",
      activeRunsCount: 2,
      heartbeatAt: now,
    })

    const overview = await resolveCrawlerWorkerOverview(
      mockDb as unknown as PrismaClient,
      { viewerIsAdmin: true }
    )

    expect(overview.status).toBe("running")
    expect(overview.isAlive).toBe(true)
    expect(overview.activeRunsCount).toBe(2)
    expect(overview.aliveWorkersCount).toBe(2)
  })

  it("bounds heartbeat storage by pruning records older than retention threshold", async () => {
    const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000)
    heartbeatStore.set("stale-worker", {
      workerId: "stale-worker",
      status: "offline",
      lastHeartbeatAt: oldDate,
      startedAt: oldDate,
      hostname: null,
      pid: null,
      activeRunsCount: 0,
      metadataJson: null,
    })
    heartbeatStore.set("fresh-worker", {
      workerId: "fresh-worker",
      status: "idle",
      lastHeartbeatAt: new Date(),
      startedAt: new Date(),
      hostname: null,
      pid: null,
      activeRunsCount: 0,
      metadataJson: null,
    })

    const deletedCount = await pruneStaleHeartbeats(
      mockDb as unknown as PrismaClient,
      24 * 60 * 60 * 1000
    )

    expect(deletedCount).toBe(1)
    expect(heartbeatStore.has("stale-worker")).toBe(false)
    expect(heartbeatStore.has("fresh-worker")).toBe(true)
  })

  it("shows workerId to admin but masks workerId for non-admin viewers", async () => {
    await recordWorkerHeartbeat(mockDb as unknown as PrismaClient, {
      workerId: "prompts-worker-internal-42",
      status: "idle",
      activeRunsCount: 0,
    })

    const adminOverview = await resolveCrawlerWorkerOverview(
      mockDb as unknown as PrismaClient,
      { viewerIsAdmin: true }
    )
    expect(adminOverview.workerId).toBe("prompts-worker-internal-42")

    const readerOverview = await resolveCrawlerWorkerOverview(
      mockDb as unknown as PrismaClient,
      { viewerIsAdmin: false }
    )
    expect(readerOverview.workerId).toBeNull()
  })
})

describe("Worker Heartbeat: Process Shutdown & Race Mitigation", () => {
  it("waits for in-flight delayed heartbeat and ensures offline is the final recorded state on shutdown", async () => {
    const callOrder: string[] = []
    let inFlightCount = 0

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async ({ data }) => {
          if (data.status !== "offline") {
            inFlightCount++
            callOrder.push("heartbeat_start")
            // Simulate network/query delay
            await new Promise((resolve) => setTimeout(resolve, 60))
            callOrder.push("heartbeat_finish")
            inFlightCount--
            return { count: 1 }
          }
          callOrder.push(`offline_${data.status}`)
          return { count: 1 }
        }),
        upsert: vi.fn(async ({ create }) => {
          inFlightCount++
          callOrder.push("heartbeat_start")
          await new Promise((resolve) => setTimeout(resolve, 60))
          callOrder.push("heartbeat_finish")
          inFlightCount--
          return {
            workerId: create.workerId,
            status: create.status,
            activeRunsCount: 0,
            lastHeartbeatAt: new Date(),
            startedAt: new Date(),
          }
        }),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async ({ where }) => ({
          workerId: where.workerId,
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlBatch: {
            findMany: async () => [],
            count: async () => 0,
            update: async () => ({}),
          },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-race-shutdown-worker",
      pollIntervalMs: 50,
      heartbeatIntervalMs: 20,
      signal: abortController.signal,
      enableScheduler: false,
    })

    // Wait until initial heartbeat starts
    await new Promise((resolve) => setTimeout(resolve, 20))

    // Trigger shutdown while heartbeat is in flight
    abortController.abort()

    await workerPromise

    // Verify ordering: heartbeat_finish MUST occur BEFORE offline_offline
    const finishIndex = callOrder.lastIndexOf("heartbeat_finish")
    const offlineIndex = callOrder.indexOf("offline_offline")

    expect(finishIndex).toBeGreaterThan(-1)
    expect(offlineIndex).toBeGreaterThan(-1)
    expect(offlineIndex).toBeGreaterThan(finishIndex)
    expect(inFlightCount).toBe(0)
  })

  it("survives transient heartbeat errors without breaking the worker loop", async () => {
    let errorCount = 0
    let loopCount = 0

    const mockDb = {
      crawlWorkerHeartbeat: {
        upsert: vi.fn(async () => {
          errorCount++
          throw new Error("Transient DB connection glitch")
        }),
        updateMany: vi.fn(async () => ({ count: 1 })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => null),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => {
          loopCount++
          return []
        }),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlBatch: {
            findMany: async () => [],
            count: async () => 0,
            update: async () => ({}),
          },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-transient-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 20,
      signal: abortController.signal,
      enableScheduler: false,
    })

    await new Promise((resolve) => setTimeout(resolve, 80))
    abortController.abort()

    await expect(workerPromise).resolves.toBeUndefined()
    expect(errorCount).toBeGreaterThanOrEqual(1)
    expect(loopCount).toBeGreaterThanOrEqual(1)
  })

  it("Problem 1 & 2: bounded timeout prevents hung initial heartbeat from blocking startup, proving heartbeat actually started and was held", async () => {
    let resolveHangingHeartbeat: (() => void) | null = null
    const hangingPromise = new Promise<void>((resolve) => {
      resolveHangingHeartbeat = resolve
    })

    const callOrder: string[] = []
    let initialHeartbeatStarted = false

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async (params) => {
          if (params?.data?.status !== "offline") {
            initialHeartbeatStarted = true
            callOrder.push("heartbeat_start")
            await hangingPromise
            callOrder.push("heartbeat_finish")
            return { count: 1 }
          }
          callOrder.push("offline_offline")
          return { count: 1 }
        }),
        upsert: vi.fn(async () => {
          return {
            workerId: "test-hung-worker",
            status: "idle",
            activeRunsCount: 0,
            lastHeartbeatAt: new Date(),
            startedAt: new Date(),
          }
        }),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-hung-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-hung-worker",
      pollIntervalMs: 50,
      heartbeatIntervalMs: 20,
      heartbeatTimeoutMs: 100,
      signal: abortController.signal,
      enableScheduler: false,
    })

    // Wait 20ms to allow startup to initiate the heartbeat
    await new Promise((resolve) => setTimeout(resolve, 20))

    // Prove that the heartbeat call actually started and is currently held up
    expect(initialHeartbeatStarted).toBe(true)
    expect(callOrder).toContain("heartbeat_start")
    expect(callOrder).not.toContain("heartbeat_finish")

    // Abort worker while heartbeat is still hanging
    abortController.abort()

    const startTime = Date.now()
    await expect(workerPromise).resolves.toBeUndefined()
    const elapsed = Date.now() - startTime

    // Must finish promptly without waiting indefinitely
    expect(elapsed).toBeLessThan(4_500)
    expect(callOrder).toContain("offline_offline")

    // At this point, offline_offline is written while heartbeat is STILL in flight
    const offlineIndexBefore = callOrder.indexOf("offline_offline")
    expect(offlineIndexBefore).toBeGreaterThan(-1)

    // Now let the hanging heartbeat finally resolve late
    if (typeof resolveHangingHeartbeat === "function") {
      ;(resolveHangingHeartbeat as () => void)()
    }
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(callOrder).toContain("heartbeat_finish")
    const finishIndex = callOrder.indexOf("heartbeat_finish")
    expect(finishIndex).toBeGreaterThan(offlineIndexBefore)
  })

  it("Problem 1: multiple consecutive hung cycles keep in-flight queries bounded, then recovers and handles late completion", async () => {
    let resolveHangingHb1: (() => void) | null = null
    const hangingHb1Promise = new Promise<void>((resolve) => {
      resolveHangingHb1 = resolve
    })

    const callOrder: string[] = []
    let callCount = 0
    let inFlightCount = 0
    let maxInFlightObserved = 0
    let skippedCount = 0

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async (params) => {
          if (params?.data?.status === "offline") {
            callOrder.push("offline_offline")
            return { count: 1 }
          }
          callCount++
          inFlightCount++
          if (inFlightCount > maxInFlightObserved) {
            maxInFlightObserved = inFlightCount
          }
          if (callCount === 1) {
            // Heartbeat 1 (startup) succeeds
            callOrder.push("startup_ok")
            inFlightCount--
            return { count: 1 }
          }
          if (callCount === 2) {
            // Heartbeat 2 hangs
            callOrder.push("hb1_start")
            await hangingHb1Promise
            callOrder.push("hb1_finish")
            inFlightCount--
            return { count: 1 }
          }
          // Subsequent heartbeats succeed immediately after recovery
          callOrder.push(`hb${callCount - 1}_ok`)
          inFlightCount--
          return { count: 1 }
        }),
        upsert: vi.fn(async () => ({
          workerId: "test-multihb-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-multihb-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-multihb-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 30,
      heartbeatTimeoutMs: 50,
      maxInFlightHeartbeats: 1,
      onHeartbeatSkipped: () => {
        skippedCount++
      },
      signal: abortController.signal,
      enableScheduler: false,
    })

    // Wait 200ms: Heartbeat 2 hangs and times out after 50ms,
    // while interval fires multiple times (~5 times).
    // All subsequent heartbeat triggers MUST be skipped to keep in-flight queries bounded to 1!
    await new Promise((resolve) => setTimeout(resolve, 200))

    // Prove Heartbeat 2 started, and in-flight queries were strictly bounded to 1!
    expect(callOrder).toContain("hb1_start")
    expect(callOrder).not.toContain("hb1_finish")
    expect(maxInFlightObserved).toBe(1)
    expect(inFlightCount).toBe(1)
    expect(callCount).toBe(2) // Only startup + Heartbeat 2 were started!
    expect(skippedCount).toBeGreaterThanOrEqual(2)

    // Now let the hanging heartbeat finally complete (recovery & late arrival)
    if (typeof resolveHangingHb1 === "function") {
      ;(resolveHangingHb1 as () => void)()
    }

    // Wait for worker to resume and run next heartbeat
    await new Promise((resolve) => setTimeout(resolve, 80))

    // Heartbeat 2 finished late, and Heartbeat 3 succeeded!
    expect(callOrder).toContain("hb1_finish")
    expect(callOrder).toContain("hb2_ok")
    expect(inFlightCount).toBe(0)

    abortController.abort()
    await expect(workerPromise).resolves.toBeUndefined()
  })

  it("Problem 2: does NOT log timeout warnings when heartbeat and markWorkerOffline succeed before deadline", async () => {
    const warnSpy = vi.spyOn(console, "warn")

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async () => ({ count: 1 })),
        upsert: vi.fn(async () => ({
          workerId: "test-no-warn-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-no-warn-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-no-warn-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 30,
      heartbeatTimeoutMs: 60,
      signal: abortController.signal,
      enableScheduler: false,
    })

    // Wait 40ms to let startup heartbeat complete quickly
    await new Promise((resolve) => setTimeout(resolve, 40))

    // Stop worker; markWorkerOffline completes quickly
    abortController.abort()
    await workerPromise

    // Wait past the 60ms timeout deadline to verify no delayed timer fires a false warning
    await new Promise((resolve) => setTimeout(resolve, 80))

    const heartbeatTimeoutWarnings = warnSpy.mock.calls.filter((call) =>
      String(call[0]).includes("Heartbeat write timed out")
    )
    const offlineTimeoutWarnings = warnSpy.mock.calls.filter((call) =>
      String(call[0]).includes("Offline mark timed out")
    )

    expect(heartbeatTimeoutWarnings).toHaveLength(0)
    expect(offlineTimeoutWarnings).toHaveLength(0)

    warnSpy.mockRestore()
  })

  it("Problem 2: DOES log timeout warnings when heartbeat and markWorkerOffline hang past deadline", async () => {
    const warnSpy = vi.spyOn(console, "warn")
    let resolveHangingHeartbeat: (() => void) | null = null
    const hangingHeartbeatPromise = new Promise<void>((r) => {
      resolveHangingHeartbeat = r
    })
    let resolveHangingOffline: (() => void) | null = null
    const hangingOfflinePromise = new Promise<void>((r) => {
      resolveHangingOffline = r
    })

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async (params) => {
          if (params?.data?.status === "offline") {
            await hangingOfflinePromise
            return { count: 1 }
          }
          await hangingHeartbeatPromise
          return { count: 1 }
        }),
        upsert: vi.fn(async () => ({
          workerId: "test-warn-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-warn-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-warn-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 30,
      heartbeatTimeoutMs: 50,
      signal: abortController.signal,
      enableScheduler: false,
    })

    // Wait 70ms: heartbeat times out after 50ms and logs warning
    await new Promise((resolve) => setTimeout(resolve, 70))

    const heartbeatTimeoutWarnings = warnSpy.mock.calls.filter((call) =>
      String(call[0]).includes("Heartbeat write timed out")
    )
    expect(heartbeatTimeoutWarnings.length).toBeGreaterThanOrEqual(1)

    // Abort worker: markWorkerOffline hangs and times out after 50ms, logging warning
    abortController.abort()
    await workerPromise

    const offlineTimeoutWarnings = warnSpy.mock.calls.filter((call) =>
      String(call[0]).includes("Offline mark timed out")
    )
    expect(offlineTimeoutWarnings.length).toBeGreaterThanOrEqual(1)

    if (resolveHangingHeartbeat) (resolveHangingHeartbeat as () => void)()
    if (resolveHangingOffline) (resolveHangingOffline as () => void)()

    warnSpy.mockRestore()
  })

  it("Problem 1: bounded timeout prevents hung markWorkerOffline from hanging shutdown indefinitely", async () => {
    let resolveHangingOffline: (() => void) | null = null
    const hangingOfflinePromise = new Promise<void>((resolve) => {
      resolveHangingOffline = resolve
    })

    const callOrder: string[] = []

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async (params) => {
          if (params?.data?.status === "offline") {
            callOrder.push("offline_start")
            await hangingOfflinePromise
            callOrder.push("offline_finish")
            return { count: 1 }
          }
          callOrder.push("heartbeat_ok")
          return { count: 1 }
        }),
        upsert: vi.fn(async () => ({
          workerId: "test-hung-offline-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-hung-offline-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-hung-offline-worker",
      pollIntervalMs: 50,
      heartbeatIntervalMs: 20,
      heartbeatTimeoutMs: 100,
      signal: abortController.signal,
      enableScheduler: false,
    })

    await new Promise((resolve) => setTimeout(resolve, 30))
    abortController.abort()

    const startTime = Date.now()
    await expect(workerPromise).resolves.toBeUndefined()
    const elapsed = Date.now() - startTime

    // Shutdown must complete within bounded timeout (heartbeatTimeoutMs: 100ms)
    // without waiting indefinitely for resolveHangingOffline
    expect(elapsed).toBeLessThan(3_000)
    expect(callOrder).toContain("offline_start")

    if (typeof resolveHangingOffline === "function") {
      ;(resolveHangingOffline as () => void)()
    }
  })

  it("Problem 1 & 2: bounded timeout prevents hung db.$disconnect() from hanging shutdown indefinitely", async () => {
    const warnSpy = vi.spyOn(console, "warn")
    let resolveHangingDisconnect: (() => void) | null = null
    const hangingDisconnectPromise = new Promise<void>((r) => {
      resolveHangingDisconnect = r
    })

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async () => ({ count: 1 })),
        upsert: vi.fn(async () => ({
          workerId: "test-hung-disconnect-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-hung-disconnect-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => hangingDisconnectPromise),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-hung-disconnect-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 30,
      heartbeatTimeoutMs: 50,
      disconnectTimeoutMs: 40,
      disconnectOnExit: true,
      signal: abortController.signal,
      enableScheduler: false,
    })

    await new Promise((resolve) => setTimeout(resolve, 20))
    abortController.abort()

    const startShutdown = Date.now()
    await expect(workerPromise).resolves.toBeUndefined()
    const elapsed = Date.now() - startShutdown

    // Shutdown must complete promptly via timeout, NOT hang indefinitely
    expect(elapsed).toBeLessThan(3_000)

    const disconnectTimeoutWarnings = warnSpy.mock.calls.filter((call) =>
      String(call[0]).includes("DB disconnect timed out")
    )
    expect(disconnectTimeoutWarnings.length).toBeGreaterThanOrEqual(1)

    if (resolveHangingDisconnect) (resolveHangingDisconnect as () => void)()
    warnSpy.mockRestore()
  })

  it("Problem 2: does NOT log timeout warning when db.$disconnect() succeeds before deadline", async () => {
    const warnSpy = vi.spyOn(console, "warn")

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async () => ({ count: 1 })),
        upsert: vi.fn(async () => ({
          workerId: "test-fast-disconnect-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-fast-disconnect-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {}),
    }

    const abortController = new AbortController()

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-fast-disconnect-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 30,
      heartbeatTimeoutMs: 50,
      disconnectTimeoutMs: 50,
      disconnectOnExit: true,
      signal: abortController.signal,
      enableScheduler: false,
    })

    await new Promise((resolve) => setTimeout(resolve, 20))
    abortController.abort()
    await workerPromise

    // Wait past the 50ms disconnect timeout to verify no delayed warning fires
    await new Promise((resolve) => setTimeout(resolve, 70))

    const disconnectTimeoutWarnings = warnSpy.mock.calls.filter((call) =>
      String(call[0]).includes("DB disconnect timed out")
    )
    expect(disconnectTimeoutWarnings).toHaveLength(0)

    warnSpy.mockRestore()
  })

  it("propagates worker failure to caller after executing full cleanup in finally", async () => {
    let offlineMarked = false
    let disconnectCalled = false

    const mockDb = {
      crawlWorkerHeartbeat: {
        updateMany: vi.fn(async (params) => {
          if (params?.data?.status === "offline") {
            offlineMarked = true
          }
          return { count: 1 }
        }),
        upsert: vi.fn(async () => ({
          workerId: "test-fail-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
        deleteMany: vi.fn(async () => ({ count: 0 })),
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => ({
          workerId: "test-fail-worker",
          status: "idle",
          activeRunsCount: 0,
          lastHeartbeatAt: new Date(),
          startedAt: new Date(),
        })),
      },
      crawlSourceRun: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      crawlBatch: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
      },
      crawlWorkItem: {
        findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlSourceRun: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
          crawlBatch: { findMany: async () => [], count: async () => 0, update: async () => ({}) },
        })
      ),
      $disconnect: vi.fn(async () => {
        disconnectCalled = true
      }),
    }

    const workerPromise = startPromptWorker({
      db: mockDb as unknown as PrismaClient,
      workerId: "test-fail-worker",
      pollIntervalMs: 30,
      heartbeatIntervalMs: 30,
      simulateFatalError: true,
      disconnectOnExit: true,
      enableScheduler: false,
    })

    // startPromptWorker must propagate the error to caller without calling process.exit(0)
    await expect(workerPromise).rejects.toThrow("Simulated fatal error in prompt worker")

    // Full cleanup must have run in finally block before propagating the error
    expect(offlineMarked).toBe(true)
    expect(disconnectCalled).toBe(true)
  })
})

describe.skipIf(!Boolean(process.env.DATABASE_URL_TEST))(
  "Worker Heartbeat: PostgreSQL Integration (personal_workspace_test)",
  () => {
    const testWorkerPrefix = `test-worker-${randomUUID().slice(0, 8)}`
    let createdBatchIds: string[] = []

    beforeAll(async () => {
      const { prisma } = await import("@/server/db")
      const dbUrl = process.env.DATABASE_URL ?? ""
      const dbName = new URL(
        dbUrl.replace(/^postgresql:\/\//, "http://")
      ).pathname.replace(/^\//, "")
      if (dbName !== "personal_workspace_test") {
        throw new Error(
          `Heartbeat integration test must run exclusively on personal_workspace_test, found: ${dbName}`
        )
      }
      await prisma.crawlWorkerHeartbeat.deleteMany({
        where: { workerId: { startsWith: "test-worker-" } },
      })
    })

    afterEach(async () => {
      const { prisma } = await import("@/server/db")
      if (createdBatchIds.length > 0) {
        await prisma.crawlBatch.deleteMany({
          where: { id: { in: createdBatchIds } },
        })
        createdBatchIds = []
      }
      await prisma.crawlWorkerHeartbeat.deleteMany({
        where: { workerId: { startsWith: testWorkerPrefix } },
      })
    })

    afterAll(async () => {
      const { prisma } = await import("@/server/db")
      await prisma.crawlWorkerHeartbeat.deleteMany({
        where: { workerId: { startsWith: "test-worker-" } },
      })
    })

    it("Problem 1: live worker is 'idle' on real PostgreSQL even when stale running job exists in DB", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-live-idle`

      // 1. Live worker records idle heartbeat
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "idle",
        activeRunsCount: 0,
        pid: 9999,
        hostname: "test-box",
      })

      // 2. An orphaned job from a past dead worker exists in DB
      const source = await prisma.promptSource.findFirst()
      if (source) {
        const batch = await prisma.crawlBatch.create({
          data: {
            mode: "check_new",
            status: "running",
          },
        })
        createdBatchIds.push(batch.id)

        await prisma.crawlSourceRun.create({
          data: {
            batchId: batch.id,
            sourceId: source.id,
            mode: "check_new",
            status: "running",
            workerId: `${testWorkerPrefix}-dead-prior-worker`,
            heartbeatAt: new Date(Date.now() - 3600_000),
          },
        })
      }

      // 3. Resolve overview
      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })

      // Status MUST be 'idle' despite the running run in crawlSourceRun!
      expect(overview.status).toBe("idle")
      expect(overview.isAlive).toBe(true)
      expect(overview.workerId).toBe(workerId)
      if (source) {
        expect(overview.staleRunsCount).toBeGreaterThanOrEqual(1)
      }
    })

    it("Problem 1: live worker is 'running' on real PostgreSQL when actively processing runs", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-running`
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "running",
        activeRunsCount: 2,
        pid: 9999,
      })

      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })
      expect(overview.status).toBe("running")
      expect(overview.isAlive).toBe(true)
      expect(overview.activeRunsCount).toBe(2)
    })

    it("Problem 1: resolves to 'offline' on real database when worker process died with stale running jobs", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-crashed`
      const staleTimestamp = new Date(Date.now() - 10 * 60 * 1000)
      await prisma.crawlWorkerHeartbeat.create({
        data: {
          workerId,
          status: "running",
          activeRunsCount: 1,
          lastHeartbeatAt: staleTimestamp,
        },
      })

      const source = await prisma.promptSource.findFirst()
      if (source) {
        const batch = await prisma.crawlBatch.create({
          data: {
            mode: "check_new",
            status: "running",
          },
        })
        createdBatchIds.push(batch.id)

        await prisma.crawlSourceRun.create({
          data: {
            batchId: batch.id,
            sourceId: source.id,
            mode: "check_new",
            status: "running",
            workerId,
            heartbeatAt: staleTimestamp,
          },
        })
      }

      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
        timeoutMs: 30_000,
      })

      expect(overview.status).toBe("offline")
      expect(overview.isAlive).toBe(false)
      if (source) {
        expect(overview.staleRunsCount).toBeGreaterThanOrEqual(1)
      }
    })

    it("Problem 1: handles multiple workers on PostgreSQL (1 idle, 1 running)", async () => {
      const { prisma } = await import("@/server/db")
      const w1 = `${testWorkerPrefix}-multi-1`
      const w2 = `${testWorkerPrefix}-multi-2`

      await recordWorkerHeartbeat(prisma, {
        workerId: w1,
        status: "idle",
        activeRunsCount: 0,
      })
      await recordWorkerHeartbeat(prisma, {
        workerId: w2,
        status: "running",
        activeRunsCount: 1,
      })

      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })

      expect(overview.status).toBe("running")
      expect(overview.isAlive).toBe(true)
      expect(overview.aliveWorkersCount).toBe(2)
    })

    it("Problem 2: protects against delayed heartbeat overwriting 'offline' in real PostgreSQL", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-race-db`
      const t0 = new Date(Date.now() - 2000)

      // 1. Initial heartbeat
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "running",
        activeRunsCount: 1,
        heartbeatAt: t0,
        allowOfflineOverwrite: true,
      })

      // 2. Worker shuts down
      await markWorkerOffline(prisma, workerId)

      const dbAfterShutdown = await prisma.crawlWorkerHeartbeat.findUnique({
        where: { workerId },
      })
      expect(dbAfterShutdown?.status).toBe("offline")

      // 3. Delayed heartbeat with older timestamp t0 arrives AFTER shutdown
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "idle",
        activeRunsCount: 0,
        heartbeatAt: t0,
        allowOfflineOverwrite: false,
      })

      // 4. Verify status in database is STILL 'offline'
      const finalDbRecord = await prisma.crawlWorkerHeartbeat.findUnique({
        where: { workerId },
      })
      expect(finalDbRecord?.status).toBe("offline")

      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })
      expect(overview.status).toBe("offline")
    })

    it("Problem 2: protects against out-of-order heartbeat timestamps in PostgreSQL", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-order-db`
      const t1 = new Date(Date.now() - 5000)
      const t2 = new Date(Date.now() - 1000)

      // t2 arrives first
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "running",
        activeRunsCount: 1,
        heartbeatAt: t2,
        allowOfflineOverwrite: true,
      })

      // t1 arrives delayed
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "idle",
        activeRunsCount: 0,
        heartbeatAt: t1,
        allowOfflineOverwrite: false,
      })

      // Must retain t2 and 'running'
      const record = await prisma.crawlWorkerHeartbeat.findUnique({
        where: { workerId },
      })
      expect(record?.status).toBe("running")
      expect(record?.activeRunsCount).toBe(1)
      expect(record?.lastHeartbeatAt.getTime()).toBe(t2.getTime())
    })

    it("respects admin-only visibility contract on real database records", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-visibility`
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "idle",
        activeRunsCount: 0,
      })

      const adminOverview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })
      expect(adminOverview.workerId).toBe(workerId)
      expect(adminOverview.record?.workerId).toBe(workerId)

      const readerOverview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: false,
      })
      expect(readerOverview.workerId).toBeNull()
      expect(readerOverview.record).toBeNull()
    })

    it("Problem 1 & 2: late startup heartbeat (allowOfflineOverwrite: true) cannot overwrite 'offline' after shutdown in PostgreSQL", async () => {
      const { prisma } = await import("@/server/db")
      const workerId = `${testWorkerPrefix}-late-startup-db`
      const tStartup = new Date(Date.now() - 3000)

      // 1. Worker was marked offline at tShutdown
      const tShutdown = new Date(Date.now() - 1000)
      await markWorkerOffline(prisma, workerId)

      // Set explicit shutdown timestamp
      await prisma.crawlWorkerHeartbeat.update({
        where: { workerId },
        data: {
          status: "offline",
          lastHeartbeatAt: tShutdown,
        },
      })

      // 2. Delayed startup heartbeat initiated at tStartup (tStartup < tShutdown) arrives
      // with allowOfflineOverwrite: true
      await recordWorkerHeartbeat(prisma, {
        workerId,
        status: "idle",
        activeRunsCount: 0,
        heartbeatAt: tStartup,
        allowOfflineOverwrite: true,
      })

      // 3. Fencing check: offline status MUST NOT be overwritten!
      const record = await prisma.crawlWorkerHeartbeat.findUnique({
        where: { workerId },
      })
      expect(record?.status).toBe("offline")
      expect(record?.lastHeartbeatAt.getTime()).toBe(tShutdown.getTime())

      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })
      expect(overview.status).toBe("offline")
    })

    it("Problem 1 & 2: multiple workers with timing skew between DB runs and heartbeat active counts", async () => {
      const { prisma } = await import("@/server/db")
      const w1 = `${testWorkerPrefix}-skew-w1`
      const w2 = `${testWorkerPrefix}-skew-w2`

      // Two live workers reporting idle (activeRunsCount = 0)
      await recordWorkerHeartbeat(prisma, {
        workerId: w1,
        status: "idle",
        activeRunsCount: 0,
      })
      await recordWorkerHeartbeat(prisma, {
        workerId: w2,
        status: "idle",
        activeRunsCount: 0,
      })

      // DB has running runs from an orphaned prior worker across available sources
      // (one active run per source enforced by crawl_source_runs_one_active_per_source_idx)
      const sources = await prisma.promptSource.findMany({ take: 3 })
      for (let i = 0; i < sources.length; i++) {
        const batch = await prisma.crawlBatch.create({
          data: {
            mode: "check_new",
            status: "running",
          },
        })
        createdBatchIds.push(batch.id)

        await prisma.crawlSourceRun.create({
          data: {
            batchId: batch.id,
            sourceId: sources[i].id,
            mode: "check_new",
            status: "running",
            workerId: `${testWorkerPrefix}-orphaned-${i}`,
            heartbeatAt: new Date(Date.now() - 3600_000),
          },
        })
      }

      // Overview status MUST be 'idle' because all living workers are idle!
      const overview = await resolveCrawlerWorkerOverview(prisma, {
        viewerIsAdmin: true,
      })
      expect(overview.status).toBe("idle")
      expect(overview.isAlive).toBe(true)
      expect(overview.activeRunsCount).toBe(0)
      expect(overview.aliveWorkersCount).toBe(2)
      if (sources.length > 0) {
        expect(overview.dbRunningRunsCount).toBeGreaterThanOrEqual(sources.length)
      }
    })

    it("real process shutdown: OS child process exits cleanly with code 0 on IPC shutdown with personal_workspace_test", async () => {
      const { fork } = await import("node:child_process")
      const path = await import("node:path")
      const scriptPath = path.resolve(process.cwd(), "worker/prompts-main.ts")
      const testDbUrl = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL ?? ""

      const child = fork(scriptPath, [], {
        env: {
          ...process.env,
          DATABASE_URL: testDbUrl,
          PROMPT_WORKER_POLL_INTERVAL_MS: "200",
          PROMPT_WORKER_HEARTBEAT_INTERVAL_MS: "200",
        },
        execArgv: ["--conditions=react-server", "--import", "tsx"],
        stdio: "pipe",
      })

      let started = false
      let spawnedWorkerId: string | null = null

      child.stdout?.on("data", (data) => {
        const text = String(data)
        const match = text.match(/Starting worker (prompts-worker-[a-zA-Z0-9]+)/)
        if (match) {
          spawnedWorkerId = match[1]
          started = true
        }
      })

      // Wait up to 5s for worker to start
      const startWait = Date.now()
      while (!started && Date.now() - startWait < 5000) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      expect(started).toBe(true)
      expect(spawnedWorkerId).toBeTruthy()

      // Send graceful IPC shutdown request
      const exitPromise = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
        child.on("exit", (code, signal) => {
          resolve({ code, signal })
        })
      })

      child.send("shutdown")

      const exitResult = await Promise.race([
        exitPromise,
        new Promise<{ code: number | null; signal: string | null }>((_, reject) =>
          setTimeout(() => reject(new Error("Child process failed to exit within 5s")), 5000)
        ),
      ])

      expect(exitResult.code).toBe(0)

      // Verify in database: the spawned worker record was marked offline during shutdown
      const { prisma } = await import("@/server/db")
      if (spawnedWorkerId) {
        const record = await prisma.crawlWorkerHeartbeat.findUnique({
          where: { workerId: spawnedWorkerId },
        })
        expect(record?.status).toBe("offline")
      }
    })

    it("real process failure: CLI entrypoint exits with code 1 when fatal error occurs in child process", async () => {
      const { fork } = await import("node:child_process")
      const path = await import("node:path")
      const scriptPath = path.resolve(process.cwd(), "worker/prompts-main.ts")
      const testDbUrl = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL ?? ""

      const child = fork(scriptPath, ["--simulate-fatal-error"], {
        env: {
          ...process.env,
          DATABASE_URL: testDbUrl,
        },
        execArgv: ["--conditions=react-server", "--import", "tsx"],
        stdio: "pipe",
      })

      let stderrOutput = ""
      child.stderr?.on("data", (data) => {
        stderrOutput += String(data)
      })

      const exitPromise = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
        child.on("exit", (code, signal) => {
          resolve({ code, signal })
        })
      })

      const exitResult = await Promise.race([
        exitPromise,
        new Promise<{ code: number | null; signal: string | null }>((_, reject) =>
          setTimeout(() => reject(new Error("Child process failed to exit within 5s")), 5000)
        ),
      ])

      // When worker fails, CLI entrypoint MUST exit with non-zero exit code (1), NOT 0!
      expect(exitResult.code).toBe(1)
      expect(stderrOutput).toContain("[prompt-worker] Fatal error:")
      expect(stderrOutput).toContain("Simulated fatal error in prompt worker")
    })

    it("real process failure: CLI entrypoint exits with code 1 when DATABASE_URL is missing", async () => {
      const { fork } = await import("node:child_process")
      const path = await import("node:path")
      const scriptPath = path.resolve(process.cwd(), "worker/prompts-main.ts")

      const child = fork(scriptPath, [], {
        env: {
          ...process.env,
          DATABASE_URL: "",
        },
        execArgv: ["--conditions=react-server", "--import", "tsx"],
        stdio: "pipe",
      })

      let stderrOutput = ""
      child.stderr?.on("data", (data) => {
        stderrOutput += String(data)
      })

      const exitPromise = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
        child.on("exit", (code, signal) => {
          resolve({ code, signal })
        })
      })

      const exitResult = await Promise.race([
        exitPromise,
        new Promise<{ code: number | null; signal: string | null }>((_, reject) =>
          setTimeout(() => reject(new Error("Child process failed to exit within 5s")), 5000)
        ),
      ])

      expect(exitResult.code).toBe(1)
      expect(stderrOutput).toContain("DATABASE_URL is required")
    })
  }
)
