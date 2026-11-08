import type { PrismaClient } from "@/generated/prisma/client"

export type PromoteResult = "OK" | "NOT_FOUND" | "ADMIN_EXISTS"

export async function promoteToAdmin(
  db: PrismaClient,
  email: string
): Promise<PromoteResult> {
  try {
    return await db.$transaction(async (tx) => {
      // Serialize first-admin creation; the partial unique index remains the last guard.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(739102817)`
      if (
        await tx.user.findFirst({
          where: { role: "admin" },
          select: { id: true },
        })
      )
        return "ADMIN_EXISTS"
      const user = await tx.user.findUnique({
        where: { email: email.trim().toLowerCase() },
        select: { id: true },
      })
      if (!user) return "NOT_FOUND"
      await tx.user.update({
        where: { id: user.id },
        data: {
          role: "admin",
          banned: false,
          banReason: null,
          banExpires: null,
        },
      })
      return "OK"
    })
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    )
      return "ADMIN_EXISTS"
    throw error
  }
}
