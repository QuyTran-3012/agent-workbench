import { AlertCircle, ArrowLeft } from "lucide-react"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { getLocale } from "@/lib/get-locale"
import { cn } from "@/lib/utils"
import { getTasksMessages } from "@/modules/tasks/messages"

export default async function TaskDetailNotFoundPage() {
  const locale = await getLocale()
  const t = getTasksMessages(locale)

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-8 md:px-6 md:py-12 lg:px-8">
      <section
        role="alert"
        className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 text-center shadow-sm sm:p-8"
      >
        <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-6" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
            {t.detailNotFound.title}
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {t.detailNotFound.description}
          </p>
        </div>

        <Link
          href="/tasks"
          className={cn(
            buttonVariants({ variant: "default" }),
            "mt-2 h-9 gap-2 px-4 text-xs font-semibold"
          )}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t.detailNotFound.backButton}</span>
        </Link>
      </section>
    </div>
  )
}
