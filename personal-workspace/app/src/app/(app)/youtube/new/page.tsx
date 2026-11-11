import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { NewVideoForm } from "@/components/studio/new-video-form"
import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { getLocale } from "@/lib/get-locale"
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

  const isVi = locale === "vi"

  return (
    <StudioPageShell locale={locale}>
      <main className="flex w-full max-w-5xl min-w-0 flex-col gap-4">
        <div>
          <Link
            href="/youtube"
            className="inline-flex min-h-[40px] items-center text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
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
    </StudioPageShell>
  )
}
