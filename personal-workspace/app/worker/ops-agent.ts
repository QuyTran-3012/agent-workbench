import "dotenv/config"

import { buildChildEnv } from "@/modules/runtime-ops/commands"
import { createOpsAgent } from "@/modules/runtime-ops/agent-loop"
import { runExec } from "@/modules/runtime-ops/exec"
import { expireStaleCommands } from "@/modules/runtime-ops/repository"
import { prisma } from "@/server/db"

const agent = createOpsAgent({
  exec: runExec,
  cwd: process.cwd(),
  env: buildChildEnv(process.env),
  db: prisma,
  log: (msg) => console.info(msg),
})

console.info("[ops-agent] started")

let stopping = false
let isRefreshing = false
let isProcessing = false
let isHousekeeping = false
let isExpiring = false

// Initial housekeeping on start
void (async () => {
  try {
    await agent.housekeeping()
  } catch (err) {
    console.error("[ops-agent] initial housekeeping error:", err)
  }
})()

// Initial status refresh on start
void (async () => {
  try {
    await agent.refreshStatus()
  } catch (err) {
    console.error("[ops-agent] initial refreshStatus error:", err)
  }
})()

// Refresh status loop every 5 s
const refreshTimer = setInterval(() => {
  if (stopping || isRefreshing) return
  isRefreshing = true
  agent
    .refreshStatus()
    .catch((err) => {
      console.error("[ops-agent] refreshStatus error:", err)
    })
    .finally(() => {
      isRefreshing = false
    })
}, 5000)

// Command loop every 1 s that drains until processNextCommand returns false
const commandTimer = setInterval(() => {
  if (stopping || isProcessing) return
  isProcessing = true
  ;(async () => {
    try {
      while (!stopping) {
        const processed = await agent.processNextCommand()
        if (!processed) break
      }
    } catch (err) {
      console.error("[ops-agent] command loop error:", err)
    } finally {
      isProcessing = false
    }
  })()
}, 1000)

// Housekeeping every hour
const housekeepingTimer = setInterval(() => {
  if (stopping || isHousekeeping) return
  isHousekeeping = true
  agent
    .housekeeping()
    .catch((err) => {
      console.error("[ops-agent] housekeeping error:", err)
    })
    .finally(() => {
      isHousekeeping = false
    })
}, 3600_000)

// Expire stale commands every 10 s
const expireTimer = setInterval(() => {
  if (stopping || isExpiring) return
  isExpiring = true
  expireStaleCommands(new Date(), prisma)
    .catch((err) => {
      console.error("[ops-agent] expireStaleCommands error:", err)
    })
    .finally(() => {
      isExpiring = false
    })
}, 10_000)

const shutdown = async (signal: string) => {
  if (stopping) return
  stopping = true

  console.info(`[ops-agent] received ${signal}, shutting down...`)
  clearInterval(refreshTimer)
  clearInterval(commandTimer)
  clearInterval(housekeepingTimer)
  clearInterval(expireTimer)

  const deadline = Date.now() + 30_000
  while (isProcessing && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200))
  }

  await prisma.$disconnect()
  console.info("[ops-agent] stopped")
  process.exit(0)
}

process.on("SIGINT", () => void shutdown("SIGINT"))
process.on("SIGTERM", () => void shutdown("SIGTERM"))
