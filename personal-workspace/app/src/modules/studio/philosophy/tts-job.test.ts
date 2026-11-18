import { describe, expect, it, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { computeAudioTextHash } from "./audio-hash"
import { runPhiloTtsJob, TTS_ENGINE, type TtsJobContext } from "./tts-job"

vi.mock("../assets", () => ({
  saveAudioAsset: vi.fn().mockResolvedValue({ ok: true, assetId: "mock-asset-1" }),
  deleteAssetFileAndRecord: vi.fn().mockResolvedValue(undefined),
}))

describe("runPhiloTtsJob unit tests", () => {
  const MP3_B64 = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x01]).toString("base64")

  function mockCitFetch() {
    return (async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { text: string }
      return new Response(
        JSON.stringify({
          audio_base64: MP3_B64,
          format: "mp3",
          duration_seconds: 2.0,
          cues: [{ start: 0, end: 2.0, text: body.text }],
        }),
        { status: 200 }
      )
    }) as unknown as typeof fetch
  }

  it("handles ai_muse video with museVoiceMerge: true (reads dialogue text and hashes it)", async () => {
    const video = {
      id: "v-muse",
      userId: "u-1",
      pipeline: "ai_muse",
      voiceId: "voice-1",
      voiceSpeed: 1.0,
      museVoiceMerge: true,
    }
    const scene1 = {
      id: "s-1",
      videoId: "v-muse",
      position: 0,
      dialogue: [
        { speaker: "A", text: "Xin chào", start: 0, end: 1 },
        { speaker: "B", text: "các bạn", start: 1, end: 2 },
      ],
      narration: "bị bỏ qua trong muse",
      audioAssetId: null,
    }
    const scene2 = {
      id: "s-2",
      videoId: "v-muse",
      position: 1,
      dialogue: [],
      narration: "cũng bị bỏ qua",
      audioAssetId: null,
    }

    const updatedScenes: Record<string, { audioAssetId: string; audioDurationMs: number; audioTextHash: string }> = {}
    const mockDb = {
      studioVoice: { findUnique: vi.fn().mockResolvedValue({ engine: "vieneu" }) },
      studioVideo: {
        findFirst: vi.fn().mockResolvedValue(video),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      studioScene: {
        findMany: vi.fn().mockResolvedValue([scene1, scene2]),
        findUnique: vi.fn().mockImplementation(() => {
          return Promise.resolve({ audioAssetId: null })
        }),
        update: vi.fn().mockImplementation(({ where, data }: { where: { id: string }; data: { audioAssetId: string; audioDurationMs: number; audioTextHash: string } }) => {
          updatedScenes[where.id] = data
          return Promise.resolve({ id: where.id, ...data })
        }),
      },
    } as unknown as PrismaClient

    const logs: string[] = []
    const ctx: TtsJobContext = {
      db: mockDb,
      job: { id: "job-1", userId: "u-1", videoId: "v-muse", sceneIds: ["s-1", "s-2"] },
      log: async (msg: string) => {
        logs.push(msg)
      },
      cancelled: async () => false,
      heartbeat: async () => {},
    }

    const res = await runPhiloTtsJob(ctx, mockCitFetch())
    expect(res).toEqual({ done: 1, failed: 1 })
    expect(logs.some((l) => l.includes("lời đọc trống, bỏ qua"))).toBe(true)

    // Scene 1 updated with hash computed from dialogue text
    const s1Update = updatedScenes["s-1"]
    expect(s1Update).toBeDefined()
    expect(s1Update.audioDurationMs).toBe(2000)
    expect(s1Update.audioTextHash).toBe(
      computeAudioTextHash({
        engine: TTS_ENGINE,
        voiceId: "voice-1",
        speed: 1.0,
        narration: "Xin chào các bạn",
      })
    )

    // Scene 2 should not be updated because dialogue was empty
    expect(updatedScenes["s-2"]).toBeUndefined()
  })

  it("handles philosophy video using scene.narration unchanged", async () => {
    const video = {
      id: "v-philo",
      userId: "u-1",
      pipeline: "philosophy",
      voiceId: "voice-philo",
      voiceSpeed: 1.1,
    }
    const scene = {
      id: "s-philo-1",
      videoId: "v-philo",
      position: 0,
      narration: "Trí tuệ nhân tạo tương lai.",
      dialogue: [{ speaker: "X", text: "không dùng" }],
      audioAssetId: null,
    }

    const updatedScenes: Record<string, { audioAssetId: string; audioDurationMs: number; audioTextHash: string }> = {}
    const mockDb = {
      studioVoice: { findUnique: vi.fn().mockResolvedValue({ engine: "vieneu" }) },
      studioVideo: {
        findFirst: vi.fn().mockResolvedValue(video),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      studioScene: {
        findMany: vi.fn().mockResolvedValue([scene]),
        findUnique: vi.fn().mockResolvedValue({ audioAssetId: null }),
        update: vi.fn().mockImplementation(({ where, data }: { where: { id: string }; data: { audioAssetId: string; audioDurationMs: number; audioTextHash: string } }) => {
          updatedScenes[where.id] = data
          return Promise.resolve({ id: where.id, ...data })
        }),
      },
    } as unknown as PrismaClient

    const ctx: TtsJobContext = {
      db: mockDb,
      job: { id: "job-2", userId: "u-1", videoId: "v-philo", sceneIds: ["s-philo-1"] },
      log: async () => {},
      cancelled: async () => false,
      heartbeat: async () => {},
    }

    const res = await runPhiloTtsJob(ctx, mockCitFetch())
    expect(res).toEqual({ done: 1, failed: 0 })
    expect(updatedScenes["s-philo-1"].audioTextHash).toBe(
      computeAudioTextHash({
        engine: TTS_ENGINE,
        voiceId: "voice-philo",
        speed: 1.1,
        narration: "Trí tuệ nhân tạo tương lai.",
      })
    )
  })

  it("ElevenLabs: retries 429, and one failed scene does not stop the rest", async () => {
    process.env.ELEVENLABS_API_KEY = "test-key"
    const video = { id: "v-eleven", userId: "u-1", pipeline: "philosophy", voiceId: "voice-e", voiceSpeed: 1 }
    const scenes = ["Một.", "Hai.", "Ba."].map((narration, i) => ({ id: `s-${i}`, videoId: "v-eleven", position: i, narration, dialogue: [], audioAssetId: null }))
    const saved: string[] = []
    const mockDb = {
      studioVoice: { findUnique: vi.fn().mockResolvedValue({ engine: "elevenlabs", ownerId: null, name: "E" }) },
      studioVideo: { findFirst: vi.fn().mockResolvedValue(video), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      studioScene: {
        findMany: vi.fn().mockResolvedValue(scenes),
        findUnique: vi.fn().mockResolvedValue({ audioAssetId: null }),
        update: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => {
          saved.push(where.id)
          return Promise.resolve({})
        }),
      },
    } as unknown as PrismaClient

    let rateLimited = 0
    let inFlight = 0
    let maxInFlight = 0
    const f = (async (_url: unknown, init?: RequestInit) => {
      const { text } = JSON.parse(String(init?.body)) as { text: string }
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      if (text === "Một." && rateLimited++ < 2) return new Response("{}", { status: 429 })
      if (text === "Hai.") return new Response("{}", { status: 500 })
      const chars = [...text]
      return new Response(
        JSON.stringify({
          audio_base64: MP3_B64,
          alignment: {
            characters: chars,
            character_start_times_seconds: chars.map((_, k) => k * 0.1),
            character_end_times_seconds: chars.map((_, k) => k * 0.1 + 0.1),
          },
        })
      )
    }) as unknown as typeof fetch

    const logs: string[] = []
    const ctx: TtsJobContext = {
      db: mockDb,
      job: { id: "job-e", userId: "u-1", videoId: "v-eleven", sceneIds: scenes.map((s) => s.id) },
      log: async (m) => void logs.push(m),
      cancelled: async () => false,
      heartbeat: async () => {},
    }
    const res = await runPhiloTtsJob(ctx, f, { retryDelaysMs: [0, 0, 0] })
    expect(res).toEqual({ done: 2, failed: 1 })
    expect(saved).toEqual(["s-0", "s-2"])
    expect(maxInFlight).toBe(1)
    expect(logs.filter((l) => l.includes("ELEVEN_HTTP_429"))).toHaveLength(2)
  })

  it("throws VIDEO_NOT_FOUND if ai_muse video has museVoiceMerge=false", async () => {
    const mockDb = {
      studioVoice: { findUnique: vi.fn().mockResolvedValue({ engine: "vieneu" }) },
      studioVideo: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaClient

    const ctx: TtsJobContext = {
      db: mockDb,
      job: { id: "job-3", userId: "u-1", videoId: "v-muse-off", sceneIds: [] },
      log: async () => {},
      cancelled: async () => false,
      heartbeat: async () => {},
    }

    await expect(runPhiloTtsJob(ctx, mockCitFetch())).rejects.toMatchObject({
      code: "VIDEO_NOT_FOUND",
    })
  })
})
