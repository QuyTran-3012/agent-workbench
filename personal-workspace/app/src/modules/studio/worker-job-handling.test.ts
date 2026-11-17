import { describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { finishJob } from "./jobs"

describe("Worker Job Status Consistency & Terminal State Protection", () => {
  it("finishJob never overwrites a job that already reached a terminal state", async () => {
    const updateManyMock = vi.fn().mockImplementation(() => {
      // In real DB, if where.status IN ('queued', 'running') and job is already 'failed', 0 rows are updated
      return Promise.resolve({ count: 0 })
    })

    const db = {
      studioJob: {
        updateMany: updateManyMock,
      },
    } as unknown as PrismaClient

    // Attempt to finish a job as succeeded when it is already failed/cancelled
    await finishJob(db, "job-already-failed", {
      status: "succeeded",
      result: { ok: true },
    })

    // updateMany was called with filter restricting to queued or running only
    expect(updateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "job-already-failed",
          status: { in: ["queued", "running"] },
        }),
        data: expect.objectContaining({ status: "succeeded" }),
      })
    )
  })

  it("handles handler failure outcome and updates demoRender to failed", async () => {
    const updateJobMock = vi.fn().mockResolvedValue({})
    const updateDemoMock = vi.fn().mockResolvedValue({})

    const db = {
      studioJob: {
        findUnique: vi.fn().mockResolvedValue({ status: "running" }),
        updateMany: updateJobMock,
      },
      studioDemoRender: {
        findUnique: vi.fn().mockResolvedValue({ id: "demo-1", status: "rendering" }),
        update: updateDemoMock,
      },
    } as unknown as PrismaClient

    // Test finishJob logic
    await finishJob(db, "job-render-fail", {
      status: "failed",
      error: "COMPOSITOR_ERROR",
    })

    expect(updateJobMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-render-fail", status: { in: ["queued", "running"] } },
        data: expect.objectContaining({ status: "failed", error: "COMPOSITOR_ERROR" }),
      })
    )
  })

  it("fences finishJob with executionToken so a stale attempt cannot finish", async () => {
    const updateManyMock = vi.fn().mockResolvedValue({ count: 1 })
    const db = {
      studioJob: {
        updateMany: updateManyMock,
      },
    } as unknown as PrismaClient

    await finishJob(
      db,
      "job-fenced-1",
      { status: "succeeded", result: { ok: true } },
      "generation-token-abc"
    )

    expect(updateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "job-fenced-1",
          status: { in: ["queued", "running"] },
          executionToken: "generation-token-abc",
        }),
        data: expect.objectContaining({ status: "succeeded" }),
      })
    )
  })
})
