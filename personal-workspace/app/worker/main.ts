import "dotenv/config"

import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  appendLog,
  claimJob,
  finishJob,
  heartbeat,
  isCancelRequested,
  requeueStale,
  type JobLane,
  type JobType,
} from "@/modules/studio/jobs"
import { runAiCheckJob, runScriptJob } from "@/modules/studio/script-job"
import { pythonMuse } from "@/modules/studio/muse/python-bridge"
import { runMuseCheckJob, runMuseLoginJob } from "@/modules/studio/muse/login-job"
import { cleanupOrphanMuseProfiles } from "@/modules/studio/muse/profile-cleanup"
import { runMuseClipsJob } from "@/modules/studio/muse/clips-job"
import { runDemoRenderJob } from "@/modules/studio/render-job"

export type JobContext = {
  db: PrismaClient
  job: StudioJob
  log(msg: string): Promise<void>
  cancelled(): Promise<boolean>
}

export type JobHandler = (
  ctx: JobContext
) => Promise<Record<string, unknown> | void>

export const HANDLERS: Partial<Record<JobType, JobHandler>> = {
  ai_script: (ctx) => runScriptJob(ctx),
  ai_check: (ctx) => runAiCheckJob(ctx),
  muse_login: (ctx) => runMuseLoginJob(ctx, pythonMuse),
  muse_check: (ctx) => runMuseCheckJob(ctx, pythonMuse),
  muse_clips: (ctx) => runMuseClipsJob(ctx, pythonMuse),
  muse_demo_render: (ctx) => runDemoRenderJob(ctx),
}

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required to run the studio worker")
}

const db = createDatabaseClient(DATABASE_URL)

let shuttingDown = false
const activeJobs: Record<JobLane, Promise<void> | null> = {
  main: null,
  login: null,
  render: null,
}
const sleepWakeCallbacks = new Set<() => void>()

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout | null = null
    const onWake = () => {
      if (timer) clearTimeout(timer)
      sleepWakeCallbacks.delete(onWake)
      resolve()
    }
    sleepWakeCallbacks.add(onWake)
    timer = setTimeout(() => {
      sleepWakeCallbacks.delete(onWake)
      resolve()
    }, ms)
  })
}

function handleSignal(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  console.info(`[worker] Received ${signal}, graceful shutdown requested...`)
  for (const wake of sleepWakeCallbacks) {
    wake()
  }
}

process.on("SIGINT", () => handleSignal("SIGINT"))
process.on("SIGTERM", () => handleSignal("SIGTERM"))

async function syncDemoRenderStatus(
  db: PrismaClient,
  job: StudioJob,
  status: "succeeded" | "failed" | "cancelled",
  error?: string | null
): Promise<void> {
  if (job.type !== "muse_demo_render") return
  const payload =
    job.payload && typeof job.payload === "object"
      ? (job.payload as { demoRenderId?: unknown })
      : null
  const demoRenderId =
    payload && typeof payload.demoRenderId === "string"
      ? payload.demoRenderId
      : null
  if (!demoRenderId) return

  try {
    const demo = await db.studioDemoRender.findUnique({
      where: { id: demoRenderId },
      select: { status: true },
    })
    if (!demo) return

    if (status === "failed" && demo.status !== "failed") {
      await db.studioDemoRender.update({
        where: { id: demoRenderId },
        data: {
          status: "failed",
          error: error ?? "Render failed",
          finishedAt: new Date(),
        },
      })
    } else if (status === "cancelled" && demo.status !== "cancelled") {
      await db.studioDemoRender.update({
        where: { id: demoRenderId },
        data: {
          status: "cancelled",
          error: "Cancelled by user",
          finishedAt: new Date(),
        },
      })
    }
  } catch {
    // ignore sync errors
  }
}

async function processJob(job: StudioJob): Promise<void> {
  const handler = HANDLERS[job.type as JobType]
  if (!handler) {
    console.warn(`[worker] No handler for job type '${job.type}' (id: ${job.id})`)
    await finishJob(db, job.id, {
      status: "failed",
      error: "UNKNOWN_TYPE",
    })
    if (job.type === "muse_demo_render") {
      await syncDemoRenderStatus(db, job, "failed", "UNKNOWN_TYPE")
    }
    return
  }

  const ctx: JobContext = {
    db,
    job,
    log: (msg: string) => appendLog(db, job.id, msg),
    cancelled: async () =>
      shuttingDown || (await isCancelRequested(db, job.id)),
  }

  // Heartbeat every 15 seconds
  const heartbeatTimer = setInterval(() => {
    heartbeat(db, job.id).catch((err) => {
      console.error(`[worker] Failed to send heartbeat for job ${job.id}:`, err)
    })
  }, 15_000)

  try {
    const result = await handler(ctx)

    // Check if the handler already transitioned the job to a terminal status
    const current = await db.studioJob.findUnique({
      where: { id: job.id },
      select: { status: true, error: true },
    })

    if (
      current &&
      (current.status === "succeeded" ||
        current.status === "failed" ||
        current.status === "cancelled")
    ) {
      if (job.type === "muse_demo_render") {
        await syncDemoRenderStatus(
          db,
          job,
          current.status as "succeeded" | "failed" | "cancelled",
          current.error
        )
      }
      return
    }

    // Check if handler returned a failure outcome
    if (
      result &&
      typeof result === "object" &&
      (result as { failed?: unknown }).failed === true
    ) {
      const errCode =
        typeof (result as { error?: unknown }).error === "string"
          ? (result as { error: string }).error
          : "FAILED"
      await finishJob(db, job.id, { status: "failed", error: errCode })
      if (job.type === "muse_demo_render") {
        await syncDemoRenderStatus(db, job, "failed", errCode)
      }
      return
    }

    // Check if job was cancelled or worker began shutting down while handler was executing
    const cancelled =
      shuttingDown ||
      (Boolean(result) &&
        (result as { cancelled?: unknown }).cancelled === true) ||
      (await isCancelRequested(db, job.id))
    if (cancelled) {
      await finishJob(db, job.id, { status: "cancelled" })
      if (job.type === "muse_demo_render") {
        await syncDemoRenderStatus(db, job, "cancelled")
      }
    } else {
      await finishJob(db, job.id, {
        status: "succeeded",
        result: result ?? undefined,
      })
      if (job.type === "muse_demo_render") {
        await syncDemoRenderStatus(db, job, "succeeded")
      }
    }
  } catch (err: unknown) {
    const errorCode =
      err &&
      typeof err === "object" &&
      "code" in err &&
      typeof (err as { code: unknown }).code === "string"
        ? (err as { code: string }).code
        : (err instanceof Error ? err.message : "INTERNAL")
    await finishJob(db, job.id, {
      status: "failed",
      error: errorCode,
    })
    if (job.type === "muse_demo_render") {
      await syncDemoRenderStatus(db, job, "failed", errorCode)
    }
  } finally {
    clearInterval(heartbeatTimer)
  }
}

export async function runLane(lane: JobLane): Promise<void> {
  console.info(`[worker] Lane '${lane}' worker started`)

  while (!shuttingDown) {
    try {
      const job = await claimJob(db, lane)
      if (job) {
        const jobPromise = processJob(job)
        activeJobs[lane] = jobPromise
        try {
          await jobPromise
        } finally {
          activeJobs[lane] = null
        }
        continue
      }
    } catch (err) {
      console.error(`[worker] Error in worker loop (${lane}):`, err)
    }

    if (!shuttingDown) {
      await sleep(2000)
    }
  }

  console.info(`[worker] Lane '${lane}' worker stopped`)
}

export async function main() {
  console.info("[worker] Studio main worker started")

  // Requeue stale jobs at startup
  try {
    const recovered = await requeueStale(db)
    if (recovered > 0) {
      console.info(`[worker] Startup: requeued/failed ${recovered} stale jobs`)
    }
  } catch (err) {
    console.error("[worker] Error checking stale jobs on startup:", err)
  }

  // Clean up orphan Muse profile directories left behind by failed fs.rm
  try {
    await cleanupOrphanMuseProfiles(db, {
      log: (msg) => console.info(msg),
      warn: (msg, err) => console.warn(msg, err),
    })
  } catch (err) {
    console.error(
      "[worker] Error cleaning up orphan muse profiles on startup:",
      err
    )
  }

  // Periodic requeue every 60 seconds independent of lane activity
  const requeueTimer = setInterval(async () => {
    if (shuttingDown) return
    try {
      const recovered = await requeueStale(db)
      if (recovered > 0) {
        console.info(`[worker] Periodic: requeued/failed ${recovered} stale jobs`)
      }
    } catch (err) {
      console.error("[worker] Error checking stale jobs periodically:", err)
    }
  }, 60_000)

  try {
    await Promise.all([runLane("main"), runLane("login"), runLane("render")])
  } finally {
    clearInterval(requeueTimer)
  }

  const pending = [activeJobs.main, activeJobs.login, activeJobs.render].filter(
    (p): p is Promise<void> => p !== null
  )
  if (pending.length > 0) {
    console.info(
      `[worker] Waiting for ${pending.length} active job(s) to finish...`
    )
    await Promise.all(pending)
  }

  console.info("[worker] Disconnecting database...")
  await db.$disconnect()
  console.info("[worker] Graceful shutdown complete")
  process.exit(0)
}

// Run main if executed directly
if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("main.ts")
) {
  main().catch((err) => {
    console.error("[worker] Fatal worker crash:", err)
    process.exit(1)
  })
}
