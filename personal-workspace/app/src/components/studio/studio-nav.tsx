"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export function StudioNav({ locale }: { locale: Locale }) {
  const pathname = usePathname()
  const t = dictionaries[locale] as unknown as {
    studio?: {
      nav?: {
        videos?: string
        library?: string
        settings?: string
      }
    }
  }

  const labels = {
    videos: t?.studio?.nav?.videos ?? (locale === "vi" ? "Video" : "Videos"),
    library:
      t?.studio?.nav?.library ?? (locale === "vi" ? "Thư viện" : "Library"),
    settings:
      t?.studio?.nav?.settings ?? (locale === "vi" ? "Cài đặt" : "Settings"),
  }

  const isSettings = pathname.startsWith("/youtube/settings")
  const isLibrary = pathname.startsWith("/youtube/library")
  const isVideos = !isSettings && !isLibrary

  const tabs = [
    { href: "/youtube", label: labels.videos, active: isVideos },
    { href: "/youtube/library", label: labels.library, active: isLibrary },
    { href: "/youtube/settings", label: labels.settings, active: isSettings },
  ]

  return (
    <nav
      aria-label="Studio navigation"
      className="flex border-b border-border"
    >
      <div className="flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex h-9 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors",
              tab.active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground"
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
