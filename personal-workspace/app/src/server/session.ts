import "server-only"

import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { auth, type SessionUser } from "@/server/auth"
import { prisma } from "@/server/db"

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  })
  if (!session) return null

  // Read current account state so a ban or role change applies on the next request.
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      banned: true,
      image: true,
    },
  })
  if (!user || user.banned || (user.role !== "admin" && user.role !== "user"))
    return null
  return { ...user, role: user.role }
})

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect("/sign-in")
  return user
}
