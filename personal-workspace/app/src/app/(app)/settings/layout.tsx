import Link from "next/link"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { requireUser } from "@/server/session"

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireUser()
  const t = dictionaries[await getLocale()]
  return (
    <div className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t.nav.settings}</h1>
      <div className="flex min-w-0 flex-col gap-6 lg:flex-row">
        <nav aria-label={t.nav.settings} className="shrink-0 lg:w-48">
          <Link
            href="/settings/account"
            aria-current="page"
            className="inline-flex min-h-11 w-full items-center rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground"
          >
            {t.account.title}
          </Link>
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
