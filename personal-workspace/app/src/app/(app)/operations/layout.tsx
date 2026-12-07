import { notFound } from "next/navigation"

import { OperationsNav } from "@/components/operations/operations-nav"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"

export default async function OperationsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()
  const t = dictionaries[await getLocale()]

  return (
    <div className="flex min-w-0 max-w-full flex-1 flex-col">
      <div className="px-4 pt-4 md:px-6 md:pt-6">
        <OperationsNav labels={t.operations.nav} />
      </div>
      {children}
    </div>
  )
}
