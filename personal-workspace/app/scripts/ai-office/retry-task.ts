import "dotenv/config"
import { parseArgs } from "node:util"
import { prisma } from "../../src/server/db"
import { retryTaskService } from "../../src/modules/ai-office/service"

// Retries a FAILED task as the given actor: npm run ai-office:retry-task -- --key TASK-201 --actor <userId>
async function main() {
  const { values } = parseArgs({ options: { key: { type: "string" }, actor: { type: "string" } } })
  if (!values.key || !values.actor) throw new Error("--key and --actor are required")
  const task = await prisma.aiOfficeTask.findFirstOrThrow({ where: { key: values.key } })
  const { run } = await retryTaskService(task.id, task.version, values.actor, `cli-retry-${task.id}-${Date.now()}`)
  console.log(`retry started: task ${values.key} run attempt ${(run as { attempt?: number }).attempt ?? "?"}`)
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
