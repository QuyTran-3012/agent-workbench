import type { CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"

export type CrawlMonitoringState =
  | { status: "forbidden" }
  | { status: "error" }
  | {
      status: "ready"
      batches: CrawlBatchSummaryItem[]
      total: number
    }
