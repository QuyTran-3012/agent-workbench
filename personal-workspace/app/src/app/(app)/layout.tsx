import Link from "next/link"

import { AppSidebar } from "@/components/app-sidebar"
import { LanguageSwitch } from "@/components/language-switch"
import { ThemeToggle } from "@/components/theme-toggle"
import { UserAvatar } from "@/components/user-avatar"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { navItems } from "@/lib/nav"
import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { requireUser } from "@/server/session"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()
  const [locale, modules] = await Promise.all([
    getLocale(),
    getEnabledModules(user.id),
  ])
  const visibleSlugs = navItems
    .filter((item) => canAccess({ role: user.role, modules }, item.slug))
    .map((item) => item.slug)

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar locale={locale} visibleSlugs={visibleSlugs} />
      <SidebarInset className="flex h-svh flex-col overflow-hidden min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger
            className="max-md:size-11"
            aria-label={dictionaries[locale].toggleMenu}
          />
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitch locale={locale} />
            <ThemeToggle locale={locale} />
            <Link
              href="/settings/account"
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-1.5 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              aria-label={`${user.name} · ${dictionaries[locale].account.title}`}
              title={user.name}
            >
              <UserAvatar name={user.name} image={user.image} />
              <span className="hidden max-w-40 truncate text-sm font-medium md:inline">
                {user.name}
              </span>
            </Link>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto min-w-0">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
