"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/server/db"
import { requirePromptsAdminPage } from "@/modules/prompts/access"
import {
  createCrawlBatch,
  cancelCrawlBatch,
  retryFailedWorkItems,
} from "@/modules/prompts/jobs/actions"
import { updatePromptSourceConfig } from "@/modules/prompts/data/sources"
import { generateAndPersistLegacyImportPreview } from "@/modules/prompts/import/manifest"
import { confirmLegacyImportBatch } from "@/modules/prompts/import/confirm"
import type { CrawlMode, PromptSourceKey } from "@/modules/prompts/data/types"
import type {
  ConfirmLegacyImportInput,
  LegacyImportEnqueueResult,
  LegacyImportPreviewDTO,
} from "@/modules/prompts/import/types"

export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string }

export async function triggerCrawlAction(
  mode: CrawlMode,
  sourceIds: string[]
): Promise<ActionResult<{ batchId: string }>> {
  try {
    const viewer = await requirePromptsAdminPage()
    const result = await createCrawlBatch(prisma, {
      mode,
      triggerType: "manual",
      sourceIds,
      triggeredById: viewer.id,
    })

    let batchId: string
    if (result.status === "created") {
      batchId = result.batchId
    } else if (result.status === "duplicate_idempotency") {
      batchId = result.existingBatchId
    } else {
      return {
        ok: false,
        error: "A crawl run is already scheduled for this slot",
      }
    }

    revalidatePath("/resources/crawling-data")
    revalidatePath("/resources/crawling-data/sources")
    revalidatePath("/resources/crawling-data/jobs")

    return { ok: true, data: { batchId } }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to trigger crawl",
    }
  }
}

export async function cancelCrawlBatchAction(
  batchId: string,
  reason?: string
): Promise<ActionResult> {
  try {
    const viewer = await requirePromptsAdminPage()
    await cancelCrawlBatch(prisma, batchId, viewer.id, reason)

    revalidatePath("/resources/crawling-data")
    revalidatePath("/resources/crawling-data/jobs")
    revalidatePath(`/resources/crawling-data/jobs/${batchId}`)

    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to cancel batch",
    }
  }
}

export async function retryFailedWorkItemsAction(
  sourceRunId: string,
  itemIds?: string[],
  batchId?: string
): Promise<ActionResult<{ retriedCount: number; batchId?: string }>> {
  try {
    const viewer = await requirePromptsAdminPage()
    const result = await retryFailedWorkItems(prisma, {
      sourceRunId,
      itemIds,
      actorId: viewer.id,
    })

    revalidatePath("/resources/crawling-data/jobs")
    if (batchId) {
      revalidatePath(`/resources/crawling-data/jobs/${batchId}`)
    }

    return { ok: true, data: { retriedCount: result.retriedCount, batchId: result.batchId } }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to retry work items",
    }
  }
}

export async function retryAllBatchErrorsAction(
  batchId: string
): Promise<ActionResult<{ totalRetried: number }>> {
  try {
    const viewer = await requirePromptsAdminPage()
    const failedRuns = await prisma.crawlSourceRun.findMany({
      where: {
        batchId,
        status: { in: ["failed", "partial"] },
      },
      select: { id: true },
    })

    let totalRetried = 0
    for (const run of failedRuns) {
      const items = await prisma.crawlWorkItem.findMany({
        where: { sourceRunId: run.id, status: "failed" }, select: { id: true, operation: true },
      })
      for (const media of [true, false]) {
        const ids = items.filter((item) => (item.operation === "download_media") === media).map((item) => item.id)
        if (!ids.length) continue
        const res = await retryFailedWorkItems(prisma, { sourceRunId: run.id, itemIds: ids, actorId: viewer.id })
        totalRetried += res.retriedCount
      }
    }

    revalidatePath("/resources/crawling-data/jobs")
    revalidatePath(`/resources/crawling-data/jobs/${batchId}`)

    return { ok: true, data: { totalRetried } }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to retry all batch errors",
    }
  }
}

export async function togglePromptSourceAction(
  sourceKey: PromptSourceKey,
  enabled: boolean
): Promise<ActionResult> {
  try {
    await requirePromptsAdminPage()
    await updatePromptSourceConfig(prisma, sourceKey, { enabled })

    revalidatePath("/resources/crawling-data")
    revalidatePath("/resources/crawling-data/sources")

    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update source enabled state",
    }
  }
}

export async function updatePromptSourceScheduleAction(
  sourceKey: PromptSourceKey,
  input: {
    scheduleEnabled?: boolean
    scheduleHour?: number | null
    scheduleMinute?: number | null
    scheduleCron?: string | null
    scheduleTimezone?: string
    downloadImagesOnSync?: boolean
  }
): Promise<ActionResult> {
  try {
    await requirePromptsAdminPage()
    await updatePromptSourceConfig(prisma, sourceKey, input)

    revalidatePath("/resources/crawling-data/sources")
    revalidatePath("/resources/crawling-data")

    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update source schedule config",
    }
  }
}

export type ExecuteLegacyImportActionData = {
  batchId: string
  manifestId: string
  totalItems: number
  status: LegacyImportEnqueueResult["status"]
}

export async function runLegacyImportDryRunAction(
  sourceKey: PromptSourceKey
): Promise<ActionResult<LegacyImportPreviewDTO>> {
  try {
    await requirePromptsAdminPage()
    const preview = await generateAndPersistLegacyImportPreview(sourceKey)
    return { ok: true, data: preview }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to generate legacy import manifest",
    }
  }
}

export async function executeLegacyImportAction(
  input: ConfirmLegacyImportInput
): Promise<ActionResult<ExecuteLegacyImportActionData>> {
  try {
    const viewer = await requirePromptsAdminPage()
    const result = await confirmLegacyImportBatch(prisma, {
      sourceKey: input.sourceKey,
      manifestId: input.manifestId,
      manifestSha256: input.manifestSha256,
      sourceSnapshotHash: input.sourceSnapshotHash,
      actorId: viewer.id,
    })

    revalidatePath("/resources/crawling-data")
    revalidatePath("/resources/crawling-data/jobs")
    revalidatePath("/resources/crawling-data/import")

    return {
      ok: true,
      data: {
        batchId: result.batchId,
        manifestId: result.manifestId,
        totalItems: result.totalItems,
        status: result.status,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to enqueue legacy import",
    }
  }
}

export async function confirmLegacyImportAction(
  input: ConfirmLegacyImportInput
): Promise<ActionResult<ExecuteLegacyImportActionData>> {
  return executeLegacyImportAction(input)
}
