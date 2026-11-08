import { SignInForm } from "@/components/auth/sign-in-form"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"

export default async function SignInPage() {
  const locale = await getLocale()
  const t = dictionaries[locale]
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl font-semibold">{t.auth.signIn}</h1>
        </CardTitle>
        <CardDescription>{t.auth.signInDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        <SignInForm key={locale} locale={locale} />
      </CardContent>
    </Card>
  )
}
