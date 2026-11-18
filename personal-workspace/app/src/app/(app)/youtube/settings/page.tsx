import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { StudioSettingsTabs } from "@/components/studio/studio-settings-tabs"
import { getLocale } from "@/lib/get-locale"
import { listApiProviders } from "@/modules/api-keys/api-keys-repo"
import { requireStudioUser } from "@/modules/studio/access"
import { getAiSettingsView } from "@/modules/studio/ai-settings"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"
import { listTikTokAccounts } from "@/modules/studio/tiktok-accounts"
import { getVoicePreference, listVoices, refreshVoicesIfStale } from "@/modules/studio/philosophy/voices"
import { isAdmin } from "@/modules/access/is-admin"
import { getScriptPrompts } from "@/modules/studio/script-prompt-store"
import { prisma } from "@/server/db"

export default async function StudioSettingsPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()
  await refreshVoicesIfStale()
  const [settings, museAccounts, tiktokAccounts, providers, voices, voicePref, scriptPrompts] = await Promise.all([
    getAiSettingsView(user.id),
    listMuseAccounts(user.id),
    listTikTokAccounts(user.id),
    listApiProviders(user.id),
    listVoices(),
    getVoicePreference(prisma, user.id),
    getScriptPrompts(prisma),
  ])

  const admin = isAdmin(user)
  return (
    <StudioPageShell locale={locale}>
      <main className="flex min-w-0 flex-col gap-6">
        <StudioSettingsTabs
          locale={locale}
          aiSettings={settings}
          accounts={museAccounts}
          tiktokAccounts={tiktokAccounts}
          providers={providers}
          voices={voices}
          voicePreference={voicePref}
          isAdmin={admin}
          prompts={
            admin
              ? [
                  {
                    key: "muse_script",
                    title: "Prompt kịch bản AI Muse",
                    usedIn: "tạo kịch bản video AI Muse (trang /youtube/new)",
                    value: scriptPrompts.muse,
                  },
                  {
                    key: "philosophy_system",
                    title: "Prompt hệ thống kênh Tách trà & chuyện đời",
                    usedIn: "tạo video triết lý (kịch bản từ ý tưởng hoặc kịch bản của bạn)",
                    value: scriptPrompts.philoSystem,
                  },
                ]
              : undefined
          }
        />
      </main>
    </StudioPageShell>
  )
}
