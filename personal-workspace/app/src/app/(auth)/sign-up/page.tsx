import { SignUpForm } from "@/components/auth/sign-up-form"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"

export default async function SignUpPage() {
  const locale = await getLocale()
  const t = dictionaries[locale]
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl font-semibold">{t.auth.signUp}</h1>
        </CardTitle>
        <CardDescription>{t.auth.signUpDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        <SignUpForm key={locale} locale={locale} />
      </CardContent>
    </Card>
  )
}
