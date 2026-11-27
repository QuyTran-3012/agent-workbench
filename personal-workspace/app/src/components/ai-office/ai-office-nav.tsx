"use client"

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

function TabRow({ tabs, label }: { tabs: { href: string; text: string; active: boolean }[]; label: string }) {
  return (
    <nav aria-label={label} className="max-w-full overflow-x-auto">
      <div className="inline-flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all",
              tab.active
                ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            )}
          >
            {tab.text}
          </Link>
        ))}
      </div>
    </nav>
  )
}

export function AiOfficeNav({ labels }: { labels: Labels }) {
  const pathname = usePathname()
  const under = (path: string) => pathname === path || Boolean(pathname?.startsWith(`${path}/`))
  const inSettings = under(SETTINGS)

  return (
    <div className="flex max-w-full flex-col gap-2">
      <TabRow
        label={labels.label}
        tabs={MAIN.map((t) => ({
          href: t.href,
          text: labels[t.key],
          active: t.href === BASE ? pathname === BASE : under("match" in t ? t.match : t.href),
        }))}
      />
      {inSettings && (
        <nav aria-label={labels.settings} className="flex max-w-full flex-wrap items-center gap-3">
          {SETTINGS_GROUPS.map((group) => (
            <div key={group.key} className="flex max-w-full flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {labels.settingsGroups[group.key]}
              </span>
              <div className="max-w-full overflow-x-auto">
                <div className="inline-flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
                  {group.tabs.map((key) => {
                    const href = `${SETTINGS}/${key}`
                    const active = under(href)
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "inline-flex h-8 items-center whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-all",
                          active
                            ? "bg-background text-foreground shadow-xs ring-1 ring-border/60"
                            : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
                        )}
                      >
                        {labels[key]}
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>
          ))}
        </nav>
      )}
    </div>
  )
}
