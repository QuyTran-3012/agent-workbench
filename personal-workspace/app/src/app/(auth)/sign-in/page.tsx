import { SignInForm } from "@/components/auth/sign-in-form"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"

export default async function SignInPage() {
  const locale = await getLocale()
  const t = dictionaries[locale]
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] leading-9 font-semibold tracking-tight text-foreground dark:text-white">
          {t.auth.signIn}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground dark:text-slate-400">
          {t.auth.signInDescription}
        </p>
      </div>
      <SignInForm key={locale} locale={locale} />
    </div>
  )
}
