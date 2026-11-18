import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import { deleteAssetFileAndRecord, saveAudioAsset } from "../assets"
import { museVoiceText } from "../muse/voice-text"
import { computeAudioTextHash, cuesMatchNarration } from "./audio-hash"
import { CitError, generateWithSubtitles } from "./cit-client"
import { hasSuspiciousCue } from "./cue-anomaly"
import { addElevenLibraryVoice, ElevenError, generateElevenWithSubtitles } from "./elevenlabs-client"
import { runPool } from "./pool"

export const TTS_ENGINE = "vieneu"

export type TtsJobContext = {
  db: PrismaClient
  job: { id: string; userId: string; videoId: string | null; sceneIds: string[] }
  log(msg: string): Promise<void>
  cancelled(): Promise<boolean>
  heartbeat(): Promise<void>
}

export class TtsError extends Error {
  code: string
  constructor(code: string, message?: string) {
    super(message ?? code)
    this.name = "TtsError"
    this.code = code
  }
}

const TTS_CONCURRENCY = 4
// ElevenLabs giới hạn số yêu cầu đồng thời (429/409), nên đọc từng cảnh một và thử lại khi bị từ chối.
const ELEVEN_CONCURRENCY = 1
const ELEVEN_RETRY_DELAYS_MS = [2000, 5000, 10000]
const ELEVEN_RETRYABLE = ["ELEVEN_HTTP_429", "ELEVEN_HTTP_409"]

/** Job philo_tts: CIT đọc từng cảnh được chọn, lưu audio + cue. Một cảnh lỗi không làm hỏng các cảnh khác. */
export async function runPhiloTtsJob(
  ctx: TtsJobContext,
  fetchImpl: typeof fetch = fetch,
  opts: { retryDelaysMs?: number[] } = {}
): Promise<{ done: number; failed: number }> {
  const retryDelays = opts.retryDelaysMs ?? ELEVEN_RETRY_DELAYS_MS
  const { db, job } = ctx
  if (!job.videoId) throw new TtsError("INVALID_JOB", "Job không có videoId")
  const video = await db.studioVideo.findFirst({
    where: {
      id: job.videoId,
      userId: job.userId,
      OR: [
        { pipeline: "philosophy" },
        { pipeline: "ai_muse", museVoiceMerge: true },
      ],
    },
    select: { id: true, pipeline: true, voiceId: true, voiceSpeed: true },
  })
  if (!video) throw new TtsError("VIDEO_NOT_FOUND")
  await db.studioVideo.updateMany({ where: { id: video.id, status: "awaiting_review" }, data: { status: "editing" } }) // sửa lại thì chưa Done
  if (!video.voiceId) throw new TtsError("NO_VOICE", "Video chưa chọn giọng đọc")
  const voiceId = video.voiceId
  const speed = video.voiceSpeed ?? 1
  const voiceRow = await db.studioVoice.findUnique({ where: { id: voiceId }, select: { engine: true, ownerId: true, name: true } })
  // voiceId is unique across engines, so the audio hash keeps TTS_ENGINE for both.
  let generate: typeof generateWithSubtitles = generateWithSubtitles
  const isEleven = voiceRow?.engine === "elevenlabs"
  if (voiceRow && isEleven) {
    // Library voices must be in the account before use: add on the first "voice not found", then retry once.
    let added = !voiceRow.ownerId
    const once: typeof generateWithSubtitles = async (input, f) => {
      try {
        return await generateElevenWithSubtitles(input, f)
      } catch (err) {
        if (added || !(err instanceof ElevenError) || !["ELEVEN_HTTP_400", "ELEVEN_HTTP_404"].includes(err.code)) throw err
        added = true
        await addElevenLibraryVoice({ ownerId: voiceRow.ownerId!, voiceId: input.voiceId, name: voiceRow.name }, f)
        return generateElevenWithSubtitles(input, f)
      }
    }
    generate = async (input, f) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await once(input, f)
        } catch (err) {
          const wait = retryDelays[attempt]
          if (wait === undefined || !(err instanceof ElevenError) || !ELEVEN_RETRYABLE.includes(err.code)) throw err
          await ctx.log(`ElevenLabs báo ${err.code}, thử lại sau ${wait / 1000}s (lần ${attempt + 1}/${retryDelays.length})`)
          await new Promise((r) => setTimeout(r, wait))
          await ctx.heartbeat()
        }
      }
    }
  }

  const scenes = await db.studioScene.findMany({
    where: { videoId: video.id, id: { in: job.sceneIds } },
    orderBy: { position: "asc" },
  })

  let done = 0
  let failed = 0
  const total = scenes.length
  const progress = () => ctx.log(`Tiến độ: ${done}/${total}, lỗi ${failed}`)
  await progress()
  // shortcut: tối đa 4 cảnh đọc cùng lúc (CIT chạy máy local), tăng TTS_CONCURRENCY nếu máy chịu được
  await runPool(scenes, isEleven ? ELEVEN_CONCURRENCY : TTS_CONCURRENCY, async (scene, i) => {
    if (await ctx.cancelled()) throw new TtsError("CANCELLED", "Tác vụ đã bị người dùng hủy")
    await ctx.heartbeat()
    const text =
      video.pipeline === "ai_muse"
        ? museVoiceText(scene.dialogue)
        : (scene.narration ?? "")
    if (!text.trim()) {
      await ctx.log(`Cảnh ${scene.position + 1}: lời đọc trống, bỏ qua (EMPTY_NARRATION)`)
      failed++
      await progress()
      return
    }

    let gen: Awaited<ReturnType<typeof generateWithSubtitles>>
    try {
      await ctx.log(`Đọc giọng cảnh ${scene.position + 1} (${i + 1}/${scenes.length})...`)
      gen = await generate({ text, voiceId, speed }, fetchImpl)
      // Âm thừa chèn giữa câu: đọc lại tối đa 2 lần, hết lượt thì dùng bản cuối và ghi log.
      for (let retry = 1; retry <= 2 && hasSuspiciousCue(gen.cues); retry++) {
        await ctx.log(`Cảnh ${scene.position + 1}: nghi có âm thừa, đọc lại lần ${retry}`)
        gen = await generate({ text, voiceId, speed }, fetchImpl)
      }
      if (hasSuspiciousCue(gen.cues)) await ctx.log(`Cảnh ${scene.position + 1}: vẫn nghi có âm thừa, hãy nghe lại hoặc sửa lời đọc`)
    } catch (err) {
      // Lỗi ElevenLabs của một cảnh (hết lượt thử lại, giọng lỗi...): bỏ qua cảnh này, các cảnh sau vẫn chạy. Thiếu key thì mọi cảnh đều lỗi nên dừng.
      if (err instanceof ElevenError && err.code !== "ELEVEN_NO_KEY") {
        await ctx.log(`Cảnh ${scene.position + 1}: ${err.code}, không lưu audio`)
        failed++
        await progress()
        return
      }
      if (err instanceof CitError && err.code === "CIT_UNAVAILABLE") {
        await ctx.log(
          "Không kết nối được dịch vụ CIT. Hãy bật CIT (địa chỉ trong CIT_TTS_URL) rồi bấm Đọc giọng lại; audio cũ được giữ nguyên."
        )
      }
      throw err
    }

    if (!cuesMatchNarration(gen.cues, text)) {
      await ctx.log(`Cảnh ${scene.position + 1}: CUES_TEXT_MISMATCH, không lưu audio`)
      failed++
      await progress()
      return
    }

    const saved = await saveAudioAsset(job.userId, new Uint8Array(gen.audio))
    if (!saved.ok) {
      await ctx.log(`Cảnh ${scene.position + 1}: ${saved.code}, không lưu audio`)
      failed++
      await progress()
      return
    }

    let oldAssetId: string | null
    try {
      const old = await db.studioScene.findUnique({
        where: { id: scene.id },
        select: { audioAssetId: true },
      })
      oldAssetId = old?.audioAssetId ?? null
      await db.studioScene.update({
        where: { id: scene.id },
        data: {
          audioAssetId: saved.assetId,
          audioDurationMs: Math.round(gen.durationSeconds * 1000),
          audioCues: gen.cues as unknown as Prisma.InputJsonValue,
          audioTextHash: computeAudioTextHash({ engine: TTS_ENGINE, voiceId, speed, narration: text }),
        },
      })
    } catch (err) {
      await deleteAssetFileAndRecord(job.userId, saved.assetId)
      throw err
    }
    if (oldAssetId && oldAssetId !== saved.assetId) {
      await deleteAssetFileAndRecord(job.userId, oldAssetId)
    }
    done++
    await progress()
  })
  await ctx.log(`Đọc giọng xong: ${done} cảnh thành công, ${failed} cảnh lỗi`)
  return { done, failed }
}
