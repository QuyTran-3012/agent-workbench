import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Settings, Terminal, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"
import { getLatestCliChecks } from "@/modules/ai-office/cli-health"
import { CliHealthPanel } from "@/components/ai-office/cli-health-panel"
import { CliUsagePanel } from "@/components/ai-office/cli-usage-panel"
import { getCliUsage } from "@/modules/ai-office/cli-usage"
import { prisma } from "@/server/db"

export default async function AiOfficeClisPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale]

  const initialChecks = await getLatestCliChecks()
  const initialUsage = await getCliUsage(prisma)

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Navigation */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Workflow className="size-3.5" />
            {t.nav.aiOffice}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="flex items-center gap-1">
            <Settings className="size-3.5" />
            {t.nav.settings}
          </span>
          <ChevronRight className="size-3.5" />
          <span className="font-medium text-foreground flex items-center gap-1">
            <Terminal className="size-3.5" />
            CLIs
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.clis.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOffice.clis.description}
          </p>
        </div>
      </header>

      <CliUsagePanel initialUsage={initialUsage} locale={locale} />

      {/* Main Health Panel */}
      <CliHealthPanel initialChecks={initialChecks} locale={locale} />
    </section>
  )
}
