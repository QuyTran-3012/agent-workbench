import { redirect } from "next/navigation"

import { requireUser } from "@/server/session"

export default async function SettingsPage() {
  await requireUser()
  redirect("/settings/account")
}
