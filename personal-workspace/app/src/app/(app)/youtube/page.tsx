import Link from "next/link"
import { Film, Plus, Sparkles, Video as VideoIcon } from "lucide-react"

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
}

const STATUS_CONFIG: Record<string, StatusBadgeConfig> = {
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
    className:
      "border-destructive/30 bg-destructive/10 text-destructive",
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
                }

              return (
                <Link
                  key={video.id}
                  href={`/youtube/videos/${video.id}`}
                  className="group block focus-visible:outline-none"
                >
                  <Card className="h-full transition-all group-hover:border-primary/50 group-hover:shadow-sm">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base font-medium tracking-tight group-hover:text-primary transition-colors">
                          {video.name}
                        </CardTitle>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            status.className
                          )}
                        >
                          {status.label[locale]}
                        </span>
                      </div>
                      <CardDescription className="text-xs">
                        {formatDate(video.createdAt, locale)}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1 rounded bg-muted/60 px-2 py-0.5 font-medium">
                          <VideoIcon className="h-3 w-3" />
                          {video.aspect}
                        </span>
                        <span>
                          {video.aspect === "16:9"
                            ? isVi
                              ? "Ngang"
                              : "Landscape"
                            : isVi
                              ? "Dọc"
                              : "Portrait"}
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
