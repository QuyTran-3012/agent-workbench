import { cookies } from "next/headers"

import { LOCALE_COOKIE, toLocale } from "@/lib/i18n"

export async function getLocale() {
  return toLocale((await cookies()).get(LOCALE_COOKIE)?.value)
}
