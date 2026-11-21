import { notFound } from "next/navigation"

import { AiOfficeNav } from "@/components/ai-office/ai-office-nav"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"

export default async function AiOfficeLayout({ children }: { children: React.ReactNode }) {
  // Pages check admin too; this only keeps the tab names off a non-admin's 404.
  if (!isAdmin(await requireUser())) notFound()
  const t = dictionaries[await getLocale()]

  return (
    <div className="flex min-w-0 max-w-full flex-1 flex-col">
      <div className="px-4 pt-4 md:px-6 md:pt-6">
        <AiOfficeNav labels={t.aiOffice.nav} />
      </div>
      {children}
    </div>
  )
}
