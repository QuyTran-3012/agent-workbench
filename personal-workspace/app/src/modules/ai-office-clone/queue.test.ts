import { describe, it, expect, vi } from "vitest"
import {
  buildAiOfficeCloneJobPayload,
  enqueueAiOfficeCloneJob,
} from "./queue"
import { AI_OFFICE_CLONE_QUEUE } from "@/server/job-queue/types"
import type { PgBoss } from "pg-boss"

describe("AI Office Clone Queue", () => {
  it("builds canonical job payload with version and idempotency key", () => {
    const payload = buildAiOfficeCloneJobPayload({
      projectId: "proj-1",
      taskId: "task-1",
      taskRunId: "run-1",
      attempt: 1,
      idempotencyKey: "idem-key-123",
      stage: "implementation",
    })

    expect(payload.payloadVersion).toBe(1)
    expect(payload.projectId).toBe("proj-1")
    expect(payload.taskId).toBe("task-1")
    expect(payload.taskRunId).toBe("run-1")
    expect(payload.attempt).toBe(1)
    expect(payload.idempotencyKey).toBe("idem-key-123")
    expect(payload.stage).toBe("implementation")
    expect(payload.jobId).toBe("run-1")
  })

  it("handles null or undefined boss gracefully without throwing (durable DB recovery path)", async () => {
    const payload = buildAiOfficeCloneJobPayload({
      projectId: "proj-1",
      taskId: "task-1",
      taskRunId: "run-1",
      attempt: 1,
      idempotencyKey: "idem-key-123",
    })

    const result = await enqueueAiOfficeCloneJob(null, payload)
    expect(result.enqueued).toBe(false)
    expect(result.error).toContain("unavailable")
  })

  it("enqueues job to pg-boss with singletonKey set to idempotencyKey", async () => {
    const mockSend = vi.fn().mockResolvedValue("boss-job-999")
    const mockBoss = {
      send: mockSend,
    } as unknown as PgBoss

    const payload = buildAiOfficeCloneJobPayload({
      projectId: "proj-1",
      taskId: "task-1",
      taskRunId: "run-1",
      attempt: 1,
      idempotencyKey: "idem-singleton-abc",
    })

    const result = await enqueueAiOfficeCloneJob(mockBoss, payload)
    expect(result.enqueued).toBe(true)
    expect(result.jobId).toBe("boss-job-999")

    expect(mockSend).toHaveBeenCalledWith(
      AI_OFFICE_CLONE_QUEUE,
      payload,
      expect.objectContaining({
        singletonKey: "idem-singleton-abc",
        expireInSeconds: 900,
        retryLimit: 3,
      })
    )
  })

  it("catches errors from pg-boss and returns enqueued: false so caller preserves DB state", async () => {
    const mockSend = vi.fn().mockRejectedValue(new Error("Database connection lost"))
    const mockBoss = {
      send: mockSend,
    } as unknown as PgBoss

    const payload = buildAiOfficeCloneJobPayload({
      projectId: "proj-1",
      taskId: "task-1",
      taskRunId: "run-1",
      attempt: 1,
      idempotencyKey: "idem-err",
    })

    const result = await enqueueAiOfficeCloneJob(mockBoss, payload)
    expect(result.enqueued).toBe(false)
    expect(result.error).toBe("Database connection lost")
  })
})
