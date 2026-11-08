import Link from "next/link"
import { notFound } from "next/navigation"

import { UserTable, type AdminUserRow } from "@/components/admin/user-table"
import { Button } from "@/components/ui/button"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { TOGGLEABLE } from "@/modules/access/modules"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

const PAGE_SIZE = 20

export default async function ManageUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>
}) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const [locale, params, total] = await Promise.all([
    getLocale(),
    searchParams,
    prisma.user.count(),
  ])
  const t = dictionaries[locale]
  const pageValue = typeof params.page === "string" ? Number(params.page) : 1
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page =
    Number.isSafeInteger(pageValue) && pageValue > 0
      ? Math.min(pageValue, totalPages)
      : 1
  const records = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      banned: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  })
  const enabled =
    records.length > 0
      ? await prisma.userModule.findMany({
          where: { userId: { in: records.map((record) => record.id) } },
          select: { userId: true, module: true },
        })
      : []
  const users: AdminUserRow[] = records.map((record) => ({
    ...record,
    banned: record.banned === true,
    createdAt: record.createdAt.toISOString(),
    modules: enabled
      .filter((entry) => entry.userId === record.id)
      .map((entry) => entry.module),
  }))

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{t.admin.title}</h1>
        <p className="max-w-3xl text-muted-foreground">{t.admin.description}</p>
      </header>
      <UserTable users={users} moduleSlugs={TOGGLEABLE} locale={locale} />
      <nav
        aria-label={t.admin.pageLabel}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p className="text-sm text-muted-foreground">
          {t.admin.pageLabel} {page} / {totalPages}
        </p>
        <div className="flex gap-2">
          {page > 1 && (
            <Button
              variant="outline"
              className="min-h-11"
              render={<Link href={`/user-management?page=${page - 1}`} />}
            >
              {t.admin.previousPage}
            </Button>
          )}
          {page < totalPages && (
            <Button
              variant="outline"
              className="min-h-11"
              render={<Link href={`/user-management?page=${page + 1}`} />}
            >
              {t.admin.nextPage}
            </Button>
          )}
        </div>
      </nav>
    </main>
  )
}
