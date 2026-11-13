import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { createPipelineSSEStream } from "./sse-stream"
import { notifyPipelineEvent } from "./postgres-notifier"
import { getRealtimeHub } from "./event-hub"
import { getCrawlBatchDetail } from "@/modules/prompts/jobs/queries"
import { ensurePromptSources } from "@/modules/prompts/data/sources"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `realtime-e2e-${randomUUID()}`

describe.skipIf(!enabled)("Crawl Realtime SSE Integration End-to-End", () => {
  let sourceId: string
  let batchId: string
  let sourceRunId: string

  beforeAll(async () => {
    await ensurePromptSources(prisma)
    const sources = await prisma.promptSource.findMany({ take: 1 })
    if (sources.length === 0) {
      throw new Error("PROMPT_SOURCES_NOT_FOUND")
    }
    sourceId = sources[0]!.id

    // Create an isolated test batch in running status
    const batch = await prisma.crawlBatch.create({
      data: {
        mode: "check_new",
        triggerType: "manual",
        status: "running",
        startedAt: new Date(),
        discoveredCount: 5,
        processedCount: 0,
        sourceRuns: {
          create: [
            {
              sourceId,
              mode: "check_new",
              status: "running",
              phase: "extraction",
              startedAt: new Date(),
              discoveredCount: 5,
              processedCount: 0,
            },
          ],
        },
      },
      include: {
        sourceRuns: true,
      },
    })

    batchId = batch.id
    sourceRunId = batch.sourceRuns[0]!.id
  })

  afterAll(async () => {
    await getRealtimeHub().close()
    if (batchId) {
      await prisma.crawlWorkItem.deleteMany({
        where: { sourceRunId },
      }).catch(() => {})
      await prisma.crawlEvent.deleteMany({
        where: { batchId },
      }).catch(() => {})
      await prisma.crawlSourceRun.deleteMany({
        where: { batchId },
      }).catch(() => {})
      await prisma.crawlBatch.deleteMany({
        where: { id: batchId },
      }).catch(() => {})
    }
  })

  it("streams initial state, receives progress notifications, and closes on completion", async () => {
    const ac = new AbortController()
    const req = new Request(`http://localhost/api/resources/crawling-data/jobs/${batchId}/events`, {
      signal: ac.signal,
    })

    const fetchSnapshot = async () => {
      const b = await getCrawlBatchDetail(prisma, batchId)
      if (!b) return null
      return {
        data: { batch: b },
        isTerminal: b.progress.isTerminal,
      }
    }

    const response = createPipelineSSEStream({
      req,
      scope: "crawl_batch",
      channelId: batchId,
      fetchSnapshot,
      throttleMs: 50, // Short throttle for integration test speed
      heartbeatMs: 30_000,
      fallbackPollMs: 30_000,
    })

    const reader = response.body?.getReader()
    expect(reader).toBeDefined()
    const decoder = new TextDecoder()

    // 1. First frame must be init with running status
    const chunk1 = await reader!.read()
    const text1 = decoder.decode(chunk1.value)
    expect(text1).toContain("event: init")
    expect(text1).toContain('"status":"running"')
    expect(text1).toContain('"discoveredCount":5')

    // 2. Simulate worker progress in DB
    await prisma.crawlBatch.update({
      where: { id: batchId },
      data: {
        processedCount: 3,
        updatedAt: new Date(),
      },
    })
    await prisma.crawlSourceRun.update({
      where: { id: sourceRunId },
      data: {
        processedCount: 3,
        updatedAt: new Date(),
      },
    })

    // Emit notification via PG NOTIFY and in-process hub
    const progressNotif = {
      scope: "crawl_batch",
      channelId: batchId,
      eventType: "progress" as const,
      timestamp: new Date().toISOString(),
    }
    await notifyPipelineEvent(prisma, progressNotif)
    getRealtimeHub().dispatch(progressNotif)

    // 3. Reader should receive throttled update frame
    const chunk2 = await reader!.read()
    const text2 = decoder.decode(chunk2.value)
    expect(text2).toContain("event: update")
    expect(text2).toContain('"processedCount":3')

    // 4. Simulate worker completing the batch
    await prisma.crawlBatch.update({
      where: { id: batchId },
      data: {
        status: "succeeded",
        processedCount: 5,
        finishedAt: new Date(),
      },
    })
    await prisma.crawlSourceRun.update({
      where: { id: sourceRunId },
      data: {
        status: "succeeded",
        processedCount: 5,
        finishedAt: new Date(),
      },
    })

    const completeNotif = {
      scope: "crawl_batch",
      channelId: batchId,
      eventType: "completed" as const,
      timestamp: new Date().toISOString(),
    }
    await notifyPipelineEvent(prisma, completeNotif)
    getRealtimeHub().dispatch(completeNotif)

    // 5. Reader should receive update then complete and stream finishes
    const chunk3 = await reader!.read()
    const text3 = decoder.decode(chunk3.value)
    expect(text3).toContain("event: update")
    expect(text3).toContain('"status":"succeeded"')

    const chunk4 = await reader!.read()
    const text4 = decoder.decode(chunk4.value)
    expect(text4).toContain("event: complete")
    expect(text4).toContain('"status":"succeeded"')

    // Stream is now closed by server
    const chunkFinal = await reader!.read()
    expect(chunkFinal.done).toBe(true)

    reader!.releaseLock()
    ac.abort()
  })
})
