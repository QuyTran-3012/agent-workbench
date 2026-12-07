"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import type { Dictionary } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type Labels = Dictionary["operations"]["nav"]

const TABS = [
  { href: "/operations/services", key: "services" },
  { href: "/operations/jobs", key: "jobs" },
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

export function OperationsNav({ labels }: { labels: Labels }) {
  const pathname = usePathname()
  const under = (path: string) => pathname === path || pathname.startsWith(`${path}/`)

  return (
    <div className="flex flex-col gap-2">
      <TabRow
        label={labels.label}
        tabs={TABS.map((t) => ({
          href: t.href,
          text: labels[t.key],
          active: under(t.href),
        }))}
      />
    </div>
  )
}
