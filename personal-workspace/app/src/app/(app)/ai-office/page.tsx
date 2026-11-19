import Link from "next/link"
import { notFound } from "next/navigation"
import { Workflow } from "lucide-react"

import { MissionControl } from "@/components/ai-office/mission-control"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { initialMissionState, projectEvents } from "@/modules/ai-office/event-projection"
import { getEventsAfter } from "@/modules/ai-office/events"
import { listProjectsService } from "@/modules/ai-office/service"
import { requireUser } from "@/server/session"

const EVENT_WINDOW = 2000

export default async function AiOfficePage({
  searchParams,
}: {
  searchParams?: Promise<{ project?: string }>
} = {}) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale]

  const projects = await listProjectsService()
  const wanted = (await searchParams)?.project
  const project = projects.find((p) => p.id === wanted) ?? projects[0]
  // shortcut: getEventsAfter returns the oldest rows first, so a project past EVENT_WINDOW events starts mid-history.
  const state = project
    ? projectEvents(initialMissionState(), await getEventsAfter(project.id, null, EVENT_WINDOW))
    : null

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      <header className="flex flex-col gap-1 sm:gap-2">
        <div className="flex items-center gap-2 text-primary">
          <Workflow className="size-5 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t.nav.aiOffice}
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {t.aiOffice.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.aiOffice.description}
        </p>
      </header>

      {project && state ? (
        <MissionControl
          initialState={state}
          projectId={project.id}
          labels={t.aiOffice.mission}
        />
      ) : (
        <Card className="border-dashed">
          <CardHeader className="text-center sm:text-left">
            <div className="mx-auto sm:mx-0 mb-2 flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <Workflow className="size-6" aria-hidden="true" />
            </div>
            <CardTitle className="text-lg text-foreground">
              {t.aiOffice.emptyTitle}
            </CardTitle>
            <CardDescription>
              {t.aiOffice.emptyDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/ai-office/settings/projects" className={buttonVariants({ size: "sm" })}>
              {t.aiOffice.createProject}
            </Link>
          </CardContent>
        </Card>
      )}
    </section>
  )
}
