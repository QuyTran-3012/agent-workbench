import { getLocale } from "@/lib/get-locale"
import { dictionaries, type NavKey } from "@/lib/i18n"

export async function Placeholder({ navKey }: { navKey: NavKey }) {
  const t = dictionaries[await getLocale()]
  return (
    <div className="flex flex-col gap-2 p-6">
      <h1 className="text-2xl font-semibold">{t.nav[navKey]}</h1>
      <p className="text-muted-foreground">{t.notImplemented}</p>
    </div>
  )
}
