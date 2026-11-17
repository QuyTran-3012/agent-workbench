import "server-only"

import { prisma } from "@/server/db"
import {
  canAccessPromptsCatalog,
  type PromptsAccessUserInput,
} from "@/modules/prompts/access"
import {
  listCrawlBatches,
  type ListCrawlBatchesResult,
} from "@/modules/prompts/jobs/queries"
import type { CrawlMonitoringState } from "./crawl-monitoring-types"

export type CrawlMonitoringLoaderOptions = {
  checkAccess?: (user: PromptsAccessUserInput | null) => boolean
  fetchBatches?: () => Promise<ListCrawlBatchesResult>
}

/**
 * Server loader for recent crawl batches in AI Office.
 * Verifies prompts-read access server-side separately from AI Office admin access.
 * If forbidden, returns forbidden state without querying crawl data.
 */
export async function loadAiOfficeCrawlMonitoring(
  user: PromptsAccessUserInput | null,
  options?: CrawlMonitoringLoaderOptions
): Promise<CrawlMonitoringState> {
  const check = options?.checkAccess ?? canAccessPromptsCatalog
  const hasAccess = check(user)

  if (!hasAccess) {
    return { status: "forbidden" }
  }

  try {
    const result = options?.fetchBatches
      ? await options.fetchBatches()
      : await listCrawlBatches(prisma, { page: 1, pageSize: 5 })

    return {
      status: "ready",
      batches: result.items,
      total: result.total,
    }
  } catch {
    return {
      status: "error",
    }
  }
}
