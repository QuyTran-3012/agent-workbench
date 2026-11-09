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
} from "lucide-react"

import { JobStatus } from "@/components/studio/job-status"
import { SceneEditor } from "@/components/studio/scene-editor"
import { StudioNav } from "@/components/studio/studio-nav"
import { getLocale } from "@/lib/get-locale"
import { cn } from "@/lib/utils"
import { requireStudioUser } from "@/modules/studio/access"
import { listLibrary } from "@/modules/studio/library"
import { getVideoForUser } from "@/modules/studio/videos"
import { prisma } from "@/server/db"

interface PageProps {
  params: Promise<{ id: string }>
}

const STATUS_CONFIG: Record<
  string,
  { label: { vi: string; en: string }; className: string }
> = {
  draft: {
    label: { vi: "Bản nháp", en: "Draft" },
    className: "border-border bg-muted text-muted-foreground",
  },
  writing_script: {
    label: { vi: "Đang viết kịch bản", en: "Writing script" },
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  awaiting_review: {
    label: { vi: "Chờ duyệt kịch bản", en: "Awaiting review" },
    className:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  generating_clips: {
    label: { vi: "Đang tạo clips", en: "Generating clips" },
    className:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
  },
  ready: {
    label: { vi: "Hoàn tất", en: "Ready" },
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  failed: {
    label: { vi: "Thất bại", en: "Failed" },
    className: "border-destructive/30 bg-destructive/10 text-destructive",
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

  const [characters, settings] = await Promise.all([
    listLibrary(user.id, "character"),
    listLibrary(user.id, "setting"),
  ])

  const statusConfig = STATUS_CONFIG[video.status] ?? STATUS_CONFIG.draft
  const statusLabel = isVi ? statusConfig.label.vi : statusConfig.label.en

  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      {/* Studio Navigation Bar */}
      <StudioNav locale={locale} />

      {/* Back button */}
      <div>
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
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
                {video.name}
              </h1>
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide",
                  statusConfig.className
                )}
              >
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
            {/* Aspect */}
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              {video.aspect === "9:16" ? (
                <Smartphone className="h-3.5 w-3.5 text-purple-500" />
              ) : (
                <Monitor className="h-3.5 w-3.5 text-blue-500" />
              )}
              {video.aspect === "9:16"
                ? isVi
                  ? "Dọc (9:16 Shorts/Reels)"
                  : "Vertical (9:16)"
                : isVi
                  ? "Ngang (16:9 Standard)"
                  : "Horizontal (16:9)"}
            </span>

            {/* Language */}
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              <Globe className="h-3.5 w-3.5 text-emerald-500" />
              {video.language === "en"
                ? isVi
                  ? "Tiếng Anh"
                  : "English"
                : isVi
                  ? "Tiếng Việt"
                  : "Vietnamese"}
            </span>

            {/* Pipeline */}
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              AI Muse
            </span>
          </div>
        </div>

        {/* Video Idea & Style details */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-border/60">
          <div className="md:col-span-2 space-y-1">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {isVi ? "Ý tưởng video:" : "Video idea:"}
            </span>
            <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">
              {video.idea}
            </p>
          </div>

          {video.style && (
            <div className="space-y-1">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                <Palette className="h-3.5 w-3.5 text-muted-foreground" />
                {isVi ? "Phong cách nghệ thuật:" : "Art style:"}
              </span>
              <p className="text-sm text-foreground/90 leading-relaxed">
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
          locale={locale}
          key={`${video.id}-${video.updatedAt.getTime()}`}
        />
      </main>
    </div>
  )
}
