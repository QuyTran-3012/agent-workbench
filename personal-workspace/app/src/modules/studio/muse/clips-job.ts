import fs from "node:fs/promises"
import path from "node:path"
import type {
  PrismaClient,
  StudioJob,
  StudioLibraryItem,
  StudioMuseAccount,
  StudioScene,
  StudioVideo,
} from "@/generated/prisma/client"
import { museRotationOrder } from "@/modules/studio/muse-accounts"
import { buildScenePrompt, samePromptIgnoringContinuity } from "@/modules/studio/prompt"
import type { DialogueLine } from "@/modules/studio/script-schema"
import { assetPath, clipPath, museProfileDir } from "@/modules/studio/storage"
import { extractLastFrame } from "./last-frame"
import { acquireProfileWithBackoff, reclaimOwnStaleLock, releaseProfile } from "./lock"
import type { GenerateResult, MuseBrowser, MuseSession } from "./types"

export type ClipsJobContext = {
  db: PrismaClient
  job:
    | StudioJob
    | {
        id: string
        userId: string
        videoId?: string | null
        payload?: unknown
        attempts?: number
        createdAt?: Date
        executionToken?: string
      }
  log(msg: string): Promise<void>
  cancelled: () => Promise<boolean>
}

export function imageNote(
  imgs: Array<{ file: string; name: string }>,
  sent: Set<string>
): { attach: string[]; note: string } {
  const newImgs = imgs.filter((i) => !sent.has(i.file))
  const oldNames = imgs.filter((i) => sent.has(i.file)).map((i) => i.name)
  const notes: string[] = []
  if (newImgs.length > 0) {
    notes.push(
      "Attached images in order: " +
        newImgs.map((x, idx) => `image ${idx + 1} is ${x.name}`).join("; ")
    )
  }
  if (oldNames.length > 0) {
    notes.push("Reuse the reference images sent earlier for: " + oldNames.join("; "))
  }
  if (notes.length > 0) {
    notes.push("Draw the characters and setting exactly like the reference images")
  }
  return {
    attach: newImgs.map((x) => x.file),
    note: notes.length > 0 ? notes.map((n) => (n.endsWith(".") ? n : n + ".")).join(" ") : "",
  }
}

function prevContinuity(
  scenes: Array<{ position: number; continuity: string | null }>,
  position: number
): string | null {
  return scenes.find((s) => s.position === position - 1)?.continuity ?? null
}

function buildPromptForScene(
  scene: StudioScene,
  video: StudioVideo,
  itemMap: Map<string, StudioLibraryItem>,
  previousContinuity: string | null = null
): string {
  const characters: Array<{ description: string }> = []
  for (const charId of scene.characterIds) {
    const item = itemMap.get(charId)
    if (item && item.kind === "character") {
      characters.push({ description: item.description })
    }
  }

  let setting: { description: string } | null = null
  if (scene.settingId) {
    const item = itemMap.get(scene.settingId)
    if (item && item.kind === "setting") {
      setting = { description: item.description }
    }
  }

  const dialogue = Array.isArray(scene.dialogue)
    ? (scene.dialogue as unknown as DialogueLine[])
    : []

  return buildScenePrompt({
    action: scene.action,
    characters,
    setting,
    dialogue,
    language: video.language === "en" ? "en" : "vi",
    style: video.style,
    aspect: video.aspect === "9:16" ? "9:16" : "16:9",
    duration: scene.duration ?? 10,
    previousContinuity,
    noVoice: video.museNoVoice,
    continuity: scene.continuity,
    transitionMode: scene.transitionMode,
  })
}

function isTargetClosedError(err: unknown): boolean {
  const msg =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : String(err ?? "")
  return /target .*closed|browser .*closed|context .*closed|page .*closed/i.test(
    msg
  )
}

export async function runMuseClipsJob(
  ctx: ClipsJobContext,
  browser: MuseBrowser,
  opts?: {
    sleep?: (ms: number) => Promise<void>
    random?: () => number
    acquireMaxWaitMs?: number
    extractLastFrame?: (clipFile: string) => Promise<string>
  }
): Promise<{ done: number; needsFix: number; skipped: number }> {
  // Test options
  const _sleep = opts?.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))
  const _random = opts?.random ?? Math.random
  const _extractLastFrame = opts?.extractLastFrame ?? extractLastFrame
  void _sleep
  void _random

  const executionToken = (ctx.job as { executionToken?: string }).executionToken

  // 1. Kiểm tra Video & Cài đặt
  if (!ctx.job.videoId) {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }

  const video = await ctx.db.studioVideo.findFirst({
    where: { id: ctx.job.videoId, userId: ctx.job.userId },
    include: { scenes: { orderBy: { position: "asc" } } },
  })
  if (!video) {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }

  const aiSettings = await ctx.db.studioAiSettings.findUnique({
    where: { userId: ctx.job.userId },
  })
  const clipTimeoutSec = aiSettings?.clipTimeoutSec ?? 180
  const museBrowserHidden = aiSettings?.museBrowserHidden ?? true

  const libraryItems = await ctx.db.studioLibraryItem.findMany({
    where: { userId: ctx.job.userId },
  })
  const itemMap = new Map(libraryItems.map((item) => [item.id, item]))

  // 2. Danh sách tài khoản Muse
  const allAccounts = await ctx.db.studioMuseAccount.findMany({
    where: { userId: ctx.job.userId },
    orderBy: { position: "asc" },
  })
  const validAccounts = allAccounts.filter((a) => a.sessionState !== "restricted")
  if (validAccounts.length === 0) {
    throw Object.assign(new Error("NO_MUSE_ACCOUNT"), { code: "NO_MUSE_ACCOUNT" })
  }

  const orderedIds = museRotationOrder(validAccounts, video.museAccountId)
  const candidateAccounts = orderedIds
    .map((id) => validAccounts.find((a) => a.id === id)!)
    .filter(Boolean)
  if (candidateAccounts.length === 0) {
    throw Object.assign(new Error("NO_MUSE_ACCOUNT"), { code: "NO_MUSE_ACCOUNT" })
  }

  // 5. Quản lý phiên Chrome
  let currentSession: MuseSession | null = null
  let currentAccount: StudioMuseAccount | null = null
  const sentInCurrentSession = new Set<string>()
  let freshChat = true
  // Chat lifecycle, consumed by the first account open: whole-video send replaces the old chat,
  // a single-scene resend continues in it.
  let chatOpts: { deleteName?: string; reuseName?: string } = {}
  const failedAccountIds = new Set<string>()
  const busyAccountIds = new Set<string>()

  let doneCount = 0
  let needsFixCount = 0
  let initialSkipped = 0

  async function switchAccount(): Promise<void> {
    if (currentSession) {
      try {
        await currentSession.close()
      } catch {}
      currentSession = null
    }
    const executionToken = (ctx.job as { executionToken?: string }).executionToken
    if (currentAccount) {
      try {
        await releaseProfile(ctx.db, currentAccount.id, ctx.job.id, executionToken)
      } catch {}
      currentAccount = null
    }
    sentInCurrentSession.clear()
    freshChat = true

    while (true) {
      const nextAcc = candidateAccounts.find((a) => !failedAccountIds.has(a.id))
      if (!nextAcc) {
        const allBusy =
          busyAccountIds.size > 0 &&
          candidateAccounts.every((a) => busyAccountIds.has(a.id))
        if (allBusy) {
          throw Object.assign(new Error("ALL_ACCOUNTS_BUSY"), {
            code: "ALL_ACCOUNTS_BUSY",
          })
        }
        throw Object.assign(new Error("ALL_ACCOUNTS_FAILED"), {
          code: "ALL_ACCOUNTS_FAILED",
        })
      }

      if ((ctx.job.attempts ?? 1) > 1) {
        await reclaimOwnStaleLock(ctx.db, nextAcc.id, ctx.job.id, executionToken)
      }
      const acquired = await acquireProfileWithBackoff(
        ctx.db,
        nextAcc.id,
        ctx.job.id,
        {
          shouldStop: async () => (ctx.cancelled ? await ctx.cancelled() : false),
          maxWaitMs: opts?.acquireMaxWaitMs,
          sleep: _sleep,
          attemptToken: executionToken,
        }
      )
      if (!acquired) {
        await ctx.log(`Tài khoản ${nextAcc.name} đang bận`)
        busyAccountIds.add(nextAcc.id)
        failedAccountIds.add(nextAcc.id)
        continue
      }

      let session: MuseSession | null = null
      try {
        const profileDir = museProfileDir(ctx.job.userId, nextAcc.id)
        session = await browser.open(profileDir, { hidden: museBrowserHidden })
        const opened = await session.newChat(chatOpts)
        chatOpts = {}
        if (opened?.reused) freshChat = false

        currentSession = session
        currentAccount = nextAcc
        return
      } catch (err: unknown) {
        const errorObj =
          typeof err === "object" && err !== null
            ? (err as { code?: string; message?: string })
            : null
        const isExpired =
          errorObj?.code === "SESSION_EXPIRED" ||
          errorObj?.message === "SESSION_EXPIRED"

        if (session) {
          try {
            await session.close()
          } catch {}
        }
        try {
          await releaseProfile(ctx.db, nextAcc.id, ctx.job.id, executionToken)
        } catch {}

        if (isExpired) {
          await ctx.db.studioMuseAccount.update({
            where: { id: nextAcc.id },
            data: {
              sessionState: "expired",
              checkedAt: new Date(),
            },
          })
          failedAccountIds.add(nextAcc.id)
          const upcoming = candidateAccounts.find(
            (a) => !failedAccountIds.has(a.id)
          )
          const nextName = upcoming ? upcoming.name : "kế tiếp"
          await ctx.log(`Chuyển từ ${nextAcc.name} sang ${nextName}: hết phiên`)
          continue
        }
        throw err
      }
    }
  }

  try {
    // 3. Cập nhật trạng thái video
    await ctx.db.studioVideo.update({
      where: { id: video.id },
      data: { status: "generating_clips" },
    })

    // 4. Xác định các cảnh cần tạo clip
    const existingClips = await ctx.db.studioClip.findMany({
      where: { videoId: video.id },
    })
    const clipMap = new Map(existingClips.map((c) => [c.id, c]))

    const payload = (
      typeof ctx.job.payload === "object" && ctx.job.payload !== null
        ? ctx.job.payload
        : {}
    ) as { sceneIds?: string[] }
    const targetSceneIds: string[] | undefined = Array.isArray(payload.sceneIds)
      ? payload.sceneIds
      : undefined

    if ((ctx.job.attempts ?? 1) <= 1) {
      chatOpts = targetSceneIds
        ? { reuseName: video.name }
        : { deleteName: video.name }
    }

    const targetScenes: StudioScene[] = []
    for (const scene of video.scenes) {
      let missingJobClipFile = false
      if ((ctx.job.attempts ?? 1) > 1) {
        // Tái sử dụng clip có kiểm chứng danh tính nguồn (jobId + sceneId) và file trên đĩa
        const jobClip = await ctx.db.studioClip.findFirst({
          where: {
            videoId: video.id,
            sceneId: scene.id,
            jobId: ctx.job.id,
          },
          orderBy: { version: "desc" },
        })

        if (jobClip) {
          const expectedPath = clipPath(ctx.job.userId, video.id, scene.id, jobClip.version)
          let fileExists = false
          try {
            await fs.access(expectedPath)
            fileExists = true
          } catch {
            fileExists = false
          }

          if (fileExists) {
            // Clip thật sự tồn tại trên đĩa và thuộc đúng job này
            if (scene.selectedClipId !== jobClip.id || scene.needsFix) {
              await ctx.db.studioScene.update({
                where: { id: scene.id },
                data: {
                  selectedClipId: jobClip.id,
                  needsFix: false,
                },
              })
              scene.selectedClipId = jobClip.id
              scene.needsFix = false
            }
            continue
          } else {
            missingJobClipFile = true
            await ctx.log(
              `Cảnh ${scene.position + 1}: Clip ${jobClip.id} của job thiếu file trên đĩa, sẽ sinh lại.`
            )
          }
        }
      }

      if (targetSceneIds) {
        if (!targetSceneIds.includes(scene.id)) {
          continue
        }
      } else {
        const prompt = buildPromptForScene(scene, video, itemMap, prevContinuity(video.scenes, scene.position))
        const selectedClip = scene.selectedClipId ? clipMap.get(scene.selectedClipId) : null
        const isUpToDate =
          scene.selectedClipId &&
          selectedClip &&
          samePromptIgnoringContinuity(selectedClip.prompt, prompt) &&
          !scene.needsFix
        if (isUpToDate && !missingJobClipFile) {
          continue
        }
      }

      targetScenes.push(scene)
    }

    initialSkipped = video.scenes.length - targetScenes.length

    if (targetScenes.length === 0) {
      return { done: 0, needsFix: 0, skipped: video.scenes.length }
    }

    const total = targetScenes.length
    await ctx.log(`Tiến độ: 0/${total}, lỗi 0`)

    await switchAccount()

    const runClips = new Map<string, string>()

    for (const scene of targetScenes) {
      if (await ctx.cancelled()) break

      let prevClipFile: string | null = null
      if (scene.position > 0 && scene.transitionMode !== "cut") {
        const prevScene = video.scenes.find((s) => s.position === scene.position - 1)
        if (prevScene) {
          if (runClips.has(prevScene.id)) {
            prevClipFile = runClips.get(prevScene.id)!
          } else {
            const prevDbScene = await ctx.db.studioScene.findUnique({
              where: { id: prevScene.id },
              select: {
                selectedClipId: true,
                selectedClip: { select: { version: true } },
              },
            })
            if (prevDbScene?.selectedClip) {
              prevClipFile = clipPath(
                ctx.job.userId,
                video.id,
                prevScene.id,
                prevDbScene.selectedClip.version
              )
            }
          }
        }
      }

      let framePath: string | null = null
      if (prevClipFile) {
        try {
          framePath = await _extractLastFrame(prevClipFile)
        } catch (err: unknown) {
          const code =
            typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code
              ? String((err as { code?: unknown }).code)
              : err instanceof Error
                ? err.message
                : String(err)
          await ctx.log(
            `Cảnh ${scene.position + 1}: không cắt được khung cuối cảnh trước (${code}), gửi không kèm ảnh nối`
          )
          framePath = null
        }
      }

      const prompt = buildPromptForScene(scene, video, itemMap, prevContinuity(video.scenes, scene.position))

      const imgs: Array<{ file: string; name: string }> = []
      for (const charId of scene.characterIds) {
        const item = itemMap.get(charId)
        if (item?.imageAssetId) {
          imgs.push({
            file: assetPath(ctx.job.userId, item.imageAssetId),
            name: item.name,
          })
        }
      }
      if (scene.settingId) {
        const item = itemMap.get(scene.settingId)
        if (item?.imageAssetId) {
          imgs.push({
            file: assetPath(ctx.job.userId, item.imageAssetId),
            name: item.name,
          })
        }
      }

      let attempt = 1
      while (attempt <= 3) {
        if (await ctx.cancelled()) break

        let res: GenerateResult
        let sentPrompt: string
        try {
          if (attempt > 1) {
            const reloadRes = await currentSession!.reload()
            freshChat = reloadRes.freshChat
            if (freshChat) {
              sentInCurrentSession.clear()
            }
          }

          const delayMs: [number, number] =
            freshChat || attempt > 1 ? [10000, 15000] : [20000, 30000]

          const { attach, note } = imageNote(imgs, sentInCurrentSession)
          const imagesToSend = framePath ? [...attach, framePath] : attach
          const frameNote = framePath
            ? "The last attached image is the final frame of the previous scene. Start this scene seamlessly from that exact frame, keeping composition, character positions and lighting."
            : ""
          const tail = freshChat ? ` Chat name: ${video.name}.` : ""
          const fullPrompt = [prompt, note, frameNote, tail]
            .filter(Boolean)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()

          sentPrompt = fullPrompt
          res = await currentSession!.generate({
            prompt: fullPrompt,
            images: imagesToSend,
            delayMs,
            timeoutMs: clipTimeoutSec * 1000,
            chatName: freshChat ? video.name : undefined,
            onLog: (msg) => ctx.log(`Cảnh ${scene.position + 1}: ${msg}`),
          })
          for (const file of imagesToSend) {
            sentInCurrentSession.add(file)
          }
          freshChat = false
        } catch (err: unknown) {
          if (await ctx.cancelled()) {
            throw Object.assign(new Error("ATTEMPT_EXPIRED"), { code: "ATTEMPT_EXPIRED" })
          }

          const errorObj =
            typeof err === "object" && err !== null
              ? (err as { code?: string; message?: string; name?: string })
              : null
          const isDeliveryError =
            errorObj?.code === "DELIVERY_NOT_CONFIRMED" ||
            errorObj?.message === "DELIVERY_NOT_CONFIRMED"
          if (isDeliveryError) {
            await ctx.db.studioMuseAccount.update({
              where: { id: currentAccount!.id },
              data: { sessionState: "restricted" },
            })
            await ctx.log(
              `Tài khoản ${currentAccount!.name} bị hạn chế: Delivery not confirmed`
            )
            throw Object.assign(new Error("DELIVERY_NOT_CONFIRMED"), {
              code: "DELIVERY_NOT_CONFIRMED",
            })
          }

          const isExpired =
            errorObj?.code === "SESSION_EXPIRED" ||
            errorObj?.message === "SESSION_EXPIRED"
          if (isExpired) {
            await ctx.db.studioMuseAccount.update({
              where: { id: currentAccount!.id },
              data: { sessionState: "expired", checkedAt: new Date() },
            })
            failedAccountIds.add(currentAccount!.id)
            const upcoming = candidateAccounts.find(
              (a) => !failedAccountIds.has(a.id)
            )
            const nextName = upcoming ? upcoming.name : "kế tiếp"
            await ctx.log(
              `Chuyển từ ${currentAccount!.name} sang ${nextName}: hết phiên`
            )
            await switchAccount()
            attempt = 1
            continue
          }

          if (isTargetClosedError(err)) {
            throw err
          }

          await ctx.log(
            `Cảnh ${scene.position + 1} (lần ${attempt} lỗi): ${errorObj?.message ?? String(err)}`
          )
          if (attempt === 3) {
            await ctx.db.studioScene.update({
              where: { id: scene.id },
              data: { needsFix: true },
            })
            await ctx.log(
              `Cảnh ${scene.position + 1}: 3 lần không ra video, cần sửa hành động`
            )
            needsFixCount++
            await ctx.log(`Tiến độ: ${doneCount}/${total}, lỗi ${needsFixCount}`)
            break
          }
          attempt++
          continue
        }

        if (res.kind === "video") {
          // Kiểm tra cancellation / attempt expiration
          if (await ctx.cancelled?.()) {
            throw Object.assign(new Error("CANCELLED"), { code: "CANCELLED" })
          }

          const existingClips = await ctx.db.studioClip.findMany({
            where: { sceneId: scene.id },
            select: { version: true },
          })
          const maxVersion = existingClips.reduce(
            (max, c) => Math.max(max, c.version),
            0
          )
          const version = maxVersion + 1

          const targetPath = clipPath(ctx.job.userId, video.id, scene.id, version)
          await fs.mkdir(path.dirname(targetPath), { recursive: true })
          const tempPath = `${targetPath}.tmp.${executionToken ?? Date.now()}.${Date.now()}`
          await fs.writeFile(tempPath, res.bytes)

          const orientationWarning =
            (video.aspect === "16:9" && res.height > res.width) ||
            (video.aspect === "9:16" && res.width > res.height)

          try {
            await ctx.db.$transaction(async (tx) => {
              // 1. Fencing validation: kiểm tra nguyên tử attemptToken trong transaction
              await tx.$queryRaw`SELECT id FROM studio_jobs WHERE id = ${ctx.job.id} FOR UPDATE`
              const currentJob = await tx.studioJob.findUnique({
                where: { id: ctx.job.id },
                select: { executionToken: true, status: true, cancelRequested: true },
              })
              if (
                !currentJob ||
                currentJob.status !== "running" ||
                currentJob.cancelRequested ||
                (executionToken && currentJob.executionToken !== executionToken)
              ) {
                throw Object.assign(new Error("ATTEMPT_EXPIRED"), {
                  code: "ATTEMPT_EXPIRED",
                })
              }

              if (video.id) {
                const currentVideo = await tx.studioVideo.findUnique({
                  where: { id: video.id },
                  select: { executionToken: true },
                })
                if (
                  currentVideo &&
                  executionToken &&
                  currentVideo.executionToken &&
                  currentVideo.executionToken !== executionToken
                ) {
                  throw Object.assign(new Error("ATTEMPT_EXPIRED"), {
                    code: "ATTEMPT_EXPIRED",
                  })
                }
              }

              const createdClip = await tx.studioClip.create({
                data: {
                  userId: ctx.job.userId,
                  videoId: video.id,
                  sceneId: scene.id,
                  jobId: ctx.job.id,
                  version,
                  museAccountId: currentAccount!.id,
                  prompt,
                  sentPrompt,
                  width: res.width,
                  height: res.height,
                  sizeBytes: res.bytes.length,
                  genMs: res.genMs,
                  attempts: attempt,
                  orientationWarning,
                },
              })

              await tx.studioScene.update({
                where: { id: scene.id },
                data: {
                  selectedClipId: createdClip.id,
                  needsFix: false,
                },
              })

              // Publish the file before committing the reference to it.
              await fs.rename(tempPath, targetPath)
              return createdClip
            })
          } catch (writeErr) {
            try {
              await fs.unlink(tempPath)
            } catch {}
            throw writeErr
          }

          runClips.set(scene.id, targetPath)

          await ctx.log(
            `Cảnh ${scene.position + 1}: xong sau ${Math.round(res.genMs / 1000)}s (tài khoản ${currentAccount!.name})`
          )

          for (const item of imgs) {
            sentInCurrentSession.add(item.file)
          }
          freshChat = false
          doneCount++
          await ctx.log(`Tiến độ: ${doneCount}/${total}, lỗi ${needsFixCount}`)
          break
        } else {
          // res.kind === "no_video"
          if (attempt === 3) {
            if (await ctx.cancelled()) {
              throw Object.assign(new Error("ATTEMPT_EXPIRED"), { code: "ATTEMPT_EXPIRED" })
            }
            await ctx.db.studioScene.update({
              where: { id: scene.id },
              data: { needsFix: true },
            })
            await ctx.log(
              `Cảnh ${scene.position + 1}: 3 lần không ra video, cần sửa hành động`
            )
            needsFixCount++
            await ctx.log(`Tiến độ: ${doneCount}/${total}, lỗi ${needsFixCount}`)
            break
          }
          attempt++
        }
      }
    }
  } finally {
    if (currentSession) {
      try {
        await currentSession.close()
      } catch {}
      currentSession = null
    }
    if (currentAccount) {
      try {
        await releaseProfile(
          ctx.db,
          currentAccount.id,
          ctx.job.id,
          executionToken
        )
      } catch {}
      currentAccount = null
    }

    try {
      // Chỉ cập nhật trạng thái video nếu attempt hiện tại vẫn còn hiệu lực
      const currentJob = await ctx.db.studioJob.findUnique({
        where: { id: ctx.job.id },
        select: { executionToken: true, status: true },
      })
      const isCurrentAttempt =
        currentJob &&
        currentJob.status === "running" &&
        (!executionToken || currentJob.executionToken === executionToken)

      if (isCurrentAttempt) {
        const updatedVideo = await ctx.db.studioVideo.findFirst({
          where: { id: video.id, userId: ctx.job.userId },
          include: {
            scenes: {
              orderBy: { position: "asc" },
              include: { selectedClip: true },
            },
          },
        })

        if (updatedVideo) {
          const allDone =
            updatedVideo.scenes.length > 0 &&
            updatedVideo.scenes.every((sc) => {
              if (!sc.selectedClipId || !sc.selectedClip || sc.needsFix) {
                return false
              }
              const expectedPrompt = buildPromptForScene(sc, updatedVideo, itemMap, prevContinuity(updatedVideo.scenes, sc.position))
              return samePromptIgnoringContinuity(sc.selectedClip.prompt, expectedPrompt)
            })

          const finalStatus = allDone ? "editing" : "awaiting_review"
          await ctx.db.studioVideo.updateMany({
            where: {
              id: video.id,
              ...(executionToken ? { executionToken } : {}),
            },
            data: { status: finalStatus },
          })
        }
      }
    } catch (statusErr) {
      try {
        await ctx.log(`Lỗi khi khôi phục trạng thái video: ${statusErr}`)
      } catch {}
    }
  }

  return { done: doneCount, needsFix: needsFixCount, skipped: initialSkipped }
}
