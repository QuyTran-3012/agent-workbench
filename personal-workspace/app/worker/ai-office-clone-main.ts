import "dotenv/config"

import { createDatabaseClient } from "@/server/db"
import { getBossManager } from "@/server/job-queue/client"
import { registerAiOfficeCloneQueues } from "@/server/job-queue/registry"
import { startAiOfficeCloneWorker } from "@/modules/ai-office-clone/worker"

const isEnabled = process.env.AI_OFFICE_CLONE_WORKER_ENABLED === "1"

if (!isEnabled) {
  console.info(
    "[ai-office-clone:worker] Worker is disabled by default. Set AI_OFFICE_CLONE_WORKER_ENABLED=1 to enable."
  )
  process.exit(0)
}

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required to run the ai-office-clone worker")
}

const db = createDatabaseClient(DATABASE_URL)

async function main() {
  console.info("[ai-office-clone:worker] Starting AI Office Clone worker (fake adapter)...")

  const boss = await getBossManager({
    connectionString: DATABASE_URL,
    schema: "pgboss",
  }).start()

  await registerAiOfficeCloneQueues(boss)

  const worker = await startAiOfficeCloneWorker({
    db,
    boss,
  })

  let shuttingDown = false
  const shutdown = async (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(`[ai-office-clone:worker] Received ${signal}, shutting down gracefully...`)
    await worker.stop()
    await boss.stop()
    await db.$disconnect()
    console.info("[ai-office-clone:worker] Worker stopped.")
    process.exit(0)
  }

  process.on("SIGINT", () => void shutdown("SIGINT"))
  process.on("SIGTERM", () => void shutdown("SIGTERM"))

  console.info("[ai-office-clone:worker] Worker running and listening for jobs.")
}

main().catch((err) => {
  console.error("[ai-office-clone:worker] Fatal error:", err)
  process.exit(1)
})
