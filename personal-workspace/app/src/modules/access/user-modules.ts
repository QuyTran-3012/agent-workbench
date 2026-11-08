import "server-only"

import { isToggleable } from "@/modules/access/modules"
import { prisma } from "@/server/db"

export async function getEnabledModules(userId: string): Promise<string[]> {
  const rows = await prisma.userModule.findMany({
    where: { userId },
    select: { module: true },
  })
  return rows.map((row) => row.module).filter(isToggleable)
}

// Caller must authenticate/authorize first. Slug validation is repeated at the
// persistence boundary so internal callers cannot assign mandatory/admin routes.
export async function setModule(
  userId: string,
  slug: string,
  enabled: boolean
): Promise<void> {
  if (!isToggleable(slug)) throw new Error("INVALID_MODULE")
  if (enabled) {
    await prisma.userModule.upsert({
      where: { userId_module: { userId, module: slug } },
      create: { userId, module: slug },
      update: {},
    })
  } else {
    await prisma.userModule.deleteMany({ where: { userId, module: slug } })
  }
}
