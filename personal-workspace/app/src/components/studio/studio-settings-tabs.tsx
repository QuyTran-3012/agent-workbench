"use client"

import { useState } from "react"
import { Sparkles, Video } from "lucide-react"

import { AiSettingsForm } from "@/components/studio/ai-settings-form"
import { MuseAccountsCard } from "@/components/studio/muse-accounts-card"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { AiSettingsView } from "@/modules/studio/ai-settings"
import type { MuseAccountView } from "@/modules/studio/muse-accounts"

export type StudioSettingsTabsProps = {
  locale: Locale
  aiSettings: AiSettingsView
  accounts: MuseAccountView[]
}

export function StudioSettingsTabs({
  locale,
  aiSettings,
  accounts,
}: StudioSettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<"ai" | "muse">("ai")
  const isVi = locale === "vi"

  return (
    <div className="flex flex-col gap-6">
      {/* Sub tabs styled like LibraryList */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("ai")}
            className={cn(
              "inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer",
              activeTab === "ai"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Sparkles className="size-4" />
            <span>{isVi ? "AI viết kịch bản" : "AI Scriptwriting"}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("muse")}
            className={cn(
              "inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer",
              activeTab === "muse"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Video className="size-4" />
            <span>{isVi ? "Tài khoản & Cài đặt Muse" : "Muse AI"}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              {accounts.length}
            </span>
          </button>
        </div>
      </div>

      {/* Tab contents */}
      <div className="min-w-0">
        {activeTab === "ai" ? (
          <AiSettingsForm locale={locale} initialSettings={aiSettings} />
        ) : (
          <MuseAccountsCard
            accounts={accounts}
            locale={locale}
            initialClipTimeoutSec={aiSettings.clipTimeoutSec}
          />
        )}
      </div>
    </div>
  )
}
