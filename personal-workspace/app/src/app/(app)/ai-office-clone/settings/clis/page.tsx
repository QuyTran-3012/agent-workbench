import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Settings, Terminal, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"
import { getLatestCliChecks } from "@/modules/ai-office-clone/cli-health"
import { CliHealthPanel } from "@/components/ai-office-clone/cli-health-panel"

export default async function AiOfficeCloneClisPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale]

  const initialChecks = await getLatestCliChecks()

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Navigation */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office-clone"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Workflow className="size-3.5" />
            {t.nav.aiOfficeClone}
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
            {t.aiOfficeClone.clis.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOfficeClone.clis.description}
          </p>
        </div>
      </header>

      {/* Main Health Panel */}
      <CliHealthPanel initialChecks={initialChecks} locale={locale} />
    </section>
  )
}
