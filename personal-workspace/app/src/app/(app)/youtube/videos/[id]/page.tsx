import Link from "next/link"
import { notFound } from "next/navigation"
import {
  ArrowLeft,
  Calendar,
  Globe,
  Monitor,
  Palette,
  Smartphone,
  Sparkles,
  UserCheck,
} from "lucide-react"

import { DeleteVideoButton } from "@/components/studio/delete-video-button"
import { JobStatus } from "@/components/studio/job-status"
import { SceneEditor } from "@/components/studio/scene-editor"
import { StudioNav } from "@/components/studio/studio-nav"
import { getLocale } from "@/lib/get-locale"
import { cn } from "@/lib/utils"
import { requireStudioUser } from "@/modules/studio/access"
import { listLibrary } from "@/modules/studio/library"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"
import { getVideoForUser } from "@/modules/studio/videos"
import { prisma } from "@/server/db"

interface PageProps {
  params: Promise<{ id: string }>
}

const STATUS_CONFIG: Record<
  string,
  { label: { vi: string; en: string }; className: string; dotClassName: string }
> = {
  draft: {
    label: { vi: "Bản nháp", en: "Draft" },
    className: "border-border bg-muted/60 text-muted-foreground",
    dotClassName: "bg-muted-foreground/70",
  },
  writing_script: {
    label: { vi: "Đang viết kịch bản", en: "Writing script" },
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClassName: "bg-amber-500 animate-pulse",
  },
  awaiting_review: {
    label: { vi: "Chờ duyệt kịch bản", en: "Awaiting review" },
    className:
      "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    dotClassName: "bg-teal-500",
  },
  generating_clips: {
    label: { vi: "Đang tạo clips", en: "Generating clips" },
    className:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    dotClassName: "bg-purple-500 animate-pulse",
  },
  ready: {
    label: { vi: "Hoàn tất", en: "Ready" },
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClassName: "bg-emerald-500",
  },
  failed: {
    label: { vi: "Thất bại", en: "Failed" },
    className: "border-destructive/30 bg-destructive/10 text-destructive",
    dotClassName: "bg-destructive",
  },
}

export default async function StudioVideoDetailPage({ params }: PageProps) {
  const { id } = await params
  const user = await requireStudioUser()
  const locale = await getLocale()
  const isVi = locale === "vi"

  const video = await getVideoForUser(prisma, user.id, id)
  if (!video) {
    notFound()
  }

  const [characters, settings, museAccounts] = await Promise.all([
    listLibrary(user.id, "character"),
    listLibrary(user.id, "setting"),
    listMuseAccounts(user.id),
  ])

  const assignedAccount = museAccounts.find((a) => a.id === video.museAccountId)

  const statusConfig = STATUS_CONFIG[video.status] ?? STATUS_CONFIG.draft
  const statusLabel = isVi ? statusConfig.label.vi : statusConfig.label.en

  return (
    <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-5 p-4 md:p-6">
      {/* Top Bar: Studio Navigation + Back link */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StudioNav locale={locale} />
        <Link
          href="/youtube"
          className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          {isVi ? "Quay lại danh sách video" : "Back to videos"}
        </Link>
      </div>

      {/* Video Overview Header */}
      <header className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-xl md:text-2xl font-bold tracking-tight text-foreground">
                {video.name}
              </h1>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  statusConfig.className
                )}
              >
                <span
                  className={cn("size-1.5 rounded-full", statusConfig.dotClassName)}
                />
                {statusLabel}
              </span>
            </div>
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              {isVi ? "Tạo lúc: " : "Created: "}
              {video.createdAt.toLocaleString(isVi ? "vi-VN" : "en-US")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Muse Account */}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              <UserCheck className="h-3.5 w-3.5 text-primary" />
              {assignedAccount
                ? assignedAccount.name
                : isVi
                  ? "Chưa chọn tài khoản Muse"
                  : "No Muse account"}
            </span>

            {/* Aspect */}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              {video.aspect === "9:16" ? (
                <Smartphone className="h-3.5 w-3.5 text-primary" />
              ) : (
                <Monitor className="h-3.5 w-3.5 text-primary" />
              )}
              {video.aspect === "9:16"
                ? isVi
                  ? "Dọc (9:16 Shorts)"
                  : "Vertical (9:16)"
                : isVi
                  ? "Ngang (16:9 Standard)"
                  : "Horizontal (16:9)"}
            </span>

            {/* Language */}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              <Globe className="h-3.5 w-3.5 text-primary" />
              {video.language === "en"
                ? isVi
                  ? "Tiếng Anh"
                  : "English"
                : isVi
                  ? "Tiếng Việt"
                  : "Vietnamese"}
            </span>

            {/* Pipeline */}
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              AI Muse
            </span>

            {/* Delete Video Button */}
            <DeleteVideoButton
              videoId={video.id}
              videoName={video.name}
              locale={locale}
              mode="detail"
            />
          </div>
        </div>

        {/* Video Idea & Style details */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-border/60">
          <div className="md:col-span-2 space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              {isVi ? "Ý tưởng video" : "Video idea"}
            </span>
            <p className="text-sm text-foreground/95 leading-relaxed whitespace-pre-wrap">
              {video.idea}
            </p>
          </div>

          {video.style && (
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-muted-foreground" />
                {isVi ? "Phong cách nghệ thuật" : "Art style"}
              </span>
              <p className="text-sm text-foreground/95 leading-relaxed">
                {video.style}
              </p>
            </div>
          )}
        </div>
      </header>

      {/* Job status banner if active or failed */}
      <JobStatus
        videoId={video.id}
        videoStatus={video.status}
        latestJob={video.latestJob}
        locale={locale}
      />

      {/* Main Scene Review and Editor */}
      <main className="min-w-0">
        <SceneEditor
          video={video}
          characters={characters}
          settings={settings}
          accounts={museAccounts}
          locale={locale}
          key={`${video.id}-${video.updatedAt.getTime()}`}
        />
      </main>
    </div>
  )
}
