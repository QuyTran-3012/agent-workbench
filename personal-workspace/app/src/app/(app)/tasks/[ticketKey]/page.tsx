import { notFound } from "next/navigation"

import { TaskDetail } from "@/components/tasks/task-detail"
import { getLocale } from "@/lib/get-locale"
import { requireTasksUser } from "@/modules/tasks/access"
import { getTodayDateOnly } from "@/modules/tasks/date"
import { sanitizeTasksReturnTo } from "@/modules/tasks/messages"
import {
  getTaskByKeyForUser,
  listTaskLabelsForUser,
} from "@/modules/tasks/service"
import { normalizeTicketKey } from "@/modules/tasks/types"

interface TaskDetailPageProps {
  params: Promise<{ ticketKey: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function TaskDetailPage({
  params,
  searchParams,
}: TaskDetailPageProps) {
  await requireTasksUser()

  const [locale, { ticketKey }, rawSearchParams] = await Promise.all([
    getLocale(),
    params,
    searchParams,
  ])

  const normalizedKey = normalizeTicketKey(ticketKey)
  if (!normalizedKey) {
    notFound()
  }

  const [taskResult, labelsResult] = await Promise.all([
    getTaskByKeyForUser(normalizedKey),
    listTaskLabelsForUser(),
  ])

  if (!taskResult.ok) {
    notFound()
  }

  const todayDate = getTodayDateOnly()
  const returnTo = sanitizeTasksReturnTo(
    rawSearchParams.returnTo as string | undefined
  )
  const availableLabels = labelsResult.ok ? labelsResult.data : []

  return (
    <TaskDetail
      locale={locale}
      initialTask={taskResult.data}
      availableLabels={availableLabels}
      returnTo={returnTo}
      todayDate={todayDate}
    />
  )
}
