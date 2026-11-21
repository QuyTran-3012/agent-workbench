import type { PrismaClient } from "@/generated/prisma/client"
import type { CliUsage } from "./adapters/usage"

/** Best-effort: a failed usage write must never fail a run. */
export async function recordUsage(db: PrismaClient, agentRunId: string, usage: CliUsage | null | undefined): Promise<void> {
  if (!usage) return
  await db.aiOfficeAgentRun
    .update({ where: { id: agentRunId }, data: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cachedTokens: usage.cachedTokens, costUsd: usage.costUsd } })
    .catch(() => undefined)
}
