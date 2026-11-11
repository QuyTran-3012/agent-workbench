import { StudioNav } from "@/components/studio/studio-nav"
import { StudioSettingsTabs } from "@/components/studio/studio-settings-tabs"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { requireStudioUser } from "@/modules/studio/access"
import { getAiSettingsView } from "@/modules/studio/ai-settings"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"

export default async function StudioSettingsPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()
  const [settings, museAccounts] = await Promise.all([
    getAiSettingsView(user.id),
    listMuseAccounts(user.id),
  ])

  const dict = dictionaries[locale] as unknown as {
    studio?: {
      title?: string
      description?: string
    }
  }

  const title =
    dict?.studio?.title ??
    (locale === "vi" ? "YouTube Studio" : "YouTube Studio")
  const description =
    dict?.studio?.description ??
    (locale === "vi"
      ? "Sản xuất video tự động bằng quy trình AI Muse & Remotion."
      : "Automated video production pipeline with AI Muse & Remotion.")

  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1 border-b pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>

      <StudioNav locale={locale} />

      <main className="min-w-0">
        <StudioSettingsTabs
          locale={locale}
          aiSettings={settings}
          accounts={museAccounts}
        />
      </main>
    </div>
  )
}
