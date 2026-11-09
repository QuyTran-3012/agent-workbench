import { SignUpForm } from "@/components/auth/sign-up-form"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"

export default async function SignUpPage() {
  const locale = await getLocale()
  const t = dictionaries[locale]
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] leading-9 font-semibold tracking-tight text-foreground dark:text-white">
          {t.auth.signUp}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground dark:text-slate-400">
          {t.auth.signUpDescription}
        </p>
      </div>
      <SignUpForm key={locale} locale={locale} />
    </div>
  )
}
