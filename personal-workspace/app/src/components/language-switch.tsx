"use client"

import { Languages } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { dictionaries, LOCALE_COOKIE, type Locale } from "@/lib/i18n"

export function LanguageSwitch({ locale }: { locale: Locale }) {
  const router = useRouter()
  const next = locale === "vi" ? "en" : "vi"
  const label = dictionaries[locale].switchLanguage

  function switchLanguage() {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    router.refresh()
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="min-h-11 min-w-11"
      aria-label={label}
      title={label}
      lang={next}
      onClick={switchLanguage}
    >
      <Languages aria-hidden="true" />
    </Button>
  )
}
