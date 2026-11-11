import { LibraryList } from "@/components/studio/library-list"
import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { getLocale } from "@/lib/get-locale"
import { requireStudioUser } from "@/modules/studio/access"
import { listLibrary } from "@/modules/studio/library"

export default async function StudioLibraryPage() {
  const user = await requireStudioUser()
  const locale = await getLocale()

  const [characters, settings] = await Promise.all([
    listLibrary(user.id, "character"),
    listLibrary(user.id, "setting"),
  ])

  return (
    <StudioPageShell locale={locale}>
      <main className="min-w-0">
        <LibraryList
          locale={locale}
          characters={characters}
          settings={settings}
        />
      </main>
    </StudioPageShell>
  )
}
