import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { VoiceSettings } from "@/components/studio/voice-settings"
import { StudioSettingsTabs } from "@/components/studio/studio-settings-tabs"
import { getLocale } from "@/lib/get-locale"
import { listApiProviders } from "@/modules/api-keys/api-keys-repo"
import { requireStudioUser } from "@/modules/studio/access"
import { getAiSettingsView } from "@/modules/studio/ai-settings"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"
import { getVoicePreference, listVoices, refreshVoicesIfStale } from "@/modules/studio/philosophy/voices"
import { isAdmin } from "@/modules/access/is-admin"
import { prisma } from "@/server/db"

export default async function StudioSettingsPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()
  await refreshVoicesIfStale()
  const [settings, museAccounts, providers, voices, voicePref] = await Promise.all([
    getAiSettingsView(user.id),
    listMuseAccounts(user.id),
    listApiProviders(user.id),
    listVoices(),
    getVoicePreference(prisma, user.id),
  ])

  return (
    <StudioPageShell locale={locale}>
      <main className="flex min-w-0 flex-col gap-6">
        <StudioSettingsTabs
          locale={locale}
          aiSettings={settings}
          accounts={museAccounts}
          providers={providers}
        />
        <VoiceSettings voices={voices} preference={voicePref} isAdmin={isAdmin(user)} />
      </main>
    </StudioPageShell>
  )
}
