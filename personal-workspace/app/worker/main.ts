import { config } from "dotenv"
config({ path: ".env", quiet: true })

import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import {
  appendLog,
  claimJob,
  finishJob,
  heartbeat,
  isCancelRequested,
  requeueStale,
} from "@/modules/studio/jobs"
import { runAiCheckJob, runScriptJob } from "@/modules/studio/script-job"

export type JobContext = {
  db: PrismaClient
  job: StudioJob
  log(msg: string): Promise<void>
  cancelled(): Promise<boolean>
}

export type JobHandler = (
  ctx: JobContext
) => Promise<Record<string, unknown> | void>

export const HANDLERS: Partial<Record<string, JobHandler>> = {
  ai_script: (ctx) => runScriptJob(ctx),
  ai_check: (ctx) => runAiCheckJob(ctx),
}

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required to run the studio worker")
}

const db = createDatabaseClient(DATABASE_URL)

let shuttingDown = false
let currentJobPromise: Promise<void> | null = null
let wakeSleep: (() => void) | null = null

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout | null = null
    const onWake = () => {
      if (timer) clearTimeout(timer)
      wakeSleep = null
      resolve()
    }
    wakeSleep = onWake
    timer = setTimeout(() => {
      wakeSleep = null
      resolve()
    }, ms)
  })
}

function handleSignal(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  console.info(`[worker] Received ${signal}, graceful shutdown requested...`)
  if (wakeSleep) {
    wakeSleep()
  }
}

process.on("SIGINT", () => handleSignal("SIGINT"))
process.on("SIGTERM", () => handleSignal("SIGTERM"))

async function processJob(job: StudioJob): Promise<void> {
  const handler = HANDLERS[job.type]
  if (!handler) {
    console.warn(`[worker] No handler for job type '${job.type}' (id: ${job.id})`)
    await finishJob(db, job.id, {
      status: "failed",
      error: "UNKNOWN_TYPE",
    })
    return
  }

  const ctx: JobContext = {
    db,
    job,
    log: (msg: string) => appendLog(db, job.id, msg),
    cancelled: () => isCancelRequested(db, job.id),
  }

  // Heartbeat every 15 seconds
  const heartbeatTimer = setInterval(() => {
    heartbeat(db, job.id).catch((err) => {
      console.error(`[worker] Failed to send heartbeat for job ${job.id}:`, err)
    })
  }, 15_000)

  try {
    const result = await handler(ctx)
    // Check if job was cancelled while handler was executing
    const cancelled = await isCancelRequested(db, job.id)
    if (cancelled) {
      await finishJob(db, job.id, { status: "cancelled" })
    } else {
      await finishJob(db, job.id, {
        status: "succeeded",
        result: result ?? undefined,
      })
    }
  } catch (err: unknown) {
    const errorCode =
      err &&
      typeof err === "object" &&
      "code" in err &&
      typeof (err as { code: unknown }).code === "string"
        ? (err as { code: string }).code
        : "INTERNAL"
    await finishJob(db, job.id, {
      status: "failed",
      error: errorCode,
    })
  } finally {
    clearInterval(heartbeatTimer)
  }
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

  let lastRequeueAt = Date.now()

  while (!shuttingDown) {
    try {
      // Requeue stale every 60 seconds
      if (Date.now() - lastRequeueAt >= 60_000) {
        lastRequeueAt = Date.now()
        const recovered = await requeueStale(db)
        if (recovered > 0) {
          console.info(`[worker] Requeued/failed ${recovered} stale jobs`)
        }
      }

      const job = await claimJob(db, "main")
      if (job) {
        currentJobPromise = processJob(job)
        await currentJobPromise
        currentJobPromise = null
        continue
      }
    } catch (err) {
      console.error("[worker] Error in worker loop:", err)
    }

    if (!shuttingDown) {
      await sleep(2000)
    }
  }

  if (currentJobPromise) {
    console.info("[worker] Waiting for active job to finish...")
    await currentJobPromise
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
