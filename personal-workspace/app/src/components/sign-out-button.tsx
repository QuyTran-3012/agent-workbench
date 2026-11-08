"use client"

import { LoaderCircle, LogOut } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { authClient } from "@/lib/auth-client"
import { dictionaries, type Locale } from "@/lib/i18n"

export function SignOutButton({ locale }: { locale: Locale }) {
  const router = useRouter()
  const t = dictionaries[locale]
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  async function signOut() {
    if (pending) return
    setPending(true)
    setError(false)
    try {
      const result = await authClient.signOut()
      if (result.error) {
        setError(true)
        return
      }
      router.replace("/sign-in")
      router.refresh()
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      {error && (
        <p
          role="alert"
          className="px-2 text-sm text-destructive group-data-[collapsible=icon]:sr-only"
        >
          {t.auth.genericError}
        </p>
      )}
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip={t.auth.signOut}
            className="max-md:h-11"
            onClick={signOut}
            disabled={pending}
          >
            {pending ? <LoaderCircle className="animate-spin" /> : <LogOut />}
            <span>{t.auth.signOut}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </>
  )
}
