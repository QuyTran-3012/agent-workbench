import { describe, expect, it } from "vitest"

import {
  getSafeJobTypeName,
  getStudioTodaySummaryForOwner,
} from "@/modules/studio/today-summary"
import { canAccess } from "@/modules/access/can-access"
import { formatTodayHeaderDate } from "@/modules/tasks/date"
import { getTodayMessages } from "./messages"
import { prisma } from "@/server/db"

const runDbTests = Boolean(process.env.DATABASE_URL_TEST)

describe("Today module - Domain and unit specifications", () => {
  it("formats today header date in Asia/Ho_Chi_Minh timezone without drift", () => {
    const fixedUtc = new Date("2026-11-11T17:30:00Z") // 00:30 on Nov 12 in UTC+7
    const viHeader = formatTodayHeaderDate(fixedUtc, "vi")
    const enHeader = formatTodayHeaderDate(fixedUtc, "en")

    expect(viHeader).toContain("12")
    expect(enHeader).toContain("12")
  })

  it("translates background job types to safe human-readable titles", () => {
    expect(getSafeJobTypeName("script_generate", "vi")).toBe("Tạo kịch bản video")
    expect(getSafeJobTypeName("script_generate", "en")).toBe("Script generation")
    expect(getSafeJobTypeName("ai_check", "vi")).toBe("Kiểm tra kết nối AI")
    expect(getSafeJobTypeName("unknown_type", "vi")).toBe("Tác vụ xử lý video")
    expect(getSafeJobTypeName("unknown_type", "en")).toBe("Video processing task")
  })

  it("strictly enforces module permission revocation rules", () => {
    const standardUser = { role: "user", modules: [] }
    // User without modules cannot access tasks or youtube
    expect(canAccess(standardUser, "tasks")).toBe(false)
    expect(canAccess(standardUser, "youtube")).toBe(false)

    // User with only tasks
    const tasksUser = { role: "user", modules: ["tasks"] }
    expect(canAccess(tasksUser, "tasks")).toBe(true)
    expect(canAccess(tasksUser, "youtube")).toBe(false)

    // User with revoked tasks
    const revokedTasksUser = { role: "user", modules: ["youtube"] }
    expect(canAccess(revokedTasksUser, "tasks")).toBe(false)
    expect(canAccess(revokedTasksUser, "youtube")).toBe(true)
  })

  it("provides bilingual localized messages for all groups and empty states", () => {
    const vi = getTodayMessages("vi")
    const en = getTodayMessages("en")

    expect(vi.groups.overdue).toBe("Quá hạn")
    expect(en.groups.overdue).toBe("Overdue")
    expect(vi.groups.today).toBe("Đến hạn hôm nay")
    expect(en.groups.today).toBe("Due today")
    expect(vi.groups.inProgress).toBe("Đang làm")
    expect(en.groups.inProgress).toBe("In progress")
    expect(vi.emptyTasksNoAttention).toContain("Chưa có việc cần chú ý")
    expect(en.emptyTasksNoAttention).toContain("No tasks require immediate attention")
  })
})

describe.skipIf(!runDbTests)("Today module - Studio adapter DB isolation", () => {
  it("enforces strict owner isolation for recent videos and background jobs", async () => {
    const userA = `user-a-${Date.now()}`
    const userB = `user-b-${Date.now()}`

    // Clean up helper
    const createdUsers = [userA, userB]

    try {
      // Seed users
      await prisma.user.createMany({
        data: [
          { id: userA, name: "User A", email: `${userA}@test.local` },
          { id: userB, name: "User B", email: `${userB}@test.local` },
        ],
      })

      // Seed videos for User A and User B
      await prisma.studioVideo.create({
        data: {
          id: `video-a-${Date.now()}`,
          userId: userA,
          index: 1,
          name: "User A Private Video",
          pipeline: "remotion",
          idea: "Topic A",
          style: "Style A",
          aspect: "16:9",
          language: "vi",
        },
      })

      await prisma.studioVideo.create({
        data: {
          id: `video-b-${Date.now()}`,
          userId: userB,
          index: 1,
          name: "User B Secret Video",
          pipeline: "remotion",
          idea: "Topic B",
          style: "Style B",
          aspect: "16:9",
          language: "vi",
        },
      })

      // Seed a job for User B
      await prisma.studioJob.create({
        data: {
          id: `job-b-${Date.now()}`,
          userId: userB,
          type: "script_generate",
          lane: "general",
          status: "queued",
          payload: { secretApiKey: "NEVER_LEAK_SECRET" },
        },
      })

      // Query as User A
      const summaryA = await getStudioTodaySummaryForOwner(userA, "vi")

      // User A must ONLY see their own video and NEVER User B's video or job
      expect(summaryA.recentVideos.length).toBe(1)
      expect(summaryA.recentVideos[0].title).toBe("User A Private Video")
      expect(summaryA.activeJobs.length).toBe(0)

      // Query as User B
      const summaryB = await getStudioTodaySummaryForOwner(userB, "vi")
      expect(summaryB.recentVideos.length).toBe(1)
      expect(summaryB.recentVideos[0].title).toBe("User B Secret Video")
      expect(summaryB.activeJobs.length).toBe(1)
      expect(summaryB.activeJobs[0].safeTypeName).toBe("Tạo kịch bản video")

      // STRICT CHECK: Ensure DTO does NOT contain sensitive fields
      const jobDto = summaryB.activeJobs[0] as Record<string, unknown>
      expect(jobDto.payload).toBeUndefined()
      expect(jobDto.result).toBeUndefined()
      expect(jobDto.log).toBeUndefined()
      expect(jobDto.secretApiKey).toBeUndefined()
    } finally {
      // Clean up test data
      await prisma.studioJob.deleteMany({ where: { userId: { in: createdUsers } } })
      await prisma.studioVideo.deleteMany({ where: { userId: { in: createdUsers } } })
      await prisma.user.deleteMany({ where: { id: { in: createdUsers } } })
    }
  })
})
