import { LibraryList } from "@/components/studio/library-list"
import { StudioNav } from "@/components/studio/studio-nav"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { requireStudioUser } from "@/modules/studio/access"
import { listLibrary } from "@/modules/studio/library"

export default async function StudioLibraryPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()

  const [characters, settings] = await Promise.all([
    listLibrary(user.id, "character"),
    listLibrary(user.id, "setting"),
  ])

  const dict = dictionaries[locale] as unknown as {
    studio?: {
      title?: string
      description?: string
      library?: {
        pageTitle?: string
        pageDescription?: string
      }
    }
  }

  const title =
    dict?.studio?.library?.pageTitle ??
    (locale === "vi" ? "Thư viện Studio" : "Studio Library")
  const description =
    dict?.studio?.library?.pageDescription ??
    (locale === "vi"
      ? "Quản lý nhân vật và bối cảnh tái sử dụng cho các kịch bản video AI Muse."
      : "Manage reusable characters and settings for AI Muse video scripts.")

  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1 border-b pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>

      <StudioNav locale={locale} />

      <main className="min-w-0">
        <LibraryList
          locale={locale}
          characters={characters}
          settings={settings}
        />
      </main>
    </div>
  )
}
