"use client"

import React, { useState, useTransition } from "react"
import Link from "next/link"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  LogIn,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SourceBadge } from "@/components/prompts/shared/prompt-badges"
import { formatPromptShortDateTime } from "@/components/prompts/shared/format-date"
import type { PromptSourceDTO } from "@/modules/prompts/data/sources"
import type { CrawlMode, PromptSourceKey } from "@/modules/prompts/data/types"
import {
  checkSourceUrlAction,
  launchSourceLoginAction,
  togglePromptSourceAction,
  triggerCrawlAction,
  updatePromptSourceScheduleAction,
  type CheckUrlResult,
} from "./crawl-actions"
import { cn } from "@/lib/utils"

function formatDate(isoStr: string | null | undefined, locale: string): string {
  return formatPromptShortDateTime(isoStr, locale === "vi")
}

export function SourcesTable({
  sources,
  isAdmin,
  isVi,
}: {
  sources: PromptSourceDTO[]
  isAdmin: boolean
  isVi: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
    batchId?: string
  } | null>(null)

  const [loggingInKey, setLoggingInKey] = useState<string | null>(null)
  const [checkingKey, setCheckingKey] = useState<string | null>(null)
  const [checkResults, setCheckResults] = useState<Record<string, CheckUrlResult>>({})

  const handleSourceLogin = (sourceKey: string) => {
    setLoggingInKey(sourceKey)
    startTransition(async () => {
      try {
        const res = await launchSourceLoginAction(sourceKey)
        if (res.ok) {
          setFeedback({
            type: "success",
            message:
              res.data?.message ||
              (isVi
                ? "Đã mở trình duyệt Chrome với profile riêng của nguồn."
                : "Browser launched with source profile."),
          })
        } else {
          setFeedback({
            type: "error",
            message: res.error,
          })
        }
      } finally {
        setLoggingInKey(null)
      }
    })
  }

  const handleCheckUrl = (sourceKey: string) => {
    setCheckingKey(sourceKey)
    startTransition(async () => {
      try {
        const res = await checkSourceUrlAction(sourceKey)
        if (res.ok) {
          if (res.data) {
            setCheckResults((prev) => ({ ...prev, [sourceKey]: res.data! }))
          }
        } else {
          setFeedback({
            type: "error",
            message: res.error || (isVi ? "Không thể kiểm tra URL." : "Failed to check URL."),
          })
        }
      } finally {
        setCheckingKey(null)
      }
    })
  }

  // Schedule modal state
  const [editingSource, setEditingSource] = useState<PromptSourceDTO | null>(null)
  const [editScheduleEnabled, setEditScheduleEnabled] = useState(false)
  const [editHour, setEditHour] = useState(2)
  const [editMinute, setEditMinute] = useState(0)
  const [editDownloadImages, setEditDownloadImages] = useState(false)

  const handleOpenEdit = (src: PromptSourceDTO) => {
    setEditingSource(src)
    setEditScheduleEnabled(src.scheduleEnabled)
    setEditHour(src.scheduleHour ?? 2)
    setEditMinute(src.scheduleMinute ?? 0)
    setEditDownloadImages(src.downloadImagesOnSync)
  }

  const handleSaveSchedule = () => {
    if (!editingSource) return
    startTransition(async () => {
      const res = await updatePromptSourceScheduleAction(editingSource.key, {
        scheduleEnabled: editScheduleEnabled,
        scheduleHour: editHour,
        scheduleMinute: editMinute,
        downloadImagesOnSync: editDownloadImages,
      })
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã cập nhật lịch chạy cho ${editingSource.name}`
            : `Schedule updated for ${editingSource.name}`,
        })
        setEditingSource(null)
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const handleToggle = (sourceKey: PromptSourceKey, currentEnabled: boolean) => {
    startTransition(async () => {
      const res = await togglePromptSourceAction(sourceKey, !currentEnabled)
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã ${!currentEnabled ? "bật" : "tắt"} nguồn ${sourceKey}`
            : `Source ${sourceKey} ${!currentEnabled ? "enabled" : "disabled"}`,
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const handleTriggerAction = (mode: CrawlMode, sourceId: string, sourceName: string) => {
    startTransition(async () => {
      setFeedback(null)
      const res = await triggerCrawlAction(mode, [sourceId])
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã tạo đợt chạy ${mode} cho ${sourceName}!`
            : `Triggered ${mode} batch for ${sourceName}!`,
          batchId: res.data?.batchId,
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  const handleTriggerAll = (mode: CrawlMode) => {
    startTransition(async () => {
      setFeedback(null)
      const enabledSources = sources.filter((s) => s.enabled)
      const targetIds =
        enabledSources.length > 0 ? enabledSources.map((s) => s.id) : sources.map((s) => s.id)

      const res = await triggerCrawlAction(mode, targetIds)
      if (res.ok) {
        setFeedback({
          type: "success",
          message: isVi
            ? `Đã tạo đợt chạy ${mode} cho ${targetIds.length} nguồn!`
            : `Triggered ${mode} batch for ${targetIds.length} source(s)!`,
          batchId: res.data?.batchId,
        })
      } else {
        setFeedback({
          type: "error",
          message: res.error,
        })
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Feedback Alert */}
      {feedback && (
        <div
          className={cn(
            "p-4 rounded-lg flex items-center justify-between border text-sm transition-all animate-in fade-in",
            feedback.type === "success"
              ? "bg-green-500/10 border-green-500/30 text-green-800 dark:text-green-200"
              : "bg-destructive/10 border-destructive/30 text-destructive"
          )}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          {feedback.batchId && (
            <Link
              href={`/resources/crawling-data/jobs/${feedback.batchId}`}
              className="text-xs font-semibold underline hover:opacity-80 flex items-center gap-1"
            >
              {isVi ? "Xem chi tiết job" : "View Job Details"}
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}

      {/* Admin Global Actions Toolbar */}
      {isAdmin && (
        <Card className="bg-secondary/40 border-dashed">
          <CardHeader className="py-3 px-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-semibold">
                  {isVi ? "Thao tác nhanh toàn hệ thống" : "System-wide Actions"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {isVi
                    ? "Kích hoạt đồng bộ hoặc kiểm tra mới đồng loạt cho các nguồn đang bật"
                    : "Trigger multi-source sync or check routines simultaneously"}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => handleTriggerAll("check_new")}
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5 mr-1.5 text-blue-500" />
                  )}
                  {isVi ? "Kiểm tra tất cả" : "Check All"}
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  disabled={isPending}
                  onClick={() => handleTriggerAll("incremental_sync")}
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {isVi ? "Đồng bộ tất cả" : "Sync All"}
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>
      )}

      {/* Sources Grid / Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sources.map((src) => (
          <Card key={src.id} className="shadow-sm border flex flex-col justify-between">
            <CardHeader className="pb-4 border-b">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SourceBadge source={src.key} />
                  <span className="text-base font-bold text-foreground">{src.name}</span>
                </div>
                {isAdmin ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {src.enabled ? (isVi ? "Bật" : "On") : isVi ? "Tắt" : "Off"}
                    </span>
                    <Switch
                      checked={src.enabled}
                      disabled={isPending}
                      onCheckedChange={() => handleToggle(src.key, src.enabled)}
                      aria-label={`Toggle ${src.name}`}
                    />
                  </div>
                ) : (
                  <span
                    className={cn(
                      "text-xs px-2 py-0.5 rounded-full font-medium border",
                      src.enabled
                        ? "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30"
                        : "bg-muted text-muted-foreground border-border"
                    )}
                  >
                    {src.enabled ? (isVi ? "Đang bật" : "Active") : isVi ? "Đã tắt" : "Disabled"}
                  </span>
                )}
              </div>
              <CardDescription className="text-xs flex items-center justify-between pt-1">
                <a
                  href={src.baseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline flex items-center gap-1 text-primary truncate max-w-xs"
                >
                  {src.baseUrl}
                  <ExternalLink className="h-3 w-3" />
                </a>
                <span className="text-muted-foreground text-[11px]">
                  ID: <code className="text-foreground">{src.key}</code>
                </span>
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-4 text-xs">
              {/* Schedule Info */}
              <div className="p-3 bg-muted/40 rounded-lg space-y-1.5 border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    {isVi ? "Cấu hình lịch trình" : "Schedule Configuration"}
                  </span>
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => handleOpenEdit(src)}
                    >
                      <Settings2 className="h-3 w-3 mr-1" />
                      {isVi ? "Sửa lịch" : "Edit"}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-muted-foreground">
                  <div>
                    <span>{isVi ? "Tự động:" : "Auto Run:"}</span>{" "}
                    <strong className="text-foreground">
                      {src.scheduleEnabled
                        ? isVi
                          ? "Hằng ngày"
                          : "Daily"
                        : isVi
                          ? "Tắt"
                          : "Disabled"}
                    </strong>
                  </div>
                  <div>
                    <span>{isVi ? "Giờ chạy:" : "Time:"}</span>{" "}
                    <strong className="text-foreground">
                      {src.scheduleHour !== null && src.scheduleMinute !== null
                        ? `${String(src.scheduleHour).padStart(2, "0")}:${String(
                            src.scheduleMinute
                          ).padStart(2, "0")}`
                        : "02:00"}{" "}
                      <span className="text-[10px]">({src.scheduleTimezone})</span>
                    </strong>
                  </div>
                  <div className="col-span-2">
                    <span>{isVi ? "Tải ảnh khi đồng bộ:" : "Download media on sync:"}</span>{" "}
                    <strong className="text-foreground">
                      {src.downloadImagesOnSync ? (isVi ? "Có" : "Yes") : isVi ? "Không" : "No"}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Status Timestamps */}
              <div className="space-y-2 border-t pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {isVi ? "Lần kiểm tra cuối:" : "Last checked:"}
                  </span>
                  <span className="font-medium text-foreground">
                    {formatDate(src.lastCheckedAt, isVi ? "vi" : "en")}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {isVi ? "Lần thành công cuối:" : "Last successful sync:"}
                  </span>
                  <span className="font-medium text-foreground flex items-center gap-1">
                    {src.lastSuccessfulSyncAt && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                    )}
                    {formatDate(src.lastSuccessfulSyncAt, isVi ? "vi" : "en")}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {isVi ? "Lần thấy prompt mới:" : "Last new prompts:"}
                  </span>
                  <span className="font-medium text-foreground">
                    {formatDate(src.lastNewFoundAt, isVi ? "vi" : "en")}
                  </span>
                </div>
              </div>

              {/* Error message */}
              {src.lastErrorSummary && (
                <div className="rounded p-2.5 bg-destructive/10 border border-destructive/20 text-destructive text-[11px] flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{src.lastErrorSummary}</span>
                </div>
              )}

              {/* Browser Profile & URL Check */}
              <div className="space-y-2 border-t pt-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    {isVi ? "Phiên trình duyệt & Kết nối" : "Browser Profile & Connectivity"}
                  </p>
                  {src.key === "prompthero" ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      {isVi ? "Có Profile Chrome" : "Chrome Profile"}
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-muted text-muted-foreground border">
                      {isVi ? "HTTP client độc lập" : "Independent HTTP"}
                    </span>
                  )}
                </div>

                {src.key === "prompthero" ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-8"
                          disabled={isPending || loggingInKey === src.key}
                          onClick={() => handleSourceLogin(src.key)}
                        >
                          {loggingInKey === src.key ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <LogIn className="h-3.5 w-3.5 mr-1.5 text-blue-500" />
                          )}
                          {isVi ? "Đăng nhập" : "Log in"}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs h-8"
                        disabled={isPending || checkingKey === src.key}
                        onClick={() => handleCheckUrl(src.key)}
                      >
                        {checkingKey === src.key ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Globe className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
                        )}
                        {isVi ? "Check URL" : "Check URL"}
                      </Button>
                    </div>

                    {checkResults[src.key] && (
                      <div
                        className={cn(
                          "p-2.5 rounded text-xs border flex items-start gap-2",
                          checkResults[src.key].status === "accessible" &&
                            "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200",
                          checkResults[src.key].status === "login_required" &&
                            "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200",
                          checkResults[src.key].status === "challenge" &&
                            "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200",
                          checkResults[src.key].status === "network_error" &&
                            "bg-destructive/10 border-destructive/30 text-destructive",
                          checkResults[src.key].status === "profile_in_use" &&
                            "bg-purple-500/10 border-purple-500/30 text-purple-800 dark:text-purple-200",
                          (checkResults[src.key].status === "unsupported" ||
                            checkResults[src.key].status === "error") &&
                            "bg-muted border-border text-muted-foreground"
                        )}
                      >
                        {checkResults[src.key].status === "accessible" && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                        )}
                        {checkResults[src.key].status === "login_required" && (
                          <LogIn className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                        )}
                        {checkResults[src.key].status === "challenge" && (
                          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
                        )}
                        {checkResults[src.key].status === "network_error" && (
                          <AlertCircle className="h-4 w-4 shrink-0 text-destructive mt-0.5" />
                        )}
                        {checkResults[src.key].status === "profile_in_use" && (
                          <Clock className="h-4 w-4 shrink-0 text-purple-500 mt-0.5" />
                        )}
                        {checkResults[src.key].status === "unsupported" && (
                          <Info className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                        )}
                        <div>
                          <div className="font-semibold">
                            {checkResults[src.key].status === "accessible" &&
                              (isVi ? "Vào được (HTTP 200)" : "Accessible (HTTP 200)")}
                            {checkResults[src.key].status === "login_required" &&
                              (isVi
                                ? "Bị chuyển đến trang đăng nhập"
                                : "Redirected to login page")}
                            {checkResults[src.key].status === "challenge" &&
                              (isVi
                                ? "Gặp Cloudflare/CAPTCHA"
                                : "Cloudflare / CAPTCHA challenge")}
                            {checkResults[src.key].status === "network_error" &&
                              (isVi ? "Lỗi mạng" : "Network error")}
                            {checkResults[src.key].status === "profile_in_use" &&
                              (isVi
                                ? "Profile đang được sử dụng"
                                : "Profile in use")}
                            {checkResults[src.key].status === "unsupported" &&
                              (isVi ? "Không hỗ trợ" : "Unsupported")}
                            {checkResults[src.key].status === "error" &&
                              (isVi ? "Lỗi kiểm tra" : "Check error")}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed">
                            {checkResults[src.key].message}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded bg-muted/40 p-2.5 border text-xs text-muted-foreground space-y-1">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-[11px]">
                      <Info className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span>{isVi ? "Giới hạn phiên trình duyệt" : "Session Limitation"}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      {isVi
                        ? "Nguồn này sử dụng HTTP client độc lập (curl_cffi/requests) trong bộ nhớ, không chia sẻ phiên hay cookie với Google Chrome. Không dùng Chrome profile."
                        : "This source uses an in-memory HTTP client (curl_cffi/requests) and does not share sessions with Google Chrome profiles."}
                    </p>
                  </div>
                )}
              </div>

              {/* Admin Action Buttons */}
              {isAdmin && (
                <div className="space-y-2 border-t pt-3">
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    {isVi ? "Kích hoạt tác vụ crawl" : "Trigger Crawl Actions"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start text-xs h-8"
                      disabled={isPending}
                      onClick={() => handleTriggerAction("check_new", src.id, src.name)}
                    >
                      <Search className="h-3 w-3 mr-1.5 text-blue-500" />
                      {isVi ? "Kiểm tra mới" : "Check new"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start text-xs h-8"
                      disabled={isPending}
                      onClick={() => handleTriggerAction("incremental_sync", src.id, src.name)}
                    >
                      <RefreshCw className="h-3 w-3 mr-1.5 text-green-500" />
                      {isVi ? "Đồng bộ ngay" : "Sync now"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start text-xs h-8"
                      disabled={isPending}
                      onClick={() => handleTriggerAction("reconcile_scan", src.id, src.name)}
                    >
                      <ShieldAlert className="h-3 w-3 mr-1.5 text-amber-500" />
                      {isVi ? "Quét đối soát" : "Reconcile"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start text-xs h-8"
                      disabled={isPending}
                      onClick={() => handleTriggerAction("retry_media", src.id, src.name)}
                    >
                      <Download className="h-3 w-3 mr-1.5 text-purple-500" />
                      {isVi ? "Tải lại media lỗi" : "Retry media"}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Edit Schedule Dialog */}
      <Dialog open={editingSource !== null} onOpenChange={(open) => !open && setEditingSource(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>
              {isVi ? "Cấu hình lịch chạy" : "Configure Schedule"} — {editingSource?.name}
            </DialogTitle>
            <DialogDescription>
              {isVi
                ? "Thiết lập thời gian crawler tự động chạy hằng ngày theo múi giờ chỉ định."
                : "Set automated daily crawler schedule and media download settings."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4 text-sm">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <p className="font-medium text-foreground">
                  {isVi ? "Bật lịch chạy tự động" : "Enable Daily Schedule"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isVi ? "Kích hoạt chạy định kỳ" : "Trigger crawling on set time"}
                </p>
              </div>
              <Switch
                checked={editScheduleEnabled}
                onCheckedChange={setEditScheduleEnabled}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  {isVi ? "Giờ (0-23):" : "Hour (0-23):"}
                </label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={editHour}
                  onChange={(e) => setEditHour(Math.max(0, Math.min(23, Number(e.target.value))))}
                  className="w-full px-3 py-1.5 text-sm rounded-md border bg-background"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  {isVi ? "Phút (0-59):" : "Minute (0-59):"}
                </label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={editMinute}
                  onChange={(e) => setEditMinute(Math.max(0, Math.min(59, Number(e.target.value))))}
                  className="w-full px-3 py-1.5 text-sm rounded-md border bg-background"
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t pt-3">
              <div>
                <p className="font-medium text-foreground">
                  {isVi ? "Tải ảnh khi đồng bộ" : "Download media on sync"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isVi ? "Tự động kéo media về kho lưu trữ" : "Cache remote images locally"}
                </p>
              </div>
              <Switch
                checked={editDownloadImages}
                onCheckedChange={setEditDownloadImages}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => setEditingSource(null)}
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              disabled={isPending}
              onClick={handleSaveSchedule}
            >
              {isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {isVi ? "Lưu thay đổi" : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
