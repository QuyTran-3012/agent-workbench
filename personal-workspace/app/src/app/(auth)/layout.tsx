import { redirect } from "next/navigation"

import { LanguageSwitch } from "@/components/language-switch"
import { ThemeToggle } from "@/components/theme-toggle"
import { getLocale } from "@/lib/get-locale"
import { getSessionUser } from "@/server/session"

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (await getSessionUser()) redirect("/")
  const locale = await getLocale()
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between gap-4 p-4 sm:px-6">
        <span className="text-sm font-semibold">Personal Workspace</span>
        <div className="flex shrink-0 items-center gap-1">
          <LanguageSwitch locale={locale} />
          <ThemeToggle locale={locale} />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        {children}
      </main>
    </div>
  )
}
