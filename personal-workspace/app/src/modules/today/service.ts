import "server-only"

import type { Locale } from "@/lib/i18n"
import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import {
  getStudioTodaySummaryForOwner,
  type StudioTodaySummaryDTO,
} from "@/modules/studio/today-summary"
import {
  formatTodayHeaderDate,
  getTodayDateOnly,
} from "@/modules/tasks/date"
import {
  getTodayTasksSummaryForUser,
} from "@/modules/tasks/service"
import type { TodayTasksSummaryDTO } from "@/modules/tasks/types"
import type { SessionUser } from "@/server/auth"
import { requireUser } from "@/server/session"

export type TodayTasksSource = {
  hasAccess: boolean
  error?: string
  data?: TodayTasksSummaryDTO
}

export type TodayStudioSource = {
  hasAccess: boolean
  error?: string
  data?: StudioTodaySummaryDTO
}

export type TodayDashboardData = {
  user: SessionUser
  todayDate: string
  formattedDate: string
  tasksSource: TodayTasksSource
  studioSource: TodayStudioSource
}

/**
 * Service loading unified data for the Today (/) dashboard.
 * Enforces strict per-module access checks and owner isolation.
 * Isolates module errors so failure in one source does not crash the other.
 */
export async function getTodayDashboardDataForUser(
  locale: Locale = "vi"
): Promise<TodayDashboardData> {
  const user = await requireUser()
  const modules = await getEnabledModules(user.id)

  const canAccessTasks = canAccess({ role: user.role, modules }, "tasks")
  const canAccessStudio = canAccess({ role: user.role, modules }, "youtube")

  const todayDate = getTodayDateOnly()
  const formattedDate = formatTodayHeaderDate(new Date(), locale)

  // Run both data sources concurrently with complete error isolation
  const [tasksResult, studioResult] = await Promise.all([
    (async (): Promise<TodayTasksSource> => {
      if (!canAccessTasks) {
        return { hasAccess: false }
      }
      try {
        const res = await getTodayTasksSummaryForUser({ todayDate })
        if (!res.ok) {
          return { hasAccess: true, error: "TASKS_LOAD_FAILED" }
        }
        return { hasAccess: true, data: res.data }
      } catch {
        return { hasAccess: true, error: "TASKS_NETWORK_ERROR" }
      }
    })(),

    (async (): Promise<TodayStudioSource> => {
      if (!canAccessStudio) {
        return { hasAccess: false }
      }
      try {
        const data = await getStudioTodaySummaryForOwner(user.id, locale)
        return { hasAccess: true, data }
      } catch {
        return { hasAccess: true, error: "STUDIO_LOAD_FAILED" }
      }
    })(),
  ])

  return {
    user,
    todayDate,
    formattedDate,
    tasksSource: tasksResult,
    studioSource: studioResult,
  }
}
