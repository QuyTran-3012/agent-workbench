import { AlertCircle } from "lucide-react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { TaskBoard } from "@/components/tasks/task-board"
import { TaskCreateDialog } from "@/components/tasks/task-create-dialog"
import { TaskFilters } from "@/components/tasks/task-filters"
import { TaskList } from "@/components/tasks/task-list"
import { buttonVariants } from "@/components/ui/button"
import { getLocale } from "@/lib/get-locale"
import { cn } from "@/lib/utils"
import { requireTasksUser } from "@/modules/tasks/access"
import { getTodayDateOnly } from "@/modules/tasks/date"
import {
  buildTasksUrl,
  getTasksMessages,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import {
  getTaskBoardForUser,
  listTaskLabelsForUser,
  listTasksForUser,
} from "@/modules/tasks/service"
import { sanitizeTaskListQuery } from "@/modules/tasks/validation"

interface TasksPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function TasksPage({ searchParams }: TasksPageProps) {
  await requireTasksUser()

  const [locale, rawSearchParams] = await Promise.all([
    getLocale(),
    searchParams,
  ])
  const t = getTasksMessages(locale)
  const query = sanitizeTaskListQuery(rawSearchParams)
  const todayDate = getTodayDateOnly()
  const isBoardView = query.view === "board"

  if (isBoardView) {
    // R4: Kanban board strictly manages active workflows across status columns.
    // If the user requests archive=archived on board view, normalize the URL by redirecting
    // to view=list so active tickets are never displayed under an archived label.
    if (query.archive === "archived") {
      redirect(buildTasksUrl({ ...query, view: "list", archive: "archived" }))
    }

    const [boardResult, labelsResult] = await Promise.all([
      getTaskBoardForUser({
        filters: {
          q: query.q,
          type: query.type,
          status: query.status,
          priority: query.priority,
          attention: query.attention,
          label: query.label,
          due: query.due,
          sort: query.sort,
          todayDate,
        },
      }),
      listTaskLabelsForUser({ archive: query.archive }),
    ])

    if (!boardResult.ok) {
      if (boardResult.code === "FORBIDDEN") {
        notFound()
      }

      const message = translateTaskErrorResult(boardResult, locale)
      return (
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
          <header className="flex flex-col gap-1">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-foreground">
              {t.pageTitle}
            </h1>
            <p className="text-sm text-muted-foreground">{t.pageSubtitle}</p>
          </header>

          <section
            role="alert"
            className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-card p-6"
          >
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold">{t.errorTitle}</h2>
            </div>
            <p className="text-sm text-muted-foreground">{message}</p>
            <Link
              href={buildTasksUrl(query)}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-11 px-4 md:min-h-9"
              )}
            >
              {t.errorRetry}
            </Link>
          </section>
        </div>
      )
    }

    const availableLabels = labelsResult.ok ? labelsResult.data : []

    return (
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-foreground">
              {t.pageTitle}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.pageSubtitle}
            </p>
          </div>

          <div className="shrink-0">
            <TaskCreateDialog
              locale={locale}
              availableLabels={availableLabels}
            />
          </div>
        </header>

        <TaskFilters
          locale={locale}
          query={query}
          availableLabels={availableLabels}
        />

        <TaskBoard
          locale={locale}
          initialBoard={boardResult.data}
          query={query}
          todayDate={todayDate}
          availableLabels={availableLabels}
        />
      </div>
    )
  }

  // List View
  const [tasksResult, labelsResult] = await Promise.all([
    listTasksForUser(query),
    listTaskLabelsForUser({ archive: query.archive }),
  ])

  if (!tasksResult.ok) {
    if (tasksResult.code === "FORBIDDEN") {
      notFound()
    }

    const message = translateTaskErrorResult(tasksResult, locale)
    return (
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
        <header className="flex flex-col gap-1">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-foreground">
            {t.pageTitle}
          </h1>
          <p className="text-sm text-muted-foreground">{t.pageSubtitle}</p>
        </header>

        <section
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-card p-6"
        >
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold">{t.errorTitle}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{message}</p>
          <Link
            href={buildTasksUrl(query)}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-11 px-4 md:min-h-9"
            )}
          >
            {t.errorRetry}
          </Link>
        </section>
      </div>
    )
  }

  const availableLabels = labelsResult.ok ? labelsResult.data : []

  if (
    tasksResult.data.items.length === 0 &&
    tasksResult.data.total > 0 &&
    query.page > tasksResult.data.totalPages
  ) {
    redirect(
      buildTasksUrl({
        ...query,
        page: tasksResult.data.totalPages,
      })
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-foreground">
            {t.pageTitle}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.pageSubtitle}
          </p>
        </div>

        <div className="shrink-0">
          <TaskCreateDialog
            locale={locale}
            availableLabels={availableLabels}
          />
        </div>
      </header>

      <TaskFilters
        locale={locale}
        query={query}
        availableLabels={availableLabels}
      />

      <TaskList
        locale={locale}
        query={query}
        data={tasksResult.data}
        todayDate={todayDate}
        availableLabels={availableLabels}
      />
    </div>
  )
}
