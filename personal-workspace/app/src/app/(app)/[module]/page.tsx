import { notFound } from "next/navigation"

import { Placeholder } from "@/components/placeholder"
import { navItems } from "@/lib/nav"
import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { requireUser } from "@/server/session"
import { getLocale } from "@/lib/get-locale"
import { AiOfficeFlow } from "@/components/ai-office-flow"
import { loadAiOfficeCrawlMonitoring } from "@/components/ai-office/crawl-monitoring-loader"

export default async function ModulePage({
  params,
}: {
  params: Promise<{ module: string }>
}) {
  const user = await requireUser()
  const { module } = await params
  const item = navItems.find((item) => item.slug === module)
  if (!item || module === "settings" || module === "user-management")
    notFound()
  const modules = await getEnabledModules(user.id)
  if (!canAccess({ role: user.role, modules }, module)) notFound()
  if (module === "ai-office") {
    const vi = (await getLocale()) === "vi"
    const crawlMonitoring = await loadAiOfficeCrawlMonitoring({
      role: user.role,
      banned: user.banned,
      modules,
    })
    return <AiOfficeFlow vi={vi} crawlMonitoring={crawlMonitoring} />
  }
  return <Placeholder navKey={item.key} />
}
