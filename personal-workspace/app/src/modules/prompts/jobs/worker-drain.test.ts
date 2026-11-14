import { randomUUID } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"

import { startPromptWorker } from "../../../../worker/prompts-main"

describe("Prompt Worker graceful drain & disconnect ordering", () => {
  it("waits for active pipeline & async callbacks to completely drain BEFORE calling db.$disconnect()", async () => {
    const events: string[] = []
    let releaseCallback: () => void = () => {}
    const callbackGate = new Promise<void>((resolve) => {
      releaseCallback = resolve
    })
    let pipelineStartedResolve: () => void = () => {}
    const pipelineStarted = new Promise<void>((resolve) => {
      pipelineStartedResolve = resolve
    })

    let claimCallCount = 0
    let disconnectCount = 0

    const mockDb = {
      crawlWorkItem: {
        findMany: async () => [],
        updateMany: async () => ({ count: 0 }),
      },
      crawlSourceRun: {
        updateMany: async () => ({ count: 0 }),
        findMany: async () => {
          claimCallCount++
          if (claimCallCount === 1) {
            return [
              {
                id: `run-${randomUUID()}`,
                sourceId: "src-1",
                mode: "incremental_sync",
              },
            ]
          }
          return []
        },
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
        disconnectCount++
        events.push("db_disconnect")
      }),
    } as unknown as PrismaClient

    const shutdownController = new AbortController()
    let callbackCompleted = false

    const workerPromise = startPromptWorker({
      db: mockDb,
      disconnectOnExit: true,
      singlePass: false,
      enableScheduler: false,
      pollIntervalMs: 50,
      signal: shutdownController.signal,
      runPipeline: async (_db, opts) => {
        events.push("pipeline_started")
        pipelineStartedResolve()

        // Simulate pipeline awaiting slow async DB callback even after abort triggers
        await new Promise<void>((resolve) => {
          if (opts.signal?.aborted) {
            resolve()
          } else {
            opts.signal?.addEventListener("abort", () => resolve(), {
              once: true,
            })
          }
        })

        events.push("awaiting_slow_callback")
        await callbackGate
        callbackCompleted = true
        events.push("callback_completed")
        return "cancelled"
      },
    })

    await pipelineStarted
    shutdownController.abort()

    // Yield multiple event-loop turns: worker loop has exited, MUST NOT disconnect yet!
    await new Promise((r) => setTimeout(r, 80))
    expect(callbackCompleted).toBe(false)
    expect(disconnectCount).toBe(0)
    expect(events).not.toContain("db_disconnect")

    // Release slow callback -> worker completes drain THEN disconnects DB
    releaseCallback()
    await workerPromise

    expect(callbackCompleted).toBe(true)
    expect(disconnectCount).toBe(1)
    expect(events.indexOf("callback_completed")).toBeLessThan(
      events.indexOf("db_disconnect")
    )
  })
})
