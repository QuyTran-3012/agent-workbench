import type * as React from "react"

import { StudioNav } from "@/components/studio/studio-nav"
import { dictionaries, type Locale } from "@/lib/i18n"

interface StudioPageShellProps {
  locale: Locale
  headerAction?: React.ReactNode
  children: React.ReactNode
}

export function StudioPageShell({
  locale,
  headerAction,
  children,
}: StudioPageShellProps) {
  const dict = dictionaries[locale] as unknown as {
    studio?: {
      title?: string
      description?: string
    }
  }

  const title = dict?.studio?.title ?? "YouTube Studio"
  const description =
    dict?.studio?.description ??
    (locale === "vi"
      ? "Sản xuất video tự động bằng quy trình AI Muse & Remotion."
      : "Automated video production pipeline with AI Muse & Remotion.")

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 px-3 py-4 sm:px-4 md:px-5">
      <header className="flex flex-col gap-3 border-b pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1 min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
      </header>

      <StudioNav locale={locale} />

      <div className="min-w-0">{children}</div>
    </div>
  )
}
