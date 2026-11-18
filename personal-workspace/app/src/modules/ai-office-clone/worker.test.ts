import { describe, it, expect, vi } from "vitest"
import { startAiOfficeCloneWorker } from "./worker"
import { FakeTelegramTransport } from "./telegram/transport"
import { getTelegramServiceStatus } from "./telegram/status"
import * as pipelineModule from "./pipeline"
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

  it("does not start Telegram poller by default (AI_OFFICE_CLONE_TELEGRAM_DISABLED=1)", async () => {
    const mockDb = {
      aiOfficeCloneTask: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneAgentRun: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaClient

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
    const mockDb = {
      aiOfficeCloneTask: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneAgentRun: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaClient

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
      aiOfficeCloneTask: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneAgentRun: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneDeployment: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneRelease: { findMany: vi.fn().mockResolvedValue([]) },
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
})
