import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Settings, Users, Workflow } from "lucide-react"

import {
  RoleAssignmentTable,
  type EditableProfile,
} from "@/components/ai-office/role-assignment-table"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import {
  getEffectiveProfilesService,
  listProjectsService,
  seedProfilesService,
} from "@/modules/ai-office/service"
import { loadDefaultSkillRegistry } from "@/modules/ai-office/skills"
import { requireUser } from "@/server/session"

export default async function AiOfficeRolesPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale as Locale]

  const rawProjects = await listProjectsService()
  const projects = rawProjects.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
  }))

  let effectiveData = await getEffectiveProfilesService(null)

  // Auto-seed if profiles table is empty on first visit
  if (!effectiveData.profiles || effectiveData.profiles.length === 0) {
    try {
      await seedProfilesService(user.id, false)
      effectiveData = await getEffectiveProfilesService(null)
    } catch {
      // Continue with empty list if seed file not yet accessible
    }
  }

  const skillScopes: Record<string, "ui" | "backend"> = {}
  try {
    const { registry } = await loadDefaultSkillRegistry()
    for (const entry of registry) {
      if (entry.appliesTo) {
        skillScopes[entry.id] = entry.appliesTo
      }
    }
  } catch {
    // Continue with empty skillScopes if registry file not accessible
  }

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Header */}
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
            <Users className="size-3.5" />
            {t.aiOffice.roles.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.roles.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOffice.roles.description}
          </p>
        </div>
      </header>

      {/* Main Roles Table */}
      <RoleAssignmentTable
        initialProfiles={effectiveData.profiles as EditableProfile[]}
        initialWarning={effectiveData.warning}
        projects={projects}
        locale={locale}
        skillScopes={skillScopes}
      />
    </section>
  )
}
