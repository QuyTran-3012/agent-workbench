import { describe, it, expect, vi } from "vitest"
import { startAiOfficeCloneWorker } from "./worker"
import { FakeTelegramTransport } from "./telegram/transport"
import { getTelegramServiceStatus } from "./telegram/status"
import * as pipelineModule from "./pipeline"
import type { PrismaClient } from "@/generated/prisma/client"
import type { PgBoss } from "pg-boss"

function createBaseMockDb() {
  return {
    aiOfficeCloneTask: { findMany: vi.fn().mockResolvedValue([]) },
    aiOfficeCloneAgentRun: { findMany: vi.fn().mockResolvedValue([]) },
    aiOfficeCloneDeployment: { findMany: vi.fn().mockResolvedValue([]) },
    aiOfficeCloneRelease: { findMany: vi.fn().mockResolvedValue([]) },
  }
}

describe("AI Office Clone Worker", () => {
  it("initializes worker, runs initial reaper pass, and registers queue on pg-boss", async () => {
    const findDeployments = vi.fn().mockResolvedValue([])
    const mockDb = {
      ...createBaseMockDb(),
      aiOfficeCloneDeployment: { findMany: findDeployments },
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

  it("does not start Telegram poller by default (AI_OFFICE_CLONE_TELEGRAM_DISABLED=1)", async () => {
    const mockDb = createBaseMockDb() as unknown as PrismaClient

    const fakeTransport = new FakeTelegramTransport()
    const getUpdatesSpy = vi.spyOn(fakeTransport, "getUpdates")

    const worker = await startAiOfficeCloneWorker({
      db: mockDb,
      singlePass: true,
      telegramTransport: fakeTransport,
      // default: enableTelegram undefined, env not set -> disabled
    })

    const status = getTelegramServiceStatus()
    expect(status.polling).toBe(false)
    expect(getUpdatesSpy).not.toHaveBeenCalled()

    await worker.stop()
  })

  it("starts and stops Telegram poller when enableTelegram is true", async () => {
    const mockDb = createBaseMockDb() as unknown as PrismaClient

    const fakeTransport = new FakeTelegramTransport()

    const worker = await startAiOfficeCloneWorker({
      db: mockDb,
      singlePass: true,
      telegramTransport: fakeTransport,
      enableTelegram: true,
    })

    const status = getTelegramServiceStatus()
    expect(status.enabled).toBe(true)
    expect(status.polling).toBe(true)

    await worker.stop()
    expect(getTelegramServiceStatus().polling).toBe(false)
  })

  it("processes task run job by calling runTaskPipeline without passing resolveStages (F1)", async () => {
    const mockDb = {
      ...createBaseMockDb(),
      aiOfficeCloneTaskRun: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tr-1",
          policySnapshot: {
            workflow: {
              id: "backend-feature",
              version: 1,
              stages: [{ id: "implementation" }],
            },
          },
        }),
      },
    } as unknown as PrismaClient

    let jobHandler: ((job: unknown) => Promise<void>) | undefined
    const mockBoss = {
      work: vi.fn().mockImplementation((_queue, _opts, handler) => {
        jobHandler = handler
        return Promise.resolve("h1")
      }),
      offWork: vi.fn().mockResolvedValue(undefined),
    } as unknown as PgBoss

    const runPipelineSpy = vi.spyOn(pipelineModule, "runTaskPipeline").mockResolvedValue({
      finalState: "COMPLETED",
    })

    const worker = await startAiOfficeCloneWorker({
      db: mockDb,
      boss: mockBoss,
      singlePass: true,
    })

    expect(jobHandler).toBeDefined()
    await jobHandler!([
      {
        id: "j-1",
        name: "ai-office-clone",
        data: { taskRunId: "tr-1", taskId: "t-1" },
      },
    ])

    expect(runPipelineSpy).toHaveBeenCalled()
    const passedOptions = runPipelineSpy.mock.calls[0][1]
    expect(passedOptions.taskRunId).toBe("tr-1")
    expect(passedOptions.resolveStages).toBeUndefined()

    await worker.stop()
  })

  it("when maintenance is enabled, worker calls createQueue, schedule, and work on maintenance queue; and cleans up on stop", async () => {
    const mockDb = {
      ...createBaseMockDb(),
      aiOfficeCloneAuditLog: { create: vi.fn().mockResolvedValue({ id: "audit-1" }) },
    } as unknown as PrismaClient

    const mockCreateQueue = vi.fn().mockResolvedValue(undefined)
    const mockSchedule = vi.fn().mockResolvedValue(undefined)
    const mockWork = vi.fn().mockResolvedValue("handler-id")
    const mockOffWork = vi.fn().mockResolvedValue(undefined)
    const mockUnschedule = vi.fn().mockResolvedValue(undefined)

    const mockBoss = {
      createQueue: mockCreateQueue,
      schedule: mockSchedule,
      work: mockWork,
      offWork: mockOffWork,
      unschedule: mockUnschedule,
    } as unknown as PgBoss

    const worker = await startAiOfficeCloneWorker({
      db: mockDb,
      boss: mockBoss,
      singlePass: true,
      enableMaintenance: true,
      maintenanceCron: "0 4 * * *",
    })

    expect(mockCreateQueue).toHaveBeenCalledWith(
      "ai-office-clone-maintenance",
      expect.objectContaining({ expireInSeconds: 1800 })
    )
    expect(mockSchedule).toHaveBeenCalledWith(
      "ai-office-clone-maintenance",
      "0 4 * * *",
      expect.objectContaining({ action: "retention_dry_run" })
    )
    expect(mockWork).toHaveBeenCalledWith(
      "ai-office-clone-maintenance",
      expect.objectContaining({ localConcurrency: 1 }),
      expect.any(Function)
    )

    await worker.stop()
    expect(mockUnschedule).toHaveBeenCalledWith("ai-office-clone-maintenance")
    expect(mockOffWork).toHaveBeenCalledWith("ai-office-clone-maintenance")
  })

  it("when maintenance is disabled, worker does NOT call createQueue, schedule, or work on maintenance queue", async () => {
    const mockDb = createBaseMockDb() as unknown as PrismaClient

    const mockCreateQueue = vi.fn().mockResolvedValue(undefined)
    const mockSchedule = vi.fn().mockResolvedValue(undefined)
    const mockWork = vi.fn().mockResolvedValue("handler-id")
    const mockOffWork = vi.fn().mockResolvedValue(undefined)
    const mockUnschedule = vi.fn().mockResolvedValue(undefined)

    const mockBoss = {
      createQueue: mockCreateQueue,
      schedule: mockSchedule,
      work: mockWork,
      offWork: mockOffWork,
      unschedule: mockUnschedule,
    } as unknown as PgBoss

    const worker = await startAiOfficeCloneWorker({
      db: mockDb,
      boss: mockBoss,
      singlePass: true,
      enableMaintenance: false,
    })

    expect(mockCreateQueue).not.toHaveBeenCalled()
    expect(mockSchedule).not.toHaveBeenCalled()
    expect(mockWork).toHaveBeenCalledTimes(1)
    expect(mockWork).toHaveBeenCalledWith("ai-office-clone", expect.anything(), expect.anything())

    await worker.stop()
    expect(mockUnschedule).not.toHaveBeenCalled()
    expect(mockOffWork).not.toHaveBeenCalledWith("ai-office-clone-maintenance")
  })
})
