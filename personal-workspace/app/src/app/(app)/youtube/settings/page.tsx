import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { StudioSettingsTabs } from "@/components/studio/studio-settings-tabs"
import { getLocale } from "@/lib/get-locale"
import { listApiProviders } from "@/modules/api-keys/api-keys-repo"
import { requireStudioUser } from "@/modules/studio/access"
import { getAiSettingsView } from "@/modules/studio/ai-settings"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"

export default async function StudioSettingsPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()
  const [settings, museAccounts, providers] = await Promise.all([
    getAiSettingsView(user.id),
    listMuseAccounts(user.id),
    listApiProviders(user.id),
  ])

  return (
    <StudioPageShell locale={locale}>
      <main className="min-w-0">
        <StudioSettingsTabs
          locale={locale}
          aiSettings={settings}
          accounts={museAccounts}
          providers={providers}
        />
      </main>
    </StudioPageShell>
  )
}
