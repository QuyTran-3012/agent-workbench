import { ApiKeysManager } from "@/components/settings/api-keys-manager"
import { getLocale } from "@/lib/get-locale"
import { listApiProviders } from "@/modules/api-keys/api-keys-repo"
import { requireUser } from "@/server/session"

export const metadata = {
  title: "API Keys & Providers",
}

export default async function ApiKeysSettingsPage() {
  const user = await requireUser()
  const locale = await getLocale()
  const providers = await listApiProviders(user.id)

  return (
    <main className="min-w-0">
      <ApiKeysManager locale={locale} initialProviders={providers} />
    </main>
  )
}
