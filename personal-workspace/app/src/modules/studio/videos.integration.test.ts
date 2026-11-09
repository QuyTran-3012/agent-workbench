import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { createVideo } from "./videos"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `studio-video-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Studio video creation primitives (isolated test database)",
  () => {
    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
    })

    afterEach(async () => {
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      await prisma.$disconnect()
    })

    const createUser = (suffix: string) =>
      prisma.user.create({
        data: {
          id: randomUUID(),
          email: email(suffix),
          name: `User ${suffix}`,
        },
      })

    it("creates video-muse-ai-1 and video-muse-ai-2 concurrently for the same user", async () => {
      const user = await createUser("u1")
      const [v1, v2] = await Promise.all([
        createVideo(prisma, user.id, {
          idea: "Idea A",
          style: "Style A",
          aspect: "16:9",
          language: "vi",
        }),
        createVideo(prisma, user.id, {
          idea: "Idea B",
          style: "Style B",
          aspect: "9:16",
          language: "en",
        }),
      ])

      const names = [v1.name, v2.name].sort()
      expect(names).toEqual(["video-muse-ai-1", "video-muse-ai-2"])
    })

    it("starts from video-muse-ai-1 for another user", async () => {
      const user1 = await createUser("u2-1")
      const user2 = await createUser("u2-2")

      const v1 = await createVideo(prisma, user1.id, {
        idea: "User 1 Idea",
        style: "",
        aspect: "16:9",
        language: "vi",
      })
      expect(v1.name).toBe("video-muse-ai-1")

      const v2 = await createVideo(prisma, user2.id, {
        idea: "User 2 Idea",
        style: "",
        aspect: "16:9",
        language: "vi",
      })
      expect(v2.name).toBe("video-muse-ai-1")
    })

    it("rejects invalid aspect ratio like 4:3", async () => {
      const user = await createUser("u3")
      await expect(
        createVideo(prisma, user.id, {
          idea: "Test invalid aspect",
          style: "",
          aspect: "4:3" as unknown as "16:9",
          language: "vi",
        })
      ).rejects.toThrow("INVALID_VIDEO_INPUT")
    })

    it("rejects empty idea", async () => {
      const user = await createUser("u4")
      await expect(
        createVideo(prisma, user.id, {
          idea: "   ",
          style: "",
          aspect: "16:9",
          language: "vi",
        })
      ).rejects.toThrow("INVALID_VIDEO_INPUT")
    })
  }
)
