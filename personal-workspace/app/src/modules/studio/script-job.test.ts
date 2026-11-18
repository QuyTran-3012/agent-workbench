import { beforeEach, describe, expect, it, vi } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { AiError } from "./ai-client"
import {
  runAiCheckJob,
  runScriptJob,
  type ScriptJobContext,
} from "./script-job"
import { MUSE_SCENE_SECONDS } from "./script-schema"

const mocks = vi.hoisted(() => ({
  getAiCredentials: vi.fn(),
  getScriptPrompts: vi.fn(),
}))

vi.mock("./script-prompt-store", () => ({ getScriptPrompts: mocks.getScriptPrompts }))

vi.mock("./ai-settings", () => ({
  getAiCredentials: mocks.getAiCredentials,
}))

describe("script-job", () => {
  const TEST_API_KEY = "sk-super-secret-key-9999"

  type MockVideo = {
    id: string
    userId: string
    name: string
    idea: string
    style: string
    aspect: string
    language: string
    status: string
    scriptIssues: unknown
    targetSeconds?: number | null
    sourceKind?: string
  }

  type MockLibraryItem = {
    id: string
    userId: string
    kind: string
    slug: string
    name: string
    description: string
  }

  type MockScene = {
    id: string
    videoId: string
    position: number
    action: string
    characterIds?: string[]
    settingId?: string | null
    dialogue?: Array<{ speaker: string; text: string; start: number; end: number }>
  }

  let logs: string[] = []
  let mockVideo: MockVideo
  let mockLibrary: MockLibraryItem[]
  let mockScenes: MockScene[]

  let mockDb: ScriptJobContext["db"]
  let ctx: ScriptJobContext

  beforeEach(() => {
    vi.resetAllMocks()
    logs = []
    mocks.getScriptPrompts.mockResolvedValue({
      muse: "M {{content}} {{input_type}} {{style_and_mood}} {{target_duration}} {{aspect_ratio}} {{output_language}} {{selected_characters}} {{selected_setting}}",
      philoSystem: "P",
    })

    mockVideo = {
      id: "vid-1",
      userId: "user-1",
      name: "video-muse-ai-1",
      idea: "Cuộc phiêu lưu của chú mèo",
      style: "Cinematic",
      aspect: "16:9",
      language: "vi",
      status: "writing_script",
      scriptIssues: null,
      targetSeconds: null,
      executionToken: "test-token-1",
    } as MockVideo & { executionToken: string }

    mockLibrary = [
      {
        id: "char-cat",
        userId: "user-1",
        kind: "character",
        slug: "fat-cat",
        name: "Mèo mập",
        description: "Mèo vàng mập mạp dễ thương",
      },
      {
        id: "setting-room",
        userId: "user-1",
        kind: "setting",
        slug: "living-room",
        name: "Phòng khách",
        description: "Phòng khách ấm cúng có ghế sofa",
      },
    ]

    mockScenes = [
      {
        id: "scene-old-1",
        videoId: "vid-1",
        position: 0,
        action: "Cảnh cũ không được mất nếu job lỗi",
      },
    ]

    mockDb = {
      studioVideo: {
        findFirst: vi.fn().mockImplementation(async ({ where }) => {
          if (where.id === mockVideo.id && where.userId === mockVideo.userId) {
            return { ...mockVideo }
          }
          return null
        }),
        findUnique: vi.fn().mockImplementation(async ({ where }) => {
          if (where.id === mockVideo.id) {
            return { ...mockVideo }
          }
          return null
        }),
        update: vi.fn().mockImplementation(async ({ where, data }) => {
          if (where.id === mockVideo.id) {
            Object.assign(mockVideo, data)
            return { ...mockVideo }
          }
          return null
        }),
        updateMany: vi.fn().mockImplementation(async ({ where, data }) => {
          if (
            where.id === mockVideo.id &&
            (!where.executionToken ||
              where.executionToken === (mockVideo as unknown as { executionToken?: string }).executionToken)
          ) {
            Object.assign(mockVideo, data)
            return { count: 1 }
          }
          return { count: 0 }
        }),
      },
      studioJob: {
        findUnique: vi.fn().mockImplementation(async ({ where }) => {
          return {
            id: where.id,
            status: "running",
            cancelRequested: false,
            executionToken: "test-token-1",
          }
        }),
      },
      studioLibraryItem: {
        findMany: vi.fn().mockImplementation(async () => [...mockLibrary]),
      },
      studioScene: {
        deleteMany: vi.fn().mockImplementation(async ({ where }) => {
          if (where.videoId === mockVideo.id) {
            mockScenes = []
            return { count: 1 }
          }
          return { count: 0 }
        }),
        create: vi.fn().mockImplementation(async ({ data }) => {
          const created = { id: `sc-${Date.now()}-${Math.random()}`, ...data }
          mockScenes.push(created)
          return created
        }),
      },
      $transaction: vi.fn().mockImplementation(async (cb) => cb(mockDb)),
    } as unknown as ScriptJobContext["db"]

    ctx = {
      db: mockDb,
      job: {
        id: "job-1",
        userId: "user-1",
        videoId: "vid-1",
      },
      executionToken: "test-token-1",
      log: vi.fn().mockImplementation(async (msg: string) => {
        logs.push(msg)
      }),
      cancelled: vi.fn().mockResolvedValue(false),
    }

    mocks.getAiCredentials.mockResolvedValue({
      baseUrl: "https://api.shopaikey.com/v1",
      model: "gpt-5",
      apiKey: TEST_API_KEY,
    })
  })

  describe("runScriptJob", () => {
    it("throw INVALID_JOB nếu job không có videoId", async () => {
      ctx.job.videoId = null
      await expect(runScriptJob(ctx)).rejects.toThrowError(AiError)
      try {
        await runScriptJob(ctx)
      } catch (e) {
        expect((e as AiError).code).toBe("INVALID_JOB")
      }
    })

    it("throw VIDEO_NOT_FOUND nếu video không tồn tại hoặc không thuộc user", async () => {
      ctx.job.videoId = "non-existent"
      await expect(runScriptJob(ctx)).rejects.toThrowError(AiError)
      try {
        await runScriptJob(ctx)
      } catch (e) {
        expect((e as AiError).code).toBe("VIDEO_NOT_FOUND")
      }
    })

    it("throw NO_AI_KEY và đặt video về draft nếu user chưa cấu hình key", async () => {
      mocks.getAiCredentials.mockResolvedValue(null)

      await expect(runScriptJob(ctx)).rejects.toThrowError(AiError)
      try {
        await runScriptJob(ctx)
      } catch (e) {
        expect((e as AiError).code).toBe("NO_AI_KEY")
      }

      expect(mockVideo.status).toBe("draft")
    })

    it("nhánh lỗi không đổi trạng thái video về draft nếu executionToken đã thay đổi", async () => {
      mocks.getAiCredentials.mockResolvedValue(null)
      ctx.executionToken = "token-attempt-old"
      ;(mockVideo as unknown as { executionToken: string }).executionToken =
        "token-attempt-new"
      mockVideo.status = "writing_script"

      await expect(runScriptJob(ctx)).rejects.toThrowError(AiError)
      // Video status phải giữ nguyên writing_script, không bị attempt cũ đổi thành draft
      expect(mockVideo.status).toBe("writing_script")
    })

    it("job không có payload.prompt dựng bằng prompt DB và lưu continuity", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({ title: "T", scenes: [
            { id: "c01", action: "a", characters: [], setting: null, duration: 5, continuity: "tay cầm cốc" },
          ] }) } }],
        }),
      })
      await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      const body = JSON.parse(mockFetch.mock.calls[0][1].body as string)
      expect(body.messages).toHaveLength(1)
      expect(body.messages[0].role).toBe("user")
      expect(body.messages[0].content.startsWith("M ")).toBe(true)
      expect((mockScenes[0] as { continuity?: string }).continuity).toBe("tay cầm cốc")
    })

    it("gửi nguyên văn prompt đã lưu trong payload, không kèm thư viện, và lưu continuity", async () => {
      ctx.job.payload = { prompt: "EXACT SAVED PROMPT" }
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "T",
                  scenes: [
                    {
                      id: "c01",
                      action: "Mèo nằm sưởi nắng",
                      characters: ["fat-cat"],
                      setting: "living-room",
                      duration: 5,
                      continuity: "Mèo vẫn ngậm cái đuôi",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      })

      const res = await runScriptJob(ctx, mockFetch as unknown as typeof fetch)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body as string)
      expect(body.messages).toEqual([{ role: "user", content: "EXACT SAVED PROMPT" }])
      expect(res.attempts).toBe(1)
      expect(mockScenes[0].dialogue).toEqual([])
      expect((mockScenes[0] as { continuity?: string }).continuity).toBe("Mèo vẫn ngậm cái đuôi")
    })

    it("lần 1 trả JSON hỏng, lần 2 trả JSON đúng thì lưu cảnh và trả attempts: 2", async () => {
      let callCount = 0
      const mockFetch = vi.fn().mockImplementation(async () => {
        callCount++
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => ({
              choices: [{ message: { content: "Chưa phải JSON: Xin lỗi tôi quên mất!" } }],
              usage: { prompt_tokens: 100, completion_tokens: 20 },
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    scenes: [
                      {
                        action: "Mèo nằm sưởi nắng trong phòng khách",
                        characters: ["fat-cat"],
                        setting: "living-room",
                        dialogue: [
                          { speaker: "Mèo", text: "Meo meo", start: 0, end: 2.5 },
                        ],
                      },
                    ],
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 120, completion_tokens: 50 },
          }),
        }
      })

      const res = await runScriptJob(ctx, mockFetch as unknown as typeof fetch)

      expect(res.scenes).toBe(1)
      expect(res.attempts).toBe(2)
      expect(res.usage).toEqual({
        prompt_tokens: 220,
        completion_tokens: 70,
      })
      expect(mockVideo.status).toBe("awaiting_review")
      expect(mockScenes).toHaveLength(1)
      expect(mockScenes[0].action).toBe("Mèo nằm sưởi nắng trong phòng khách")
      expect(mockScenes[0].characterIds).toEqual(["char-cat"])
      expect(mockScenes[0].settingId).toBe("setting-room")

      // Log không được chứa apiKey
      expect(JSON.stringify(logs)).not.toContain(TEST_API_KEY)

      // Lần gọi thứ 2 phải gửi kèm duration và hướng dẫn chi tiết
      const secondCallBody = JSON.parse(mockFetch.mock.calls[1][1].body)
      const lastMessage =
        secondCallBody.messages[secondCallBody.messages.length - 1].content
      expect(lastMessage).toContain("OUTPUT structure")
      expect(lastMessage).toContain(`one of ${MUSE_SCENE_SECONDS.slice(0, -1).join(", ")} or ${MUSE_SCENE_SECONDS.at(-1)}`)
    })

    it("hai lần đều hỏng thì throw AI_BAD_JSON, cảnh cũ còn nguyên, video về draft", async () => {
      const mockFetch = vi.fn().mockImplementation(async () => ({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: "không thể parse thành JSON hợp lệ" } }],
        }),
      }))

      await expect(
        runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      ).rejects.toThrowError(AiError)

      try {
        await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      } catch (e) {
        expect((e as AiError).code).toBe("AI_BAD_JSON")
      }

      // Cảnh cũ không bị xóa
      expect(mockScenes).toHaveLength(1)
      expect(mockScenes[0].id).toBe("scene-old-1")
      // Video về draft
      expect(mockVideo.status).toBe("draft")
      // Log không rò rỉ apiKey
      expect(JSON.stringify(logs)).not.toContain(TEST_API_KEY)
    })

    it("slug 'ghost' bị bỏ và có trong scriptIssues; câu thoại 'end: 12' bị bỏ và có issue", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    {
                      action: "Mèo và bóng ma cùng chơi đùa",
                      characters: ["fat-cat", "ghost"],
                      setting: "ghost-castle", // bối cảnh không có trong thư viện
                      dialogue: [
                        { speaker: "Mèo", text: "Thoại vượt mốc", start: 0, end: 12 }, // end > 10
                        { speaker: "Mèo", text: "Thoại hợp lệ", start: 1, end: 3.5 },
                      ],
                    },
                  ],
                }),
              },
            },
          ],
        }),
      })

      const res = await runScriptJob(ctx, mockFetch as unknown as typeof fetch)

      expect(res.scenes).toBe(1)
      expect(mockVideo.status).toBe("awaiting_review")
      expect(mockScenes).toHaveLength(1)

      // Slug ghost bị loại, chỉ giữ lại char-cat
      expect(mockScenes[0].characterIds).toEqual(["char-cat"])
      // Setting ghost-castle không có nên settingId là null
      expect(mockScenes[0].settingId).toBeNull()

      // Câu thoại end 12 bị loại, chỉ còn lại câu hợp lệ
      expect(mockScenes[0].dialogue).toHaveLength(1)
      expect(mockScenes[0].dialogue![0].text).toBe("Thoại hợp lệ")

      // scriptIssues ghi nhận slug lạ và câu thoại sai mốc
      expect(mockVideo.scriptIssues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            scene: 1,
            unknown: expect.arrayContaining(["ghost", "ghost-castle"]),
          }),
          expect.objectContaining({
            scene: 1,
            dialogue: 0,
            reason: "RANGE",
          }),
        ])
      )

      expect(JSON.stringify(logs)).not.toContain(TEST_API_KEY)
    })

    it("cảnh có 4 câu thoại và câu dài: chỉ giữ 2 câu hợp lệ, ghi scriptIssues TOO_LONG và TOO_MANY", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    {
                      action: "Hội thoại dài trong phòng",
                      characters: ["fat-cat"],
                      setting: null,
                      duration: 15,
                      dialogue: [
                        { speaker: "Mèo", text: "Câu 1 ngắn", start: 0, end: 2 },
                        { speaker: "Mèo", text: "x".repeat(250), start: 2, end: 5 },
                        { speaker: "Mèo", text: "Câu 3 ngắn", start: 5, end: 7 },
                        { speaker: "Mèo", text: "Câu 4 ngắn", start: 7, end: 9 },
                      ],
                    },
                  ],
                }),
              },
            },
          ],
        }),
      })

      const res = await runScriptJob(ctx, mockFetch as unknown as typeof fetch)

      expect(res.scenes).toBe(1)
      expect(mockVideo.status).toBe("awaiting_review")
      expect(mockScenes).toHaveLength(1)

      expect(mockScenes[0].dialogue).toHaveLength(2)
      expect(mockScenes[0].dialogue![0].text).toBe("Câu 1 ngắn")
      expect(mockScenes[0].dialogue![1].text).toBe("Câu 3 ngắn")

      expect(mockVideo.scriptIssues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            scene: 1,
            dialogue: 1,
            reason: "TOO_LONG",
          }),
          expect.objectContaining({
            scene: 1,
            dialogue: 3,
            reason: "TOO_MANY",
          }),
        ])
      )
    })

    it("target 60s nhưng AI trả 3 cảnh x 10s (30s) -> có issue TOTAL_DURATION, status awaiting_review", async () => {
      mockVideo.targetSeconds = 60
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    { action: "C1", characters: [], setting: null, duration: 10, dialogue: [] },
                    { action: "C2", characters: [], setting: null, duration: 10, dialogue: [] },
                    { action: "C3", characters: [], setting: null, duration: 10, dialogue: [] },
                  ],
                }),
              },
            },
          ],
        }),
      })

      const res = await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      expect(res.scenes).toBe(3)
      expect(mockVideo.status).toBe("awaiting_review")
      expect(mockVideo.scriptIssues).toEqual(
        expect.arrayContaining([
          {
            scene: 0,
            reason: "TOTAL_DURATION",
            total: 30,
            target: 60,
          },
        ])
      )
    })

    it("target 35s, AI trả 3 cảnh x 10s (lệch 5s) -> không có issue TOTAL_DURATION", async () => {
      mockVideo.targetSeconds = 35
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    { action: "C1", characters: [], setting: null, duration: 10, dialogue: [] },
                    { action: "C2", characters: [], setting: null, duration: 10, dialogue: [] },
                    { action: "C3", characters: [], setting: null, duration: 10, dialogue: [] },
                  ],
                }),
              },
            },
          ],
        }),
      })

      await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      expect(mockVideo.scriptIssues).toBe(Prisma.DbNull)
    })

    it("targetSeconds: null -> không có issue TOTAL_DURATION", async () => {
      mockVideo.targetSeconds = null
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [
                    { action: "C1", characters: [], setting: null, duration: 10, dialogue: [] },
                    { action: "C2", characters: [], setting: null, duration: 10, dialogue: [] },
                    { action: "C3", characters: [], setting: null, duration: 10, dialogue: [] },
                  ],
                }),
              },
            },
          ],
        }),
      })

      await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
      expect(mockVideo.scriptIssues).toBe(Prisma.DbNull)
    })

    it("chặn ghi dữ liệu và ném STALE_EXECUTION nếu job executionToken không khớp", async () => {
      ctx.executionToken = "token-attempt-1"
      Object.assign(mockDb, {
        studioJob: {
          findUnique: vi.fn().mockResolvedValue({
            id: "job-1",
            executionToken: "token-attempt-2-newer",
            status: "running",
            cancelRequested: false,
          }),
        },
      })

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [{ action: "C1", characters: [], setting: null, duration: 10, dialogue: [] }],
                }),
              },
            },
          ],
        }),
      })

      try {
        await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
        expect.unreachable("Should have thrown STALE_EXECUTION")
      } catch (e) {
        expect((e as AiError).code).toBe("STALE_EXECUTION")
      }
      expect(mockScenes).toHaveLength(1)
      expect(mockScenes[0].action).toBe("Cảnh cũ không được mất nếu job lỗi")
    })

    it("chặn ghi dữ liệu và ném STALE_EXECUTION nếu video executionToken không khớp", async () => {
      ctx.executionToken = "token-attempt-1"
      Object.assign(mockDb, {
        studioJob: {
          findUnique: vi.fn().mockResolvedValue({
            id: "job-1",
            executionToken: "token-attempt-1",
            status: "running",
            cancelRequested: false,
          }),
        },
        studioVideo: {
          ...mockDb.studioVideo,
          findUnique: vi.fn().mockResolvedValue({
            id: "vid-1",
            executionToken: "token-video-newer",
          }),
        },
      })

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [{ action: "C1", characters: [], setting: null, duration: 10, dialogue: [] }],
                }),
              },
            },
          ],
        }),
      })

      try {
        await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
        expect.unreachable("Should have thrown STALE_EXECUTION")
      } catch (e) {
        expect((e as AiError).code).toBe("STALE_EXECUTION")
      }
      expect(mockScenes).toHaveLength(1)
      expect(mockScenes[0].action).toBe("Cảnh cũ không được mất nếu job lỗi")
    })

    it("chặn ghi dữ liệu và ném CANCELLED nếu job đã bị yêu cầu hủy", async () => {
      ctx.executionToken = "token-attempt-1"
      Object.assign(mockDb, {
        studioJob: {
          findUnique: vi.fn().mockResolvedValue({
            id: "job-1",
            executionToken: "token-attempt-1",
            status: "running",
            cancelRequested: true,
          }),
        },
      })

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [{ action: "C1", characters: [], setting: null, duration: 10, dialogue: [] }],
                }),
              },
            },
          ],
        }),
      })

      try {
        await runScriptJob(ctx, mockFetch as unknown as typeof fetch)
        expect.unreachable("Should have thrown CANCELLED")
      } catch (e) {
        expect((e as AiError).code).toBe("CANCELLED")
      }
      expect(mockScenes).toHaveLength(1)
      expect(mockScenes[0].action).toBe("Cảnh cũ không được mất nếu job lỗi")
    })

    const oneSceneReply = (extra: Record<string, unknown>) =>
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  scenes: [{ action: "Mèo nằm", characters: [], setting: null, duration: 5 }],
                  ...extra,
                }),
              },
            },
          ],
        }),
      })

    const videoUpdateData = () =>
      (mockDb.studioVideo.updateMany as unknown as ReturnType<typeof vi.fn>).mock.calls
        .map((c) => c[0].data as Record<string, unknown>)
        .find((d) => d.status === "awaiting_review")

    it.each(["idea", "script"])("%s đi qua request và lưu đủ dữ liệu cho builder cảnh", async (sourceKind) => {
      mockVideo.sourceKind = sourceKind
      mockVideo.idea = "Bà: Chào con"
      const scene = {
        action: "An elderly woman waves once, static medium shot",
        characters: [], setting: null, duration: 5, transitionMode: "cut",
        continuity: "Her right hand rests on the table",
        dialogue: [{ speaker: "Bà", text: "Chào con", start: 0.5, end: 2.5 }],
      }
      const fetcher = oneSceneReply({ scenes: [scene] })
      await runScriptJob(ctx, fetcher as unknown as typeof fetch)
      const request = JSON.parse(fetcher.mock.calls[0][1].body)
      expect(request.messages[0].content).toContain(sourceKind)
      expect(request.messages[0].content).toContain(mockVideo.idea)
      expect(mockScenes[0]).toMatchObject({ action: scene.action, dialogue: scene.dialogue, continuity: scene.continuity, transitionMode: "cut" })
    })

    it("video.style rỗng thì lưu style AI đã trim", async () => {
      mockVideo.style = ""
      await runScriptJob(
        ctx,
        oneSceneReply({ title: "X", style: "  soft watercolor  " }) as unknown as typeof fetch
      )
      expect(videoUpdateData()).toMatchObject({ style: "soft watercolor" })
      expect(videoUpdateData()).toMatchObject({ name: "X" })
      expect(mockVideo.style).toBe("soft watercolor")
    })

    it("video.style có sẵn thì giữ nguyên, không đổi name", async () => {
      mockVideo.style = "anime"
      mockVideo.name = "Tên do người dùng đặt"
      await runScriptJob(
        ctx,
        oneSceneReply({ title: "X", style: "noir" }) as unknown as typeof fetch
      )
      const data = videoUpdateData()
      expect(data).toBeDefined()
      expect(data).not.toHaveProperty("style")
      expect(data).not.toHaveProperty("name")
      expect(mockVideo.style).toBe("anime")
      expect(mockVideo.name).toBe("Tên do người dùng đặt")
    })
  })

  describe("runAiCheckJob", () => {
    it("gửi Hello bằng model đã chọn và trả về phản hồi", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: "Hello there!" } }] }),
      })
      const res = await runAiCheckJob({ ...ctx, job: { ...ctx.job, payload: { helloTest: true } } }, mockFetch as unknown as typeof fetch)
      expect(res).toEqual({ model: "gpt-5", reply: "Hello there!" })
      const [url, request] = mockFetch.mock.calls[0]
      expect(url).toContain("/chat/completions")
      expect(JSON.parse(request.body)).toMatchObject({ model: "gpt-5", messages: [{ role: "user", content: "Hello" }] })
      expect(JSON.stringify(res)).not.toContain(TEST_API_KEY)
    })

    it("throw NO_AI_KEY nếu chưa có API key", async () => {
      mocks.getAiCredentials.mockResolvedValue(null)

      await expect(runAiCheckJob(ctx)).rejects.toThrowError(AiError)
      try {
        await runAiCheckJob(ctx)
      } catch (e) {
        expect((e as AiError).code).toBe("NO_AI_KEY")
      }
    })

    it("trả modelFound = true khi model gpt-5 có trong danh sách models", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [{ id: "gpt-5" }, { id: "gpt-4o" }, { id: "o1" }],
        }),
      })

      const res = await runAiCheckJob(ctx, mockFetch as unknown as typeof fetch)
      expect(res).toEqual({
        modelFound: true,
        models: 3,
      })
      expect(JSON.stringify(logs)).not.toContain(TEST_API_KEY)
    })

    it("trả modelFound = false khi model đã chọn không có trong danh sách", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [{ id: "claude-3-opus" }, { id: "gemini-1.5-pro" }],
        }),
      })

      const res = await runAiCheckJob(ctx, mockFetch as unknown as typeof fetch)
      expect(res).toEqual({
        modelFound: false,
        models: 2,
      })
      expect(JSON.stringify(logs)).not.toContain(TEST_API_KEY)
    })
  })
})
