import Link from "next/link"
import {
  ArrowRight,
  Calendar,
  Film,
  Monitor,
  Plus,
  Smartphone,
  Sparkles,
} from "lucide-react"

import { DeleteVideoButton } from "@/components/studio/delete-video-button"
import { StudioNav } from "@/components/studio/studio-nav"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { requireStudioUser } from "@/modules/studio/access"
import { listVideos } from "@/modules/studio/videos"

type StatusBadgeConfig = {
  label: { vi: string; en: string }
  className: string
  dotClassName: string
}

const STATUS_CONFIG: Record<string, StatusBadgeConfig> = {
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

function formatDate(date: Date, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ")
  }
}

export default async function StudioVideosPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()
  const videos = await listVideos(user.id)

  const dict = dictionaries[locale] as unknown as {
    studio?: {
      title?: string
      description?: string
    }
  }

  const title =
    dict?.studio?.title ??
    (locale === "vi" ? "YouTube Studio" : "YouTube Studio")
  const description =
    dict?.studio?.description ??
    (locale === "vi"
      ? "Sản xuất video tự động bằng quy trình AI Muse & Remotion."
      : "Automated video production pipeline with AI Muse & Remotion.")

  const isVi = locale === "vi"

  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>

        <div>
          <Link
            href="/youtube/new"
            className={cn(buttonVariants({ variant: "default" }))}
          >
            <Plus className="mr-2 h-4 w-4" />
            {isVi ? "Tạo video mới" : "New video"}
          </Link>
        </div>
      </header>

      <StudioNav locale={locale} />

      <main className="min-w-0">
        {videos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border p-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Film className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold">
              {isVi ? "Chưa có video nào" : "No videos yet"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm">
              {isVi
                ? "Bắt đầu sản xuất bằng cách tạo video đầu tiên từ ý tưởng của bạn với AI Muse."
                : "Get started by creating your first video from an idea using AI Muse."}
            </p>
            <div className="mt-6">
              <Link
                href="/youtube/new"
                className={cn(buttonVariants({ variant: "default" }))}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {isVi ? "Tạo video mới" : "Create new video"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => {
              const status =
                STATUS_CONFIG[video.status] ?? {
                  label: { vi: video.status, en: video.status },
                  className: "border-border bg-muted text-muted-foreground",
                  dotClassName: "bg-muted-foreground",
                }
              const isPortrait = video.aspect === "9:16"

              return (
                <Link
                  key={video.id}
                  href={`/youtube/videos/${video.id}`}
                  className="group block focus-visible:outline-none"
                >
                  <Card className="h-full justify-between transition-all hover:border-primary/40 hover:shadow-md">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted/40 text-primary">
                            {isPortrait ? (
                              <Smartphone className="size-4" />
                            ) : (
                              <Monitor className="size-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <CardTitle className="truncate font-mono text-sm font-semibold tracking-tight group-hover:text-primary transition-colors">
                              {video.name}
                            </CardTitle>
                            <CardDescription className="mt-0.5 flex items-center gap-1 text-xs">
                              <Calendar className="size-3 shrink-0" />
                              <span>{formatDate(video.createdAt, locale)}</span>
                            </CardDescription>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                              status.className
                            )}
                          >
                            <span
                              className={cn("size-1.5 rounded-full", status.dotClassName)}
                            />
                            {status.label[locale]}
                          </span>

                          <DeleteVideoButton
                            videoId={video.id}
                            videoName={video.name}
                            locale={locale}
                            mode="list"
                          />
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-2">
                      <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 font-medium text-foreground/80">
                            {video.aspect}
                          </span>
                          <span>
                            {isPortrait
                              ? isVi
                                ? "Khung dọc (Shorts)"
                                : "Portrait (Shorts)"
                              : isVi
                                ? "Khung ngang (Standard)"
                                : "Landscape (Standard)"}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 font-medium text-primary opacity-80 transition-all group-hover:translate-x-0.5 group-hover:opacity-100">
                          <span>{isVi ? "Mở" : "Open"}</span>
                          <ArrowRight className="size-3.5" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
