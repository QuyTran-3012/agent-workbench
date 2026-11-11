"use client"

import {
  AlertCircle,
  Calendar,
  Clapperboard,
  Clock,
  ListTodo,
  Settings,
  Sparkles,
} from "lucide-react"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  getTodayMessages,
} from "@/modules/today/messages"
import type { TodayDashboardData } from "@/modules/today/service"
import {
  TaskDueDateBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  TaskTypeBadge,
} from "@/components/tasks/task-badge"
import { formatDateTimeInVietnam } from "@/modules/tasks/date"
import type { TaskSummaryDTO } from "@/modules/tasks/types"

import { TodaySection } from "./today-section"

export type TodayDashboardProps = {
  locale: Locale
  data: TodayDashboardData
}

export function TodayDashboard({ locale, data }: TodayDashboardProps) {
  const t = getTodayMessages(locale)
  const { formattedDate, todayDate, tasksSource, studioSource } = data

  const hasTasks = tasksSource.hasAccess
  const hasStudio = studioSource.hasAccess
  const hasAnyModule = hasTasks || hasStudio

  const tasksSummary = tasksSource.data
  const studioSummary = studioSource.data

  const overdueItems = tasksSummary?.overdue.items ?? []
  const todayItems = tasksSummary?.today.items ?? []
  const inProgressItems = tasksSummary?.inProgress.items ?? []
  const hasAnyAttentionTickets =
    overdueItems.length > 0 ||
    todayItems.length > 0 ||
    inProgressItems.length > 0

  function renderTaskRow(task: TaskSummaryDTO, group: "overdue" | "today" | "in_progress") {
    const detailHref = `/tasks/${encodeURIComponent(task.ticketKey)}?returnTo=${encodeURIComponent("/")}`

    return (
      <article
        key={task.id}
        className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-background/50 p-3 transition-colors hover:border-border hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
          <Link
            href={detailHref}
            className="font-mono text-xs font-bold text-muted-foreground hover:text-foreground shrink-0"
          >
            {task.ticketKey}
          </Link>
          <TaskTypeBadge type={task.type} locale={locale} />
          <h4 className="line-clamp-1 text-xs font-medium text-foreground">
            <Link href={detailHref} className="hover:underline">
              {task.title}
            </Link>
          </h4>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-1 sm:pt-0">
          <TaskPriorityBadge priority={task.priority} locale={locale} />
          {task.dueDate ? (
            <TaskDueDateBadge
              dueDate={task.dueDate}
              status={task.status}
              todayDate={todayDate}
              locale={locale}
            />
          ) : null}
          {group !== "today" && (
            <TaskStatusBadge status={task.status} locale={locale} />
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
      {/* Top Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-foreground">
            {t.pageTitle}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground capitalize">
              {formattedDate}
            </span>
            <span>&middot;</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3 text-muted-foreground" aria-hidden="true" />
              <span>{t.timezoneLabel}</span>
            </span>
          </p>
        </div>

        {hasTasks ? (
          <Link
            href="/tasks"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "h-9 gap-1.5 text-xs font-semibold self-start sm:self-auto"
            )}
          >
            <ListTodo className="size-4" />
            <span>{t.viewTasksButton}</span>
          </Link>
        ) : null}
      </header>

      {/* When no modules are enabled for this user */}
      {!hasAnyModule ? (
        <section
          role="region"
          aria-label={t.emptyNoModulesTitle}
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-8 text-center sm:p-12"
        >
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
            <Sparkles className="size-6" />
          </div>
          <h2 className="text-base font-semibold text-foreground">
            {t.emptyNoModulesTitle}
          </h2>
          <p className="mt-2 max-w-md text-xs text-muted-foreground leading-relaxed">
            {t.emptyNoModulesDescription}
          </p>
          <Link
            href="/settings"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "mt-5 h-9 gap-1.5 text-xs font-medium"
            )}
          >
            <Settings className="size-4" />
            <span>{t.goToSettings}</span>
          </Link>
        </section>
      ) : (
        /* Main Responsive Grid Layout (Desktop 2-Col or 1-Col, Mobile 1-Col) */
        <div
          className={cn(
            "grid grid-cols-1 gap-6",
            hasTasks && hasStudio
              ? "lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_360px]"
              : "grid-cols-1"
          )}
        >
          {/* Main Column: Tasks Requiring Attention */}
          {hasTasks ? (
            <div className="flex flex-col gap-6">
              <TodaySection
                title={t.tasksSectionTitle}
                icon={<ListTodo className="size-4" />}
                viewAllHref="/tasks"
                viewAllLabel={t.viewAll}
                error={tasksSource.error}
                errorTitle={t.sourceErrorTitle}
                errorRetryLabel={t.sourceErrorRetry}
                emptyMessage={
                  !hasAnyAttentionTickets
                    ? tasksSummary?.hasAnyTickets === false
                      ? t.emptyTasksNoTickets
                      : t.emptyTasksNoAttention
                    : undefined
                }
                emptyAction={
                  !hasAnyAttentionTickets
                    ? tasksSummary?.hasAnyTickets === false
                      ? { label: t.emptyTasksCreateButton, href: "/tasks" }
                      : { label: t.emptyTasksViewList, href: "/tasks" }
                    : undefined
                }
              >
                {hasAnyAttentionTickets ? (
                  <div className="flex flex-col divide-y divide-border/60">
                    {/* 1. Overdue Group */}
                    {overdueItems.length > 0 ? (
                      <div className="flex flex-col gap-2.5 pb-5 pt-1 first:pt-0">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-destructive uppercase tracking-wide">
                            <AlertCircle className="size-3.5" />
                            <span>{t.groups.overdue}</span>
                            <span className="tabular-nums font-semibold">
                              ({tasksSummary?.overdue.total})
                            </span>
                          </div>
                          <Link
                            href="/tasks?attention=overdue"
                            className="text-[11px] font-semibold text-primary hover:underline"
                          >
                            {t.viewAll} &rarr;
                          </Link>
                        </div>
                        <div className="flex flex-col gap-2">
                          {overdueItems.map((task) =>
                            renderTaskRow(task, "overdue")
                          )}
                        </div>
                      </div>
                    ) : null}

                    {/* 2. Due Today Group */}
                    {todayItems.length > 0 ? (
                      <div className="flex flex-col gap-2.5 py-5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-chart-2 uppercase tracking-wide">
                            <Calendar className="size-3.5" />
                            <span>{t.groups.today}</span>
                            <span className="tabular-nums font-semibold">
                              ({tasksSummary?.today.total})
                            </span>
                          </div>
                          <Link
                            href="/tasks?attention=today"
                            className="text-[11px] font-semibold text-primary hover:underline"
                          >
                            {t.viewAll} &rarr;
                          </Link>
                        </div>
                        <div className="flex flex-col gap-2">
                          {todayItems.map((task) =>
                            renderTaskRow(task, "today")
                          )}
                        </div>
                      </div>
                    ) : null}

                    {/* 3. In Progress Group */}
                    {inProgressItems.length > 0 ? (
                      <div className="flex flex-col gap-2.5 pt-5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wide">
                            <Clock className="size-3.5" />
                            <span>{t.groups.inProgress}</span>
                            <span className="tabular-nums font-semibold">
                              ({tasksSummary?.inProgress.total})
                            </span>
                          </div>
                          <Link
                            href="/tasks?attention=in_progress"
                            className="text-[11px] font-semibold text-primary hover:underline"
                          >
                            {t.viewAll} &rarr;
                          </Link>
                        </div>
                        <div className="flex flex-col gap-2">
                          {inProgressItems.map((task) =>
                            renderTaskRow(task, "in_progress")
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </TodaySection>
            </div>
          ) : null}

          {/* Secondary Column: YouTube Studio (Recent Videos & Background Tasks) */}
          {hasStudio ? (
            <aside className="flex flex-col gap-6">
              {/* 1. Recent Videos */}
              <TodaySection
                title={t.youtubeVideosTitle}
                icon={<Clapperboard className="size-4" />}
                viewAllHref="/youtube"
                viewAllLabel={t.viewAll}
                error={studioSource.error}
                errorTitle={t.sourceErrorTitle}
                errorRetryLabel={t.sourceErrorRetry}
                emptyMessage={
                  studioSummary && studioSummary.recentVideos.length === 0
                    ? t.emptyVideos
                    : undefined
                }
              >
                {studioSummary && studioSummary.recentVideos.length > 0 ? (
                  <div className="flex flex-col divide-y divide-border/50">
                    {studioSummary.recentVideos.map((video) => (
                      <div
                        key={video.id}
                        className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 text-xs"
                      >
                        <Link
                          href="/youtube"
                          className="font-medium text-foreground hover:underline line-clamp-1"
                        >
                          {video.title}
                        </Link>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="capitalize">{video.status}</span>
                          <span className="tabular-nums">
                            {formatDateTimeInVietnam(video.updatedAt, locale)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </TodaySection>

              {/* 2. Background Tasks */}
              <TodaySection
                title={t.youtubeJobsTitle}
                icon={<Clock className="size-4" />}
                viewAllHref="/youtube/settings"
                viewAllLabel={t.openSource}
                error={studioSource.error}
                errorTitle={t.sourceErrorTitle}
                errorRetryLabel={t.sourceErrorRetry}
                emptyMessage={
                  studioSummary && studioSummary.activeJobs.length === 0
                    ? t.emptyJobs
                    : undefined
                }
              >
                {studioSummary && studioSummary.activeJobs.length > 0 ? (
                  <div className="flex flex-col divide-y divide-border/50">
                    {studioSummary.activeJobs.map((job) => {
                      const isFailed = job.status === "failed"
                      const isRunning = job.status === "running"
                      return (
                        <div
                          key={job.id}
                          className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-xs"
                        >
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <span className="font-medium text-foreground line-clamp-1">
                              {job.safeTypeName}
                            </span>
                            {job.videoTitle ? (
                              <span className="text-[11px] text-muted-foreground line-clamp-1">
                                {job.videoTitle}
                              </span>
                            ) : null}
                          </div>

                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-tight",
                              isFailed
                                ? "border border-destructive/40 bg-destructive/10 text-destructive"
                                : isRunning
                                  ? "border border-primary/40 bg-primary/10 text-primary animate-pulse"
                                  : "border border-border bg-muted/60 text-muted-foreground"
                            )}
                          >
                            {t.jobStatuses[job.status] || job.status}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </TodaySection>
            </aside>
          ) : null}
        </div>
      )}
    </div>
  )
}
