import { getLocale } from "@/lib/get-locale"
import { TodayDashboard } from "@/components/today/today-dashboard"
import { getTodayDashboardDataForUser } from "@/modules/today/service"

export default async function TodayPage() {
  const locale = await getLocale()
  const data = await getTodayDashboardDataForUser(locale)

  return <TodayDashboard locale={locale} data={data} />
}
