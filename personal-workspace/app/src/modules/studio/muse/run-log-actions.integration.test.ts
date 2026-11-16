import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { prisma } from "@/server/db"
import { listMuseRunLogs } from "./run-log-actions"

const mocks = vi.hoisted(() => ({
  requireStudioUser: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  requireStudioUser: mocks.requireStudioUser,
}))

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `muse-log-test-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "listMuseRunLogs Integration (isolated test database)",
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
      vi.clearAllMocks()
    })

    afterAll(async () => {
      await prisma.$disconnect()
    })

    it("enforces ownership: returns NOT_FOUND if video belongs to another user", async () => {
      const userA = await prisma.user.create({
        data: {
          id: `usr-a-${randomUUID()}`,
          email: email("usera"),
          name: "User A",
        },
      })
      const userB = await prisma.user.create({
        data: {
          id: `usr-b-${randomUUID()}`,
          email: email("userb"),
          name: "User B",
        },
      })

      const videoB = await prisma.studioVideo.create({
        data: {
          userId: userB.id,
          name: "Video of B",
          index: 1,
          pipeline: "muse",
          idea: "idea",
          style: "style",
          aspect: "16:9",
          language: "vi",
          status: "generating_clips",
        },
      })

      // User A requests Video B
      mocks.requireStudioUser.mockResolvedValueOnce(userA)
      const res = await listMuseRunLogs(videoB.id)
      expect(res).toEqual({ ok: false, code: "NOT_FOUND" })
    })

    it("returns newest 20 muse_clips jobs for the user's video ordered by createdAt desc", async () => {
      const user = await prisma.user.create({
        data: {
          id: `usr-${randomUUID()}`,
          email: email("owner"),
          name: "Owner",
        },
      })

      const video = await prisma.studioVideo.create({
        data: {
          userId: user.id,
          name: "My Muse Video",
          index: 1,
          pipeline: "muse",
          idea: "idea",
          style: "style",
          aspect: "16:9",
          language: "vi",
          status: "editing",
        },
      })

      // Create 25 muse_clips jobs and 1 ai_script job
      for (let i = 0; i < 25; i++) {
        await prisma.studioJob.create({
          data: {
            userId: user.id,
            videoId: video.id,
            type: "muse_clips",
            lane: "main",
            status: i % 2 === 0 ? "succeeded" : "failed",
            log: [{ at: new Date().toISOString(), msg: `Tiến độ: ${i}/25, lỗi 0` }],
            createdAt: new Date(Date.now() - (30 - i) * 1000),
          },
        })
      }

      await prisma.studioJob.create({
        data: {
          userId: user.id,
          videoId: video.id,
          type: "ai_script",
          lane: "ai",
          status: "succeeded",
          log: [],
          createdAt: new Date(),
        },
      })

      mocks.requireStudioUser.mockResolvedValueOnce(user)
      const res = await listMuseRunLogs(video.id)
      expect(res.ok).toBe(true)
      if (!res.ok) return

      expect(res.runs).toHaveLength(20)
      for (let i = 0; i < res.runs.length - 1; i++) {
        expect(new Date(res.runs[i].createdAt).getTime()).toBeGreaterThanOrEqual(
          new Date(res.runs[i + 1].createdAt).getTime()
        )
      }
    })
  }
)
