"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import type { Dictionary } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type Labels = Dictionary["aiOffice"]["nav"]

const BASE = "/ai-office"
const SETTINGS = `${BASE}/settings`

const MAIN = [
  { href: BASE, key: "overview" },
  { href: `${BASE}/work`, key: "work" },
  { href: `${BASE}/releases`, key: "releases" },
  { href: `${BASE}/audit`, key: "audit" },
  { href: `${SETTINGS}/projects`, key: "settings", match: SETTINGS },
] as const

const SETTINGS_GROUPS = [
  {
    key: "agents",
    tabs: ["roles", "clis", "skills", "rules", "workflows"],
  },
  {
    key: "connections",
    tabs: ["projects", "telegram"],
  },
] as const

function TabRow({
  tabs,
  label,
  as = "nav",
}: {
  tabs: { href: string; text: string; active: boolean }[]
  label: string
  as?: "nav" | "div"
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = React.useState(false)
  const [canScrollRight, setCanScrollRight] = React.useState(false)

  const activeHref = tabs.find((tab) => tab.active)?.href ?? ""

  const updateScrollState = React.useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    setCanScrollLeft(el.scrollLeft > 2)
    setCanScrollRight(maxScroll - el.scrollLeft > 2)
  }, [])

  React.useEffect(() => {
    updateScrollState()
    const el = scrollRef.current
    if (!el) return
    const activeEl = el.querySelector<HTMLElement>('[aria-current="page"]')
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" })
    }
    window.addEventListener("resize", updateScrollState)
    return () => window.removeEventListener("resize", updateScrollState)
  }, [activeHref, updateScrollState])

  const Container = as

  return (
    <div className="relative w-full max-w-full min-w-0">
      <Container
        ref={scrollRef}
        aria-label={as === "nav" ? label : undefined}
        onScroll={updateScrollState}
        className="w-full max-w-full overflow-x-auto scroll-smooth"
      >
        <div className="inline-flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all",
                tab.active
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                  : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
              )}
            >
              {tab.text}
            </Link>
          ))}
        </div>
      </Container>
      <div
        aria-hidden="true"
        data-scroll-cue="left"
        className={cn(
          "pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-background to-transparent transition-opacity",
          canScrollLeft ? "opacity-100" : "opacity-0"
        )}
      />
      <div
        aria-hidden="true"
        data-scroll-cue="right"
        className={cn(
          "pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent transition-opacity",
          canScrollRight ? "opacity-100" : "opacity-0"
        )}
      />
    </div>
  )
}

export function AiOfficeNav({ labels }: { labels: Labels }) {
  const pathname = usePathname()
  const under = (path: string) => pathname === path || Boolean(pathname?.startsWith(`${path}/`))
  const inSettings = under(SETTINGS)

  return (
    <div className="flex w-full max-w-full min-w-0 flex-col gap-2">
      <TabRow
        label={labels.label}
        tabs={MAIN.map((t) => ({
          href: t.href,
          text: labels[t.key],
          active: t.href === BASE ? pathname === BASE : under("match" in t ? t.match : t.href),
        }))}
      />
      {inSettings && (
        <nav aria-label={labels.settings} className="flex w-full max-w-full min-w-0 flex-wrap items-center gap-3">
          {SETTINGS_GROUPS.map((group) => (
            <div key={group.key} className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {labels.settingsGroups[group.key]}
              </span>
              <TabRow
                as="div"
                label={labels.settingsGroups[group.key]}
                tabs={group.tabs.map((key) => {
                  const href = `${SETTINGS}/${key}`
                  return {
                    href,
                    text: labels[key],
                    active: under(href),
                  }
                })}
              />
            </div>
          ))}
        </nav>
      )}
    </div>
  )
}
