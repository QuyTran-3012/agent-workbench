"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowUpRight, KeyRound, Sparkles, Video } from "lucide-react"

import { AiSettingsForm } from "@/components/studio/ai-settings-form"
import { MuseAccountsCard } from "@/components/studio/muse-accounts-card"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { ApiProviderView } from "@/modules/api-keys/types"
import type { AiSettingsView } from "@/modules/studio/ai-settings"
import type { MuseAccountView } from "@/modules/studio/muse-accounts"

export type StudioSettingsTabsProps = {
  locale: Locale
  aiSettings: AiSettingsView
  accounts: MuseAccountView[]
  providers?: ApiProviderView[]
}

export function StudioSettingsTabs({
  locale,
  aiSettings,
  accounts,
  providers = [],
}: StudioSettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<"ai" | "muse">("ai")
  const isVi = locale === "vi"

  return (
    <div className="flex flex-col gap-6">
      {/* Sub tabs styled like LibraryList */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("ai")}
            className={cn(
              "inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:gap-2 sm:px-3.5 sm:text-sm",
              activeTab === "ai"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Sparkles className="size-4 shrink-0" />
            <span>{isVi ? "AI viết kịch bản" : "AI Scriptwriting"}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("muse")}
            className={cn(
              "inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:gap-2 sm:px-3.5 sm:text-sm",
              activeTab === "muse"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Video className="size-4 shrink-0" />
            <span>{isVi ? "Tài khoản & Cài đặt Muse" : "Muse AI"}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">
              {accounts.length}
            </span>
          </button>
        </div>

        <Link
          href="/settings/api-keys"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors sm:text-sm"
        >
          <KeyRound className="size-4 shrink-0 text-amber-500" />
          <span>
            {isVi
              ? "Cài đặt Khóa API & YouTube Data API"
              : "API Keys & YouTube Data API"}
          </span>
          <ArrowUpRight className="size-3.5 shrink-0 opacity-70" />
        </Link>
      </div>

      {/* Tab contents */}
      <div className="min-w-0 w-full max-w-5xl">
        {activeTab === "ai" ? (
          <AiSettingsForm
            locale={locale}
            initialSettings={aiSettings}
            providers={providers}
          />
        ) : (
          <MuseAccountsCard
            accounts={accounts}
            locale={locale}
            initialClipTimeoutSec={aiSettings.clipTimeoutSec}
            initialMuseBrowserHidden={aiSettings.museBrowserHidden}
          />
        )}
      </div>
    </div>
  )
}
