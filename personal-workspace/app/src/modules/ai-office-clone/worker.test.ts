import { describe, it, expect, vi } from "vitest"
import { startAiOfficeCloneWorker } from "./worker"
import type { PrismaClient } from "@/generated/prisma/client"
import type { PgBoss } from "pg-boss"

describe("AI Office Clone Worker", () => {
  it("initializes worker, runs initial reaper pass, and registers queue on pg-boss", async () => {
    const findDeployments = vi.fn().mockResolvedValue([])
    const mockDb = {
      aiOfficeCloneTask: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneAgentRun: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneDeployment: { findMany: findDeployments },
      aiOfficeCloneRelease: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaClient

    const mockWork = vi.fn().mockResolvedValue("handler-id")
    const mockOffWork = vi.fn().mockResolvedValue(undefined)
    const mockBoss = {
      work: mockWork,
      offWork: mockOffWork,
    } as unknown as PgBoss

    const worker = await startAiOfficeCloneWorker({
      db: mockDb,
      boss: mockBoss,
      singlePass: true,
    })

    expect(findDeployments).toHaveBeenCalledOnce() // stale deployments are reaped on startup
    expect(mockWork).toHaveBeenCalledWith(
      "ai-office-clone",
      expect.objectContaining({ groupConcurrency: 5 }),
      expect.any(Function)
    )

    await worker.stop()
    expect(mockOffWork).toHaveBeenCalledWith("ai-office-clone")
  })
})
