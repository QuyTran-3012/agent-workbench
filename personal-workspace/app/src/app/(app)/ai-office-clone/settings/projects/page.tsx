import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, FolderGit2, Settings, Workflow } from "lucide-react"

import { ProjectSettingsForm } from "@/components/ai-office-clone/project-settings-form"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { listProjectsService } from "@/modules/ai-office-clone/service"
import { requireUser } from "@/server/session"

export default async function AiOfficeCloneProjectsPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale as Locale]

  const rawProjects = await listProjectsService()
  const initialProjects = rawProjects.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
    repoRoot: p.repoRoot,
    defaultBranch: p.defaultBranch,
    protectedBranches: Array.isArray(p.protectedBranches)
      ? (p.protectedBranches as string[])
      : ["main"],
    concurrencyLimit: p.concurrencyLimit,
    deployConfig: p.deployConfig,
    version: p.version,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }))

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Header */}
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
            <FolderGit2 className="size-3.5" />
            {t.aiOfficeClone.projects.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOfficeClone.projects.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOfficeClone.projects.description}
          </p>
        </div>
      </header>

      {/* Main Settings Form */}
      <ProjectSettingsForm
        initialProjects={initialProjects}
        locale={locale}
      />
    </section>
  )
}
