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
  { href: `${BASE}/batches`, key: "batches" },
  { href: `${BASE}/runtime`, key: "runtime" },
  { href: `${BASE}/jobs`, key: "jobs" },
  { href: `${SETTINGS}/projects`, key: "settings", match: SETTINGS },
] as const

const SETTINGS_TABS = ["projects", "roles", "clis", "skills", "rules", "workflows", "telegram"] as const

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
  const under = (path: string) => pathname === path || pathname.startsWith(`${path}/`)
  const inSettings = under(SETTINGS)

  return (
    <div className="flex flex-col gap-2">
      <TabRow
        label={labels.label}
        tabs={MAIN.map((t) => ({
          href: t.href,
          text: labels[t.key],
          active: t.href === BASE ? pathname === BASE : under("match" in t ? t.match : t.href),
        }))}
      />
      {inSettings && (
        <TabRow
          label={labels.settings}
          tabs={SETTINGS_TABS.map((key) => ({
            href: `${SETTINGS}/${key}`,
            text: labels[key],
            active: under(`${SETTINGS}/${key}`),
          }))}
        />
      )}
    </div>
  )
}
