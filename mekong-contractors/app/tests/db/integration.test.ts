import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { isTestDbConfigured, createTestPrismaClient } from "./harness"
import type { PrismaClient } from "@/generated/prisma/client"

describe("Live Database Integration Harness (TASK-102)", () => {
  it("reports whether dedicated live test database is currently provisioned", () => {
    const configured = isTestDbConfigured()
    expect(typeof configured).toBe("boolean")
  })

  // Live persistence tests execute ONLY when a dedicated test database is supplied (DATABASE_URL_TEST).
  // When DATABASE_URL_TEST is unset, this block is completely skipped: 0 DB queries, 0 DB mutations, 0 deletes.
  describe.skipIf(!isTestDbConfigured())("PostgreSQL persistence operations", () => {
    let client: PrismaClient
    const createdContractorIds: string[] = []
    const createdUserIds: string[] = []

    beforeAll(async () => {
      client = createTestPrismaClient()
      await client.$connect()
    })

    afterAll(async () => {
      if (client) {
        // Targeted cleanup of records created within this test run only (no blanket table wipes)
        for (const id of createdUserIds) {
          await client.user.deleteMany({ where: { id } }).catch(() => {})
        }
        for (const id of createdContractorIds) {
          await client.contractor.deleteMany({ where: { id } }).catch(() => {})
        }
        await client.$disconnect()
      }
    })

    it("creates and retrieves contractor with audit trail", async () => {
      const contractor = await client.contractor.create({
        data: {
          name: "Nhà Thầu Miền Tây Đô",
          slug: "nha-thau-mien-tay-do",
          phone: "0912345678",
          province: "Cần Thơ",
          status: "approved",
        },
      })
      createdContractorIds.push(contractor.id)

      expect(contractor.id).toBeDefined()
      expect(contractor.slug).toBe("nha-thau-mien-tay-do")
      expect(contractor.status).toBe("approved")

      const found = await client.contractor.findUnique({
        where: { id: contractor.id },
      })
      expect(found?.name).toBe("Nhà Thầu Miền Tây Đô")
    })

    it("creates showcase post with revisions and media", async () => {
      const contractor = await client.contractor.create({
        data: {
          name: "Xây Dựng Bạc Liêu",
          slug: "xay-dung-bac-lieu",
          status: "approved",
        },
      })
      createdContractorIds.push(contractor.id)

      const post = await client.showcasePost.create({
        data: {
          contractorId: contractor.id,
          title: "Biệt thự vườn Cái Răng",
          detail: "Thi công hoàn thiện biệt thự sân vườn 250m2",
          status: "published",
          revisions: {
            create: {
              versionNo: 1,
              title: "Biệt thự vườn Cái Răng",
              detail: "Thi công hoàn thiện biệt thự sân vườn 250m2",
              status: "published",
              media: {
                create: [
                  { mediaType: "image", url: "https://storage.local/img1.jpg", sortOrder: 0 },
                  { mediaType: "image", url: "https://storage.local/img2.jpg", sortOrder: 1 },
                  { mediaType: "video", url: "https://storage.local/vid1.mp4", sortOrder: 2 },
                ],
              },
            },
          },
        },
        include: {
          revisions: {
            include: {
              media: true,
            },
          },
        },
      })

      expect(post.revisions).toHaveLength(1)
      expect(post.revisions[0].media).toHaveLength(3)
    })

    it("creates public guest comment without customer account", async () => {
      const contractor = await client.contractor.create({
        data: {
          name: "Nhà Đẹp Hậu Giang",
          slug: "nha-dep-hau-giang",
          status: "approved",
        },
      })
      createdContractorIds.push(contractor.id)

      const post = await client.showcasePost.create({
        data: {
          contractorId: contractor.id,
          title: "Nhà phố Vị Thanh",
          detail: "Xây mới 3 tầng",
          status: "published",
        },
      })

      const comment = await client.comment.create({
        data: {
          postId: post.id,
          userId: null, // Guest comment
          authorName: "Khách xem nhà",
          content: "Công trình rất đẹp, thi công mất bao lâu vậy anh?",
          media: {
            create: [
              { mediaType: "image", url: "https://storage.local/c-img1.jpg", sortOrder: 0 },
            ],
          },
        },
        include: {
          media: true,
        },
      })

      expect(comment.userId).toBeNull()
      expect(comment.authorName).toBe("Khách xem nhà")
      expect(comment.media).toHaveLength(1)
    })

    it("allows customer to save contractor to favorites idempotently", async () => {
      const customer = await client.user.create({
        data: {
          id: `customer-${Date.now()}`,
          email: `customer-${Date.now()}@example.com`,
          name: "Nguyễn Văn A",
          role: "customer",
        },
      })
      createdUserIds.push(customer.id)

      const contractor = await client.contractor.create({
        data: {
          name: "Nhà Thầu Cà Mau",
          slug: `nha-thau-ca-mau-${Date.now()}`,
          status: "approved",
        },
      })
      createdContractorIds.push(contractor.id)

      const fav = await client.favorite.create({
        data: {
          customerId: customer.id,
          contractorId: contractor.id,
        },
      })

      expect(fav.id).toBeDefined()

      // Duplicate favorite throws unique constraint violation
      await expect(
        client.favorite.create({
          data: {
            customerId: customer.id,
            contractorId: contractor.id,
          },
        })
      ).rejects.toThrow()
    })
  })
})
