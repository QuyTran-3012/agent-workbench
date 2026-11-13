import { SettingsNav } from "@/components/settings/settings-nav"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { requireUser } from "@/server/session"

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireUser()
  const locale = await getLocale()
  const t = dictionaries[locale]

  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1 border-b pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.nav.settings}
        </h1>
      </header>
      <div className="flex min-w-0 flex-col gap-6 lg:flex-row lg:gap-10">
        <nav aria-label={t.nav.settings} className="shrink-0 lg:w-48">
          <SettingsNav
            accountLabel={t.account.title}
            apiKeysLabel={t.apiKeys.navTitle}
          />
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
