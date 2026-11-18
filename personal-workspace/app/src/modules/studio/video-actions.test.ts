import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  getSelectedScriptwriterAi: vi.fn(),
  createVideo: vi.fn(),
  enqueueJob: vi.fn(),
  prisma: { studioLibraryItem: { count: vi.fn() }, studioVoice: { findUnique: vi.fn() }, studioVoicePreference: { findUnique: vi.fn() } },
}))

vi.mock("@/modules/studio/access", () => ({ getStudioUser: mocks.getStudioUser }))
vi.mock("@/modules/api-keys/api-keys-repo", () => ({
  getSelectedScriptwriterAi: mocks.getSelectedScriptwriterAi,
}))
vi.mock("@/modules/studio/videos", () => ({
  createVideo: mocks.createVideo,
  deleteVideo: vi.fn(),
  isValidVideoSource: () => true,
}))
vi.mock("@/modules/studio/jobs", () => ({ enqueueJob: mocks.enqueueJob }))
// No legacy settings row is needed after API keys move to providers.
vi.mock("@/server/db", () => ({ prisma: mocks.prisma }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`NEXT_REDIRECT:${url}`) },
}))

import { createVideoAction } from "./video-actions"

describe("createVideoAction API key configuration", () => {
  const input = { idea: "Một ý tưởng video", style: "", aspect: "16:9", language: "vi" }

  beforeEach(() => {
    vi.resetAllMocks()
    mocks.getStudioUser.mockResolvedValue({ id: "user-1" })
    mocks.createVideo.mockResolvedValue({ id: "video-1" })
    mocks.enqueueJob.mockResolvedValue(undefined)
    mocks.prisma.studioVoicePreference.findUnique.mockResolvedValue({ enabledVoiceIds: ["v1"], enabledVoiceEngines: ["vieneu", "elevenlabs"] })
  })

  it.each(["ai_muse", "philosophy"])("tạo video %s với key đã lưu ở provider khi không có key cũ", async (pipeline) => {
    mocks.getSelectedScriptwriterAi.mockResolvedValue({ provider: { hasKey: true } })

    await expect(createVideoAction({ ...input, pipeline, scriptPrompt: "p" })).rejects.toThrow("NEXT_REDIRECT:/youtube/videos/video-1")
    expect(mocks.getSelectedScriptwriterAi).toHaveBeenCalledWith("user-1")
    expect(mocks.createVideo).toHaveBeenCalledOnce()
    expect(mocks.enqueueJob).toHaveBeenCalledOnce()
  })

  it.each([null, { provider: { hasKey: false } }])("chặn tạo video khi provider chưa có key: %j", async (selection) => {
    mocks.getSelectedScriptwriterAi.mockResolvedValue(selection)

    expect(await createVideoAction({ ...input, scriptPrompt: "p" })).toEqual({ ok: false, code: "NO_AI_KEY" })
    expect(mocks.createVideo).not.toHaveBeenCalled()
    expect(mocks.enqueueJob).not.toHaveBeenCalled()
  })

  it("không đọc cấu hình key khi chưa có quyền", async () => {
    mocks.getStudioUser.mockResolvedValue(null)
    expect(await createVideoAction({ ...input, scriptPrompt: "p" })).toEqual({ ok: false, code: "FORBIDDEN" })
    expect(mocks.getSelectedScriptwriterAi).not.toHaveBeenCalled()
  })

  describe("scriptPrompt snapshot", () => {
    beforeEach(() => {
      mocks.getSelectedScriptwriterAi.mockResolvedValue({ provider: { hasKey: true } })
    })

    it("lưu nguyên văn prompt vào payload job", async () => {
      const scriptPrompt = "  exact prompt {{kept}}  "
      await expect(createVideoAction({ ...input, scriptPrompt })).rejects.toThrow("NEXT_REDIRECT")
      expect(mocks.enqueueJob.mock.calls[0][1].payload).toEqual({ prompt: scriptPrompt })
    })

    it.each(["ai_muse", "philosophy"])("thiếu scriptPrompt trả INVALID (%s)", async (pipeline) => {
      expect(await createVideoAction({ ...input, pipeline })).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.createVideo).not.toHaveBeenCalled()
    })

    it.each(["", "   ", "x".repeat(40_001)])("từ chối prompt không hợp lệ", async (scriptPrompt) => {
      expect(await createVideoAction({ ...input, scriptPrompt })).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.createVideo).not.toHaveBeenCalled()
    })

    it("pipeline philosophy nhận prompt sửa tay và đưa vào payload philo_script", async () => {
      await expect(
        createVideoAction({ ...input, pipeline: "philosophy", scriptPrompt: "p" })
      ).rejects.toThrow("NEXT_REDIRECT")
      expect(mocks.enqueueJob.mock.calls[0][1]).toMatchObject({
        type: "philo_script",
        payload: { task: "philo_generate", prompt: "p" },
      })
    })

    it("từ chối giọng khác ngôn ngữ thoại của video philosophy", async () => {
      mocks.prisma.studioVoice.findUnique.mockResolvedValue({ language: "vi" })
      expect(
        await createVideoAction({ ...input, pipeline: "philosophy", language: "en", voiceId: "v1", scriptPrompt: "p" })
      ).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.createVideo).not.toHaveBeenCalled()
    })

    it("từ chối chọn giọng chưa bật ở trang tạo mới", async () => {
      mocks.prisma.studioVoicePreference.findUnique.mockResolvedValue({ enabledVoiceIds: [], enabledVoiceEngines: ["vieneu"] })
      expect(await createVideoAction({ ...input, pipeline: "philosophy", voiceId: "v1", scriptPrompt: "p" })).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.createVideo).not.toHaveBeenCalled()
    })

    it("từ chối nhân vật/bối cảnh không thuộc người dùng", async () => {
      mocks.prisma.studioLibraryItem.count.mockResolvedValue(1)
      expect(
        await createVideoAction({ ...input, characterIds: ["a", "b"], scriptPrompt: "p" })
      ).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.createVideo).not.toHaveBeenCalled()
    })

    it("chấp nhận khi mọi mục thuộc người dùng", async () => {
      mocks.prisma.studioLibraryItem.count.mockResolvedValue(2)
      await expect(
        createVideoAction({ ...input, characterIds: ["a"], settingIds: ["b"], scriptPrompt: "p" })
      ).rejects.toThrow("NEXT_REDIRECT")
    })
  })
})
