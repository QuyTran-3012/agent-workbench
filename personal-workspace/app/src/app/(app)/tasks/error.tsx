"use client"

import { AlertCircle, RotateCw } from "lucide-react"
import Link from "next/link"
import { useSyncExternalStore } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import { LOCALE_COOKIE, toLocale, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { getTasksMessages } from "@/modules/tasks/messages"

function subscribeLocaleChange(callback: () => void) {
  window.addEventListener("focus", callback)
  return () => window.removeEventListener("focus", callback)
}

function readClientLocale(): Locale {
  if (typeof document === "undefined") return "en"
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${LOCALE_COOKIE}=`))
  return toLocale(match ? decodeURIComponent(match.split("=")[1] ?? "") : undefined)
}

function getServerLocaleSnapshot(): Locale {
  return "en"
}

export default function TasksErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const locale = useSyncExternalStore(
    subscribeLocaleChange,
    readClientLocale,
    getServerLocaleSnapshot
  )
  const t = getTasksMessages(locale)

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
      <section
        role="alert"
        className="flex flex-col items-start gap-4 rounded-xl border border-destructive/40 bg-card p-6"
      >
        <div className="flex items-center gap-2 text-destructive">
          <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
          <h1 className="text-lg font-semibold">{t.errorTitle}</h1>
        </div>
        <p className="max-w-xl text-sm text-muted-foreground">
          {t.errorDescription}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="default"
            onClick={reset}
            className="min-h-11 gap-2 px-4 md:min-h-9"
          >
            <RotateCw className="size-4" aria-hidden="true" />
            <span>{t.errorRetry}</span>
          </Button>
          <Link
            href="/tasks"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-11 px-4 md:min-h-9"
            )}
          >
            {t.backToTasks}
          </Link>
        </div>
      </section>
    </div>
  )
}
