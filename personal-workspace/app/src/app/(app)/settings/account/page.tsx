import { AccountForm } from "@/components/settings/account-form"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { requireUser } from "@/server/session"

export default async function AccountPage() {
  const user = await requireUser()
  const locale = await getLocale()
  return (
    <section
      className="flex max-w-2xl flex-col gap-6"
      aria-labelledby="account-title"
    >
      <div>
        <h2 id="account-title" className="text-lg font-semibold tracking-tight">
          {dictionaries[locale].account.title}
        </h2>
      </div>
      <AccountForm
        key={locale}
        locale={locale}
        user={{ name: user.name, email: user.email, image: user.image }}
      />
    </section>
  )
}
