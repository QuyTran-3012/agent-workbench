import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { promoteToAdmin } from "./promote"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `promote-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "first administrator promotion (isolated database)",
  () => {
    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      )
        throw new Error("TEST_DATABASE_REQUIRED")
    })
    afterEach(async () => {
      await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
    })
    afterAll(async () => {
      await prisma.$disconnect()
    })

    const create = (suffix: string, role = "user") =>
      prisma.user.create({
        data: { id: randomUUID(), email: email(suffix), name: "Test", role },
      })

    it("promotes a registered user using a normalized email", async () => {
      const user = await create("first")
      expect(
        await promoteToAdmin(prisma, ` ${email("first").toUpperCase()} `)
      ).toBe("OK")
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role
      ).toBe("admin")
    })
    it("does not create a missing account", async () => {
      expect(await promoteToAdmin(prisma, email("missing"))).toBe("NOT_FOUND")
    })
    it("refuses a second promotion, including the existing administrator", async () => {
      await create("admin", "admin")
      await create("other")
      expect(await promoteToAdmin(prisma, email("other"))).toBe("ADMIN_EXISTS")
      expect(await promoteToAdmin(prisma, email("admin"))).toBe("ADMIN_EXISTS")
    })
    it("database rejects a second administrator and invalid roles", async () => {
      await create("admin", "admin")
      await expect(create("other", "admin")).rejects.toThrow()
      await expect(create("invalid", "superuser")).rejects.toThrow()
    })
    it("concurrent first-admin promotions leave exactly one administrator", async () => {
      await create("one")
      await create("two")
      const results = await Promise.all([
        promoteToAdmin(prisma, email("one")),
        promoteToAdmin(prisma, email("two")),
      ])
      expect(results.sort()).toEqual(["ADMIN_EXISTS", "OK"])
      expect(
        await prisma.user.count({
          where: { email: { startsWith: prefix }, role: "admin" },
        })
      ).toBe(1)
    })
  }
)
