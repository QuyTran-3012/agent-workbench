"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Clapperboard, FolderHeart, SlidersHorizontal } from "lucide-react"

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
    {
      href: "/youtube",
      label: labels.videos,
      active: isVideos,
      icon: Clapperboard,
    },
    {
      href: "/youtube/library",
      label: labels.library,
      active: isLibrary,
      icon: FolderHeart,
    },
    {
      href: "/youtube/settings",
      label: labels.settings,
      active: isSettings,
      icon: SlidersHorizontal,
    },
  ]

  return (
    <nav aria-label="Studio navigation" className="flex items-center">
      <div className="inline-flex gap-1 overflow-x-auto rounded-lg border border-border bg-muted/40 p-1">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all",
                tab.active
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                  : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  tab.active ? "text-primary" : "text-muted-foreground"
                )}
              />
              <span>{tab.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
