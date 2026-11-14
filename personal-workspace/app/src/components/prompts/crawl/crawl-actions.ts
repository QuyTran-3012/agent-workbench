"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/server/db"
import { requirePromptsAdminPage } from "@/modules/prompts/access"
import {
  createCrawlBatch,
  cancelCrawlBatch,
  retryFailedWorkItems,
  resumeCrawlSourceRun,
} from "@/modules/prompts/jobs/actions"
import { appendCrawlEvent } from "@/modules/prompts/data/crawl-repo"
import {
  checkCrawlerProfileLocked,
  checkCrawlerSourceUrl,
  getSourceBrowserSupport,
  isSourceBrowserSupported,
  launchCrawlerInteractiveBrowser,
  type CheckUrlResult,
} from "@/modules/prompts/jobs/crawler-browser"

export type { CheckUrlResult }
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

export type OpenBrowserActionResult = {
  sourceRunId: string
  sourceKey: string
  status: "browser_opened"
  message: string
}

/**
 * Server action for admin to launch an interactive browser window on the host
 * with the crawler's persistent profile to solve Cloudflare/CAPTCHA or login.
 */
export async function openCrawlerBrowserForRunAction(
  sourceRunId: string
): Promise<ActionResult<OpenBrowserActionResult>> {
  try {
    const viewer = await requirePromptsAdminPage()

    const run = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
      include: {
        source: { select: { id: true, key: true, name: true } },
      },
    })

    if (!run) {
      return { ok: false, error: "CRAWL_SOURCE_RUN_NOT_FOUND" }
    }

    if (run.status !== "waiting_for_user") {
      return {
        ok: false,
        error: `RUN_NOT_WAITING_FOR_USER: Nguồn đang ở trạng thái '${run.status}', không cần can thiệp người dùng.`,
      }
    }

    const sourceSupport = getSourceBrowserSupport(run.source.key)
    if (!sourceSupport.supported) {
      return {
        ok: false,
        error:
          sourceSupport.reasonVi ??
          "SOURCE_NOT_SUPPORTING_BROWSER_PROFILE: Nguồn này không hỗ trợ phiên trình duyệt.",
      }
    }

    const launchResult = await launchCrawlerInteractiveBrowser(run.source.key)
    if (!launchResult.ok) {
      return {
        ok: false,
        error: `${launchResult.error}: ${launchResult.message}`,
      }
    }

    await appendCrawlEvent(prisma, {
      batchId: run.batchId,
      sourceRunId: run.id,
      sourceId: run.source.id,
      level: "info",
      eventCode: "BROWSER_INTERACTIVE_LAUNCHED",
      message: `Admin ${viewer.name || viewer.email} mở trình duyệt giải quyết thử thách cho nguồn ${run.source.name}`,
    }).catch(() => {})

    return {
      ok: true,
      data: {
        sourceRunId: run.id,
        sourceKey: run.source.key,
        status: "browser_opened",
        message: launchResult.message,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && (err.message.includes("UNAUTHORIZED") || err.message.includes("FORBIDDEN"))
          ? err.message
          : "Lỗi hệ thống khi mở trình duyệt crawler",
    }
  }
}

/**
 * Server action to open interactive browser for the waiting source run in a batch.
 */
export async function openCrawlerBrowserForBatchAction(
  batchId: string
): Promise<ActionResult<OpenBrowserActionResult>> {
  try {
    await requirePromptsAdminPage()

    const waitingRuns = await prisma.crawlSourceRun.findMany({
      where: {
        batchId,
        status: "waiting_for_user",
      },
      include: {
        source: { select: { id: true, key: true, name: true } },
      },
    })

    if (waitingRuns.length === 0) {
      return {
        ok: false,
        error: "NO_RUN_WAITING_FOR_USER: Không có nguồn nào trong đợt crawl đang ở trạng thái chờ người dùng.",
      }
    }

    const supportedRun = waitingRuns.find((r) => isSourceBrowserSupported(r.source.key))
    if (!supportedRun) {
      const unsupportedKeys = waitingRuns.map((r) => r.source.name || r.source.key).join(", ")
      return {
        ok: false,
        error: `SOURCE_NOT_SUPPORTING_BROWSER_PROFILE: Các nguồn đang chờ (${unsupportedKeys}) đều sử dụng HTTP client độc lập, không hỗ trợ mở browser profile.`,
      }
    }

    return openCrawlerBrowserForRunAction(supportedRun.id)
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && (err.message.includes("UNAUTHORIZED") || err.message.includes("FORBIDDEN"))
          ? err.message
          : "Lỗi hệ thống khi mở trình duyệt theo batch",
    }
  }
}

export type ResumeCrawlRunActionResult = {
  sourceRunId: string
  batchId: string
  status: "queued"
  message: string
}

/**
 * Server action to resume a crawl source run after user has solved the challenge and closed the browser.
 */
export async function resumeCrawlRunAction(
  sourceRunId: string
): Promise<ActionResult<ResumeCrawlRunActionResult>> {
  try {
    const viewer = await requirePromptsAdminPage()

    const run = await prisma.crawlSourceRun.findUnique({
      where: { id: sourceRunId },
      include: {
        source: { select: { id: true, key: true, name: true } },
      },
    })

    if (!run) {
      return { ok: false, error: "CRAWL_SOURCE_RUN_NOT_FOUND" }
    }

    if (run.status === "running" || run.status === "queued") {
      return {
        ok: false,
        error: `RUN_ALREADY_ACTIVE: Nguồn đang ở trạng thái '${run.status}'.`,
      }
    }

    if (isSourceBrowserSupported(run.source.key)) {
      const isLocked = await checkCrawlerProfileLocked(run.source.key)
      if (isLocked) {
        return {
          ok: false,
          error:
            "PROFILE_STILL_LOCKED: Cửa sổ trình duyệt vẫn đang mở hoặc profile đang bị khóa. Vui lòng đóng hoàn toàn trình duyệt trước khi tiếp tục.",
        }
      }
    }

    const res = await resumeCrawlSourceRun(prisma, sourceRunId, viewer.id)

    revalidatePath("/resources/crawling-data")
    revalidatePath("/resources/crawling-data/jobs")
    revalidatePath(`/resources/crawling-data/jobs/${run.batchId}`)
    revalidatePath("/ai-office")

    return {
      ok: true,
      data: {
        sourceRunId: res.sourceRunId,
        batchId: res.batchId,
        status: res.status,
        message:
          "Đã đưa đợt crawl trở lại hàng đợi để worker tiếp tục xử lý với phiên trình duyệt đã cập nhật.",
      },
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to resume crawl run",
    }
  }
}

/**
 * Server action to resume all waiting source runs in a crawl batch.
 */
export async function resumeCrawlBatchAction(
  batchId: string
): Promise<ActionResult<{ batchId: string; resumedCount: number; message: string }>> {
  try {
    const viewer = await requirePromptsAdminPage()

    const waitingRuns = await prisma.crawlSourceRun.findMany({
      where: {
        batchId,
        status: "waiting_for_user",
      },
      include: {
        source: { select: { id: true, key: true, name: true } },
      },
    })

    if (waitingRuns.length === 0) {
      return {
        ok: false,
        error: "NO_RUN_WAITING_FOR_USER: Không có nguồn nào đang chờ duyệt.",
      }
    }

    for (const run of waitingRuns) {
      if (isSourceBrowserSupported(run.source.key)) {
        const isLocked = await checkCrawlerProfileLocked(run.source.key)
        if (isLocked) {
          return {
            ok: false,
            error: `PROFILE_STILL_LOCKED: Trình duyệt của nguồn '${run.source.name}' vẫn đang mở. Vui lòng đóng trình duyệt trước khi tiếp tục.`,
          }
        }
      }
    }

    let resumedCount = 0
    for (const run of waitingRuns) {
      await resumeCrawlSourceRun(prisma, run.id, viewer.id)
      resumedCount++
    }

    revalidatePath("/resources/crawling-data")
    revalidatePath("/resources/crawling-data/jobs")
    revalidatePath(`/resources/crawling-data/jobs/${batchId}`)
    revalidatePath("/ai-office")

    return {
      ok: true,
      data: {
        batchId,
        resumedCount,
        message: `Đã đưa ${resumedCount} tiến trình crawl trở lại hàng đợi để worker tiếp tục xử lý.`,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to resume crawl batch",
    }
  }
}

export type LaunchSourceLoginActionResult = {
  sourceKey: string
  message: string
}

/**
 * Server action to open interactive browser for admin login on a crawler source.
 * Only allowed for sources that genuinely support persistent Chrome profiles (e.g. prompthero).
 */
export async function launchSourceLoginAction(
  sourceKey: string
): Promise<ActionResult<LaunchSourceLoginActionResult>> {
  try {
    await requirePromptsAdminPage()

    const sourceSupport = getSourceBrowserSupport(sourceKey)
    if (!sourceSupport.supported) {
      return {
        ok: false,
        error: sourceSupport.reasonVi
          ? `SOURCE_NOT_SUPPORTING_BROWSER_PROFILE: ${sourceSupport.reasonVi}`
          : "SOURCE_NOT_SUPPORTING_BROWSER_PROFILE: Nguồn này không hỗ trợ đăng nhập qua browser profile.",
      }
    }

    const launchResult = await launchCrawlerInteractiveBrowser(sourceKey)
    if (!launchResult.ok) {
      return {
        ok: false,
        error: `${launchResult.error}: ${launchResult.message}`,
      }
    }

    // Source login has no crawl batch; batch events require a real batchId.

    return {
      ok: true,
      data: {
        sourceKey,
        message: launchResult.message,
      },
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && (err.message.includes("UNAUTHORIZED") || err.message.includes("FORBIDDEN"))
          ? err.message
          : "Lỗi hệ thống khi mở trình duyệt đăng nhập.",
    }
  }
}

/**
 * Server action to test connectivity to the crawler source URL using its dedicated profile.
 * Strictly uses server-configured target URL; does not accept arbitrary URL from client.
 */
export async function checkSourceUrlAction(
  sourceKey: string
): Promise<ActionResult<CheckUrlResult>> {
  try {
    await requirePromptsAdminPage()

    const checkResult = await checkCrawlerSourceUrl(sourceKey)
    return {
      ok: true,
      data: checkResult,
    }
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && (err.message.includes("UNAUTHORIZED") || err.message.includes("FORBIDDEN"))
          ? err.message
          : "Lỗi hệ thống khi kiểm tra URL nguồn.",
    }
  }
}
