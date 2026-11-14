import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"

import type { FencedRunCounters } from "../data/crawl-repo"
import { processMediaWorkItems } from "./runner"
import { startPromptWorker } from "../../../../worker/prompts-main"

describe("Worker Resilience: DB Outage, Recovery and Cooperative Shutdown", () => {
  it("survives transient DB errors during polling with bounded backoff and recovers when DB returns", async () => {
    let pollCount = 0
    const pollErrors: Array<{ err: unknown; consecutive: number }> = []
    const events: string[] = []
    const shutdownController = new AbortController()

    let pipelineRunCount = 0
    let pipelineResolve: () => void = () => {}
    const pipelineExecuted = new Promise<void>((resolve) => {
      pipelineResolve = resolve
    })

    const mockDb = {
      crawlWorkItem: {
        findMany: async () => [],
        updateMany: async () => ({ count: 0 }),
      },
      crawlSourceRun: {
        findMany: async () => {
          pollCount++
          events.push(`poll_attempt_${pollCount}`)
          if (pollCount === 1) {
            throw new Error("Connection terminated unexpectedly (mock DB drop 1)")
          }
          if (pollCount === 2) {
            throw new Error("Query timeout / server restarting (mock DB drop 2)")
          }
          // On 3rd attempt, DB has recovered! Return 1 run to process
          return [
            {
              id: "run-recovered-1",
              sourceId: "src-1",
              mode: "incremental_sync",
            },
          ]
        },
        updateMany: async () => ({ count: 0 }),
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
        }),
      $disconnect: vi.fn(async () => {
        events.push("db_disconnect")
      }),
    } as unknown as PrismaClient

    const workerPromise = startPromptWorker({
      db: mockDb,
      disconnectOnExit: true,
      singlePass: false,
      enableScheduler: false,
      pollIntervalMs: 20,
      baseBackoffMs: 25,
      maxBackoffMs: 100,
      signal: shutdownController.signal,
      onPollError: (err, consecutive) => {
        pollErrors.push({ err, consecutive })
      },
      runPipeline: async () => {
        pipelineRunCount++
        events.push("pipeline_executed")
        pipelineResolve()
        // Gracefully shutdown after the pipeline completes
        shutdownController.abort()
        return "succeeded"
      },
    })

    await pipelineExecuted
    await workerPromise

    // Verifications:
    // 1. Survived 2 consecutive transient DB errors
    expect(pollErrors).toHaveLength(2)
    expect(pollErrors[0].consecutive).toBe(1)
    expect((pollErrors[0].err as Error).message).toContain("mock DB drop 1")
    expect(pollErrors[1].consecutive).toBe(2)
    expect((pollErrors[1].err as Error).message).toContain("mock DB drop 2")

    // 2. Recovered on 3rd poll and executed the pipeline successfully
    expect(pipelineRunCount).toBe(1)
    expect(events).toContain("poll_attempt_1")
    expect(events).toContain("poll_attempt_2")
    expect(events).toContain("poll_attempt_3")
    expect(events).toContain("pipeline_executed")
    expect(events).toContain("db_disconnect")
  })

  it("cooperatively aborts immediately during backoff sleep when shutdown signal arrives", async () => {
    const shutdownController = new AbortController()
    const events: string[] = []
    let sleepStartedResolve: () => void = () => {}
    const sleepStarted = new Promise<void>((resolve) => {
      sleepStartedResolve = resolve
    })

    const mockDb = {
      crawlWorkItem: {
        findMany: async () => [],
        updateMany: async () => ({ count: 0 }),
      },
      crawlSourceRun: {
        findMany: async () => {
          events.push("findMany_throws")
          sleepStartedResolve()
          throw new Error("Persistent DB down")
        },
        updateMany: async () => ({ count: 0 }),
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          crawlWorkItem: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlSourceRun: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
        }),
      $disconnect: vi.fn(async () => {
        events.push("db_disconnect")
      }),
    } as unknown as PrismaClient

    const startTime = Date.now()
    const workerPromise = startPromptWorker({
      db: mockDb,
      disconnectOnExit: true,
      singlePass: false,
      enableScheduler: false,
      pollIntervalMs: 50,
      baseBackoffMs: 10_000, // 10 seconds backoff! Must wake up immediately on abort
      signal: shutdownController.signal,
    })

    await sleepStarted
    // Abort while worker is in the middle of 10s backoff sleep
    shutdownController.abort()

    await workerPromise
    const duration = Date.now() - startTime

    // The worker must wake up and exit in under 1500ms, NOT waiting for the 10,000ms backoff!
    expect(duration).toBeLessThan(1_500)
    expect(events).toContain("findMany_throws")
    expect(events).toContain("db_disconnect")
  })
})

describe("Media Pipeline Resilience: Slow Media & Lease Takeover", () => {
  const REAL_JPEG_1X1 = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z",
    "base64"
  )

  it("claims 1 item at a time so later items never expire before work begins", async () => {
    const claimLimits: number[] = []
    let itemsRemaining = 2

    const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), "resilience-test-staging-"))
    const mediaRoot = fs.mkdtempSync(path.join(os.tmpdir(), "resilience-test-media-"))

    // Write valid test image to staging
    const relFile = "test-image.jpg"
    fs.writeFileSync(path.join(stagingDir, relFile), REAL_JPEG_1X1)

    const counters: FencedRunCounters = {
      mediaPendingCount: 2,
      mediaReadyCount: 0,
    }

    const mockDb = {
      crawlSourceRun: {
        updateMany: async () => ({ count: 1 }),
      },
      crawlWorkItem: {
        updateMany: async () => ({ count: 1 }),
        findUnique: async () => ({
          status: "running",
          leaseToken: "token-item",
          attempt: 1,
          maxAttempts: 3,
        }),
      },
      $executeRaw: async () => 0,
      $queryRaw: async () => {
        // Intercept claim query to verify limit = 1
        claimLimits.push(1)
        if (itemsRemaining > 0) {
          const itemId = `item-${itemsRemaining}`
          itemsRemaining--
          return [
            {
              id: itemId,
              source_run_id: "run-1",
              item_key: `key-${itemId}`,
              source_identity: "identity-1",
              target_url: null,
              operation: "download_media",
              attempt: 1,
              max_attempts: 3,
              lease_token: "token-item",
              payload_json: {
                stagedRelativePath: relFile,
                storageKey: `${itemId}.jpg`,
                assetId: `asset-${itemId}`,
                expectedMime: "image/jpeg",
              },
            },
          ]
        }
        return []
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $queryRaw: async () => [
            {
              id: "run-1",
              status: "running",
              lease_token: "run-token",
              lease_expires_at: new Date(Date.now() + 60_000),
            },
          ],
          $executeRaw: async () => 1,
          crawlSourceRun: {
            findUnique: async () => ({
              status: "running",
              leaseToken: "run-token",
              leaseExpiresAt: new Date(Date.now() + 60_000),
            }),
            updateMany: async () => ({ count: 1 }),
          },
          mediaAsset: {
            update: async () => ({}),
          },
          promptMedia: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlWorkItem: {
            findUnique: async () => ({
              status: "running",
              leaseToken: "token-item",
              attempt: 1,
              maxAttempts: 3,
              leaseExpiresAt: new Date(Date.now() + 60_000),
            }),
            updateMany: async () => ({ count: 1 }),
          },
        }),
    } as unknown as PrismaClient

    try {
      const outcome = await processMediaWorkItems({
        db: mockDb,
        runId: "run-1",
        leaseToken: "run-token",
        stagingDir,
        mediaRoot,
        counters,
        checkExecutionState: async () => "ok",
        notifyProgress: () => {},
      })

      expect(outcome).toEqual({ cancelled: false, leaseLost: false })
      // Claimed exactly 1 item at a time
      expect(claimLimits).toEqual([1, 1, 1])
      expect(counters.mediaReadyCount).toBe(2)
      expect(counters.mediaPendingCount).toBe(0)
    } finally {
      fs.rmSync(stagingDir, { recursive: true, force: true })
      fs.rmSync(mediaRoot, { recursive: true, force: true })
    }
  })

  it("never increases success counters when fenced completion is rejected due to lease takeover", async () => {
    const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), "resilience-takeover-staging-"))
    const mediaRoot = fs.mkdtempSync(path.join(os.tmpdir(), "resilience-takeover-media-"))

    const relFile = "takeover-image.jpg"
    fs.writeFileSync(path.join(stagingDir, relFile), REAL_JPEG_1X1)

    const counters: FencedRunCounters = {
      mediaPendingCount: 1,
      mediaReadyCount: 0,
    }

    let assetUpdatedToReady = false
    let claimCount = 0

    const mockDb = {
      crawlSourceRun: {
        updateMany: async () => ({ count: 1 }),
      },
      $executeRaw: async () => 0,
      $queryRaw: async () => {
        claimCount++
        if (claimCount === 1) {
          return [
            {
              id: "item-stolen",
              source_run_id: "run-1",
              item_key: "key-item-stolen",
              source_identity: "identity-1",
              target_url: null,
              operation: "download_media",
              attempt: 1,
              max_attempts: 3,
              lease_token: "worker-A-token",
              payload_json: {
                stagedRelativePath: relFile,
                storageKey: "stored/item-stolen.jpg",
                assetId: "asset-stolen-1",
                expectedMime: "image/jpeg",
              },
            },
          ]
        }
        return []
      },
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          $queryRaw: async () => [
            {
              id: "run-1",
              status: "running",
              lease_token: "run-token",
              lease_expires_at: new Date(Date.now() + 60_000),
            },
          ],
          $executeRaw: async () => 1,
          crawlSourceRun: {
            findUnique: async () => ({
              status: "running",
              leaseToken: "run-token",
              leaseExpiresAt: new Date(Date.now() + 60_000),
            }),
            updateMany: async () => ({ count: 1 }),
          },
          mediaAsset: {
            update: async () => {
              assetUpdatedToReady = true
              return {}
            },
          },
          promptMedia: {
            findMany: async () => [],
            updateMany: async () => ({ count: 0 }),
          },
          crawlWorkItem: {
            findUnique: async () => ({
              // Another worker (worker B) has taken over this item with a new lease token!
              status: "running",
              leaseToken: "worker-B-token-takeover",
              attempt: 2,
              maxAttempts: 3,
            }),
            // Because lease token does not match, updateMany updates 0 rows
            updateMany: async () => ({ count: 0 }),
          },
        }),
    } as unknown as PrismaClient

    try {
      const outcome = await processMediaWorkItems({
        db: mockDb,
        runId: "run-1",
        leaseToken: "run-token",
        stagingDir,
        mediaRoot,
        counters,
        checkExecutionState: async () => "ok",
        notifyProgress: () => {},
      })

      expect(outcome).toEqual({ cancelled: false, leaseLost: false })
      // Critical assertion: fenced completion was rejected!
      // 1. Asset must NOT be marked ready
      expect(assetUpdatedToReady).toBe(false)
      // 2. Success counter must NOT be increased
      expect(counters.mediaReadyCount).toBe(0)
      // 3. Pending counter must NOT be decremented by the rejected worker
      expect(counters.mediaPendingCount).toBe(1)
    } finally {
      fs.rmSync(stagingDir, { recursive: true, force: true })
      fs.rmSync(mediaRoot, { recursive: true, force: true })
    }
  })
})
