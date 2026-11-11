import { ListTodo } from "lucide-react"
import { notFound } from "next/navigation"

import { getLocale } from "@/lib/get-locale"
import { requireTasksUser } from "@/modules/tasks/access"
import { listTasksForUser } from "@/modules/tasks/service"
import { sanitizeTaskListQuery } from "@/modules/tasks/validation"

interface TasksPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const copy = {
  vi: {
    title: "Công việc",
    subtitle: "Quản lý ticket và công việc cá nhân.",
    count: (n: number) => `${n} công việc đang hiển thị`,
    emptyTitle: "Chưa có công việc nào",
    emptyBody:
      "Module Công việc đã được kích hoạt cho tài khoản của bạn. Dữ liệu thực sẽ hiển thị tại đây khi bạn tạo công việc.",
  },
  en: {
    title: "Tasks",
    subtitle: "Manage your personal tickets and work items.",
    count: (n: number) =>
      n === 1 ? "1 task matching filters" : `${n} tasks matching filters`,
    emptyTitle: "No tasks yet",
    emptyBody:
      "The Tasks module is enabled for your account. Real work items will appear here once created.",
  },
} as const

export default async function TasksPage({ searchParams }: TasksPageProps) {
  await requireTasksUser()
  const locale = await getLocale()
  const t = copy[locale]
  const query = sanitizeTaskListQuery(await searchParams)
  const result = await listTasksForUser(query)

  if (!result.ok) {
    notFound()
  }

  const { items, total } = result.data

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground">
            <ListTodo className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {t.title}
            </h1>
            <p className="text-sm text-muted-foreground">{t.subtitle}</p>
          </div>
        </div>
        <p className="text-sm font-medium text-muted-foreground tabular-nums">
          {t.count(total)}
        </p>
      </header>

      {items.length === 0 ? (
        <section className="rounded-xl border border-border bg-card p-8 text-center">
          <h2 className="text-base font-medium text-foreground">
            {t.emptyTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {t.emptyBody}
          </p>
        </section>
      ) : (
        <section
          aria-label={t.title}
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground">
                    {item.ticketKey}
                  </span>
                  <span className="truncate text-sm font-medium text-foreground">
                    {item.title}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 capitalize">
                    {item.status.replace("_", " ")}
                  </span>
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 capitalize">
                    {item.priority}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
