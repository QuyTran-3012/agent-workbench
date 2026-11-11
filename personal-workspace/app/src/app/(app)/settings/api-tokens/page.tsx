import { TasksApiTokens } from "@/components/settings/tasks-api-tokens"
import { getLocale } from "@/lib/get-locale"
import { requireTasksUser } from "@/modules/tasks/access"
import { listApiTokens } from "@/modules/tasks/api-tokens"

export default async function ApiTokensPage() {
  await requireTasksUser()
  const [tokens, locale] = await Promise.all([listApiTokens(), getLocale()])
  return <TasksApiTokens locale={locale} initialTokens={tokens ?? []} />
}
