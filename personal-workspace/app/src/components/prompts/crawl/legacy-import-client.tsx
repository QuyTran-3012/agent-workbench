"use client"
import { copyText } from "@/lib/copy-text"

import React, { useState, useTransition } from "react"
import Link from "next/link"
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileCheck2,
  FileQuestion,
  FileWarning,
  HardDrive,
  HelpCircle,
  ImageOff,
  Loader2,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { SourceBadge } from "@/components/prompts/shared/prompt-badges"
import { formatPromptDateTime } from "@/components/prompts/shared/format-date"
import type { PromptSourceKey } from "@/modules/prompts/data/types"
import type {
  ConfirmLegacyImportInput,
  LegacyImportPreviewDTO,
} from "@/modules/prompts/import/types"
import {
  executeLegacyImportAction,
  runLegacyImportDryRunAction,
  type ActionResult,
  type ExecuteLegacyImportActionData,
} from "./crawl-actions"
import { cn } from "@/lib/utils"

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  let i = 0
  let num = bytes
  while (num >= 1024 && i < units.length - 1) {
    num /= 1024
    i++
  }
  return `${num.toFixed(1)} ${units[i]}`
}

export function buildConfirmLegacyImportInput(
  preview: LegacyImportPreviewDTO
): ConfirmLegacyImportInput {
  return {
    sourceKey: preview.sourceKey,
    manifestId: preview.manifestId,
    manifestSha256: preview.manifestSha256,
    sourceSnapshotHash: preview.sourceSnapshotHash,
  }
}

export async function submitLegacyImportPreviewConfirmation(
  preview: LegacyImportPreviewDTO,
  action: (
    input: ConfirmLegacyImportInput
  ) => Promise<ActionResult<ExecuteLegacyImportActionData>> = executeLegacyImportAction
): Promise<ActionResult<ExecuteLegacyImportActionData>> {
  return action(buildConfirmLegacyImportInput(preview))
}

const SOURCES: { key: PromptSourceKey; name: string; desc: string }[] = [
  {
    key: "meigen",
    name: "MeiGen",
    desc: "Legacy folder: meigen-prompts/exports",
  },
  {
    key: "prompthero",
    name: "PromptHero",
    desc: "Legacy folder: prompthero-video/exports",
  },
  {
    key: "prompts-chat",
    name: "prompts.chat",
    desc: "Legacy folder: prompts-chat/exports",
  },
  {
    key: "youmind",
    name: "YouMind",
    desc: "Legacy folder: youmind-prompts/data",
  },
]

export function LegacyImportClient({
  initialSourceKey = "meigen",
  initialDryRun,
  isVi,
}: {
  initialSourceKey?: PromptSourceKey
  initialDryRun?: LegacyImportPreviewDTO | null
  isVi: boolean
}) {
  const [selectedSource, setSelectedSource] =
    useState<PromptSourceKey>(initialSourceKey)
  const [dryRunData, setDryRunData] = useState<LegacyImportPreviewDTO | null>(
    initialDryRun ?? null
  )
  const [isInspecting, startInspectTransition] = useTransition()
  const [isImporting, startImportTransition] = useTransition()

  const [copiedHash, setCopiedHash] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
    details?: ExecuteLegacyImportActionData
    needsRescan?: boolean
  } | null>(null)

  const handleInspect = (sourceKey: PromptSourceKey) => {
    setSelectedSource(sourceKey)
    setFeedback(null)
    if (dryRunData && dryRunData.sourceKey !== sourceKey) {
      setDryRunData(null)
    }
    startInspectTransition(async () => {
      const res = await runLegacyImportDryRunAction(sourceKey)
      if (res.ok) {
        if (res.data) setDryRunData(res.data)
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const handleCopyHash = (hash: string) => {
    void copyText(hash).catch(() => {})
    setCopiedHash(true)
    setTimeout(() => setCopiedHash(false), 2000)
  }

  const handleConfirmImport = () => {
    if (!dryRunData) return

    if (
      !confirm(
        isVi
          ? `Xác nhận đưa ${dryRunData.totalItems} prompt từ nguồn ${dryRunData.sourceKey} vào hàng đợi nhập dữ liệu nền?`
          : `Confirm queueing ${dryRunData.totalItems} prompts from ${dryRunData.sourceKey} for background import?`
      )
    ) {
      return
    }

    startImportTransition(async () => {
      setFeedback(null)
      const res = await submitLegacyImportPreviewConfirmation(dryRunData)

      if (res.ok && res.data) {
        const isDuplicate = res.data.status === "duplicate_idempotency"
        setFeedback({
          type: "success",
          message: isDuplicate
            ? isVi
              ? `Bản xem trước này đã có trong hàng đợi nền (queued). Mã lô: ${res.data.batchId}.`
              : `This preview is already queued for background import (queued). Batch ID: ${res.data.batchId}.`
            : isVi
              ? `Đã đưa tác vụ nhập vào hàng đợi nền (queued) cho ${res.data.totalItems} mục. Mã lô: ${res.data.batchId}.`
              : `Import job queued in the background (queued) for ${res.data.totalItems} items. Batch ID: ${res.data.batchId}.`,
          details: res.data,
        })
      } else if (!res.ok) {
        const errText = res.error
        if (errText.includes("SOURCE_CHANGED_PREVIEW_REQUIRED")) {
          setFeedback({
            type: "error",
            needsRescan: true,
            message: isVi
              ? 'Dữ liệu nguồn hoặc file media legacy đã thay đổi sau khi tạo bản xem trước (SOURCE_CHANGED_PREVIEW_REQUIRED). Vui lòng bấm "Quét lại snapshot" trước khi xác nhận.'
              : 'Legacy source JSON or media files changed after preview generation (SOURCE_CHANGED_PREVIEW_REQUIRED). Please click "Rescan Snapshot" before confirming.',
          })
        } else if (
          errText.includes("MANIFEST_OUTDATED_PREVIEW_REQUIRED") ||
          errText.includes("LEGACY_MANIFEST_NOT_FOUND")
        ) {
          setFeedback({
            type: "error",
            needsRescan: true,
            message: isVi
              ? `${errText}. Vui lòng bấm "Quét lại snapshot" để tạo bản xem trước mới.`
              : `${errText}. Please click "Rescan Snapshot" to generate a fresh preview.`,
          })
        } else {
          setFeedback({
            type: "error",
            message: errText,
          })
        }
      }
    })
  }

  const summary = dryRunData?.summary
  const reviewBreakdown = summary?.reviewBreakdown
  const validItemsCount = reviewBreakdown?.validItems ?? 0
  const needsReviewCount = reviewBreakdown?.needsReview ?? 0
  const ambiguousItemsCount = reviewBreakdown?.ambiguousItems ?? 0
  const missingMediaCount =
    dryRunData?.mediaMissingCount ?? reviewBreakdown?.missingMediaItems ?? 0

  return (
    <div className="space-y-6">
      {/* Source Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {SOURCES.map((s) => {
          const isSelected = selectedSource === s.key
          return (
            <button
              key={s.key}
              onClick={() => handleInspect(s.key)}
              disabled={isInspecting || isImporting}
              className={cn(
                "p-3.5 rounded-lg border text-left transition-all relative flex flex-col justify-between",
                isSelected
                  ? "bg-primary/5 border-primary shadow-sm ring-1 ring-primary/40"
                  : "bg-card hover:bg-muted/40 border-border"
              )}
            >
              <div className="flex items-center justify-between mb-1.5">
                <SourceBadge source={s.key} />
                {isSelected && (
                  <span className="h-2 w-2 rounded-full bg-primary" />
                )}
              </div>
              <div>
                <p className="font-semibold text-sm text-foreground">{s.name}</p>
                <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                  {s.desc}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Inspect Loader */}
      {isInspecting && (
        <Card className="p-8 text-center space-y-3 border-dashed">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-sm font-medium text-foreground">
            {isVi
              ? `Đang kiểm tra và tạo bản xem trước dry-run cho ${selectedSource}...`
              : `Inspecting snapshot and generating dry-run preview for ${selectedSource}...`}
          </p>
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Quét tệp manifest, đối chiếu metadata, hash SHA256 và tệp mồ côi."
              : "Scanning manifest files, cross-checking media paths, and computing SHA256 hash."}
          </p>
        </Card>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <Card
          className={cn(
            "border shadow-sm",
            feedback.type === "success"
              ? "bg-green-500/10 border-green-500/30 text-green-800 dark:text-green-200"
              : "bg-destructive/10 border-destructive/30 text-destructive"
          )}
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-green-600 dark:text-green-400" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-destructive" />
              )}
              <div className="space-y-1">
                <p className="font-semibold text-sm">{feedback.message}</p>
                {feedback.details && (
                  <p className="text-xs text-muted-foreground">
                    {isVi
                      ? `Trạng thái: queued — Worker nền sẽ xử lý manifest ${feedback.details.manifestId} theo từng chunk và lưu checkpoint.`
                      : `Status: queued — Background worker will process manifest ${feedback.details.manifestId} in chunks with checkpoints.`}
                  </p>
                )}
              </div>
            </div>

            {feedback.type === "success" && feedback.details && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href={`/resources/crawling-data/jobs/${feedback.details.batchId}`}
                  className="inline-flex items-center text-xs font-semibold px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90"
                >
                  <span>{isVi ? "Xem tiến độ job" : "View Job Progress"}</span>
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Link>
                <Link
                  href="/resources/prompts"
                  className="inline-flex items-center text-xs font-semibold px-3 py-1.5 rounded-md border bg-background text-foreground hover:bg-muted"
                >
                  <span>{isVi ? "Đến kho prompt" : "Go to Catalog"}</span>
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Link>
              </div>
            )}

            {feedback.type === "error" && feedback.needsRescan && (
              <Button
                variant="outline"
                size="sm"
                disabled={isInspecting || isImporting}
                onClick={() => handleInspect(selectedSource)}
                className="shrink-0 bg-background text-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                {isVi ? "Quét lại snapshot" : "Rescan Snapshot"}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Dry Run Summary Card */}
      {!isInspecting && dryRunData && (
        <div className="space-y-6">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base font-bold text-foreground">
                      {isVi
                        ? "Bản xem trước Dry-run"
                        : "Dry-run Preview Summary"}{" "}
                      — {selectedSource}
                    </CardTitle>
                    <span className="text-xs bg-secondary text-secondary-foreground px-2 py-0.5 rounded font-mono">
                      {dryRunData.totalItems} {isVi ? "bản ghi" : "records"}
                    </span>
                  </div>
                  <CardDescription className="text-xs">
                    {isVi
                      ? "Kết quả đối soát dữ liệu snapshot gốc đã lưu bất biến trên máy chủ trước khi đưa vào hàng đợi nhập"
                      : "Server-persisted verification of the legacy snapshot before queueing background import"}
                  </CardDescription>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={isInspecting || isImporting}
                  onClick={() => handleInspect(selectedSource)}
                  className="h-8 text-xs shrink-0"
                >
                  <RefreshCw className="h-3 w-3 mr-1.5" />
                  {isVi ? "Quét lại snapshot" : "Rescan Snapshot"}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-5 space-y-5">
              {/* Stats Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {/* 1. Valid Items */}
                <div className="p-3 rounded-lg border bg-green-500/5 border-green-500/20">
                  <span className="text-[11px] font-medium text-green-700 dark:text-green-300 flex items-center gap-1">
                    <FileCheck2 className="h-3.5 w-3.5" />
                    {isVi ? "Bản ghi hợp lệ" : "Valid Items"}
                  </span>
                  <p className="text-xl font-bold text-green-700 dark:text-green-300 mt-1">
                    {validItemsCount}
                  </p>
                </div>

                {/* 2. Needs Review */}
                <div className="p-3 rounded-lg border bg-amber-500/5 border-amber-500/20">
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1">
                    <FileWarning className="h-3.5 w-3.5" />
                    {isVi ? "Cần xem xét" : "Needs Review"}
                  </span>
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-300 mt-1">
                    {needsReviewCount}
                  </p>
                </div>

                {/* 3. Ambiguous */}
                <div className="p-3 rounded-lg border bg-muted/40">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <FileQuestion className="h-3.5 w-3.5" />
                    {isVi ? "Bản ghi mơ hồ" : "Ambiguous"}
                  </span>
                  <p className="text-xl font-bold text-foreground mt-1">
                    {ambiguousItemsCount}
                  </p>
                </div>

                {/* 4. Missing Media */}
                <div className="p-3 rounded-lg border bg-muted/40">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <ImageOff className="h-3.5 w-3.5" />
                    {isVi ? "Thiếu media" : "Media Missing"}
                  </span>
                  <p className="text-xl font-bold text-foreground mt-1">
                    {missingMediaCount}
                  </p>
                </div>

                {/* 5. Orphan Files */}
                <div className="p-3 rounded-lg border bg-muted/40">
                  <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <HelpCircle className="h-3.5 w-3.5" />
                    {isVi ? "File mồ côi" : "Orphan Files"}
                  </span>
                  <p className="text-xl font-bold text-foreground mt-1">
                    {dryRunData.unreferencedMediaCount ??
                      summary?.mediaGroups.orphanFiles ??
                      0}
                  </p>
                </div>

                {/* 6. Estimated Bytes */}
                <div className="p-3 rounded-lg border bg-blue-500/5 border-blue-500/20">
                  <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300 flex items-center gap-1">
                    <HardDrive className="h-3.5 w-3.5" />
                    {isVi ? "Dung lượng dự kiến" : "Estimated Size"}
                  </span>
                  <p className="text-xl font-bold text-blue-700 dark:text-blue-300 mt-1">
                    {formatBytes(
                      dryRunData.estimatedBytesToCopy ?? summary?.estimatedBytes
                    )}
                  </p>
                </div>
              </div>

              {/* Sample Orphan Files (capped at 20 on server) */}
              {dryRunData.sampleUnreferencedFiles.length > 0 && (
                <details className="rounded-lg border bg-muted/20 p-3 text-xs">
                  <summary className="cursor-pointer font-medium text-foreground">
                    {isVi
                      ? `Mẫu tệp media mồ côi (${dryRunData.sampleUnreferencedFiles.length}/${dryRunData.unreferencedMediaCount})`
                      : `Sample orphan media files (${dryRunData.sampleUnreferencedFiles.length}/${dryRunData.unreferencedMediaCount})`}
                  </summary>
                  <ul className="mt-2 space-y-1 font-mono text-[11px] text-muted-foreground">
                    {dryRunData.sampleUnreferencedFiles.map((filePath) => (
                      <li key={filePath} className="truncate">
                        {filePath}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {/* Manifest Hash & Security Check */}
              <div className="p-3.5 bg-muted/30 rounded-lg border space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-green-600 dark:text-green-400" />
                    {isVi
                      ? "Mã băm toàn vẹn (Manifest SHA256)"
                      : "Manifest Integrity SHA256"}
                  </span>
                  {dryRunData.manifestSha256 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopyHash(dryRunData.manifestSha256)}
                      className="h-6 px-2 text-[11px]"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      {copiedHash
                        ? isVi
                          ? "Đã copy!"
                          : "Copied!"
                        : isVi
                          ? "Copy mã"
                          : "Copy"}
                    </Button>
                  )}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground break-all bg-background p-2 rounded border select-all">
                  {dryRunData.manifestSha256 || "—"}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1">
                  <span>
                    Manifest ID:{" "}
                    <code className="text-foreground">
                      {dryRunData.manifestId}
                    </code>
                  </span>
                  <span>
                    Snapshot Hash:{" "}
                    <code className="text-foreground">
                      {dryRunData.sourceSnapshotHash}
                    </code>
                  </span>
                  <span>
                    {isVi ? "Khởi tạo lúc:" : "Generated at:"}{" "}
                    {dryRunData.generatedAt
                      ? formatPromptDateTime(dryRunData.generatedAt, isVi)
                      : "—"}
                  </span>
                </div>
              </div>

              {/* Confirmation & Import Trigger Button */}
              <div className="border-t pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">
                    {isVi
                      ? "Chính sách đối soát và nhập an toàn:"
                      : "Safety and verification policy:"}
                  </p>
                  <p className="mt-0.5">
                    {isVi
                      ? "Chỉ đưa vào hàng đợi nền khi mã hash và snapshot khớp hoàn toàn với bản lưu trên máy chủ. Bản ghi cũ giữ nguyên lịch sử; không trùng lặp slug."
                      : "Queues background import only when the server-persisted manifest and snapshot hashes match exactly. Existing prompt revisions are safely tracked."}
                  </p>
                </div>

                <Button
                  size="default"
                  variant="default"
                  disabled={isImporting || isInspecting || !dryRunData}
                  onClick={handleConfirmImport}
                  className="shrink-0 font-semibold"
                >
                  {isImporting ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <PlayCircle className="h-4 w-4 mr-2" />
                  )}
                  {isVi
                    ? "Xác nhận thực hiện nhập"
                    : "Confirm and Execute Import"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
