import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { NewVideoForm } from "@/components/studio/new-video-form"
import { StudioNav } from "@/components/studio/studio-nav"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { requireStudioUser } from "@/modules/studio/access"
import { getAiSettingsView } from "@/modules/studio/ai-settings"
import { listLibrary } from "@/modules/studio/library"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"

export default async function NewStudioVideoPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()
  const [settings, characters, librarySettings, museAccounts] = await Promise.all([
    getAiSettingsView(user.id),
    listLibrary(user.id, "character"),
    listLibrary(user.id, "setting"),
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

  const isVi = locale === "vi"

  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1 border-b pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>

      <StudioNav locale={locale} />

      <main className="min-w-0 flex flex-col gap-4">
        <div>
          <Link
            href="/youtube"
            className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            {isVi ? "Quay lại danh sách video" : "Back to videos"}
          </Link>
        </div>

        <NewVideoForm
          locale={locale}
          defaultLanguage={settings.defaultLanguage}
          hasApiKey={Boolean(settings.keyLast4)}
          characters={characters}
          settings={librarySettings}
          accounts={museAccounts}
        />
      </main>
    </div>
  )
}
