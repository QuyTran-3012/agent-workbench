import React from "react"
import {
  CheckCircle,
  Compass,
  FileText,
  ImageIcon,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatPromptTime } from "@/components/prompts/shared/format-date"
import {
  SourceBadge,
  StatusBadge,
} from "@/components/prompts/shared/prompt-badges"
import type { CrawlBatchDetailResult } from "@/modules/prompts/jobs/queries"
import { cn } from "@/lib/utils"

function PhaseBadge({ phase, isVi }: { phase: string; isVi: boolean }) {
  const phaseMap: Record<
    string,
    { label: string; icon: React.ElementType; color: string }
  > = {
    discovery: {
      label: isVi ? "Khám phá" : "Discovery",
      icon: Compass,
      color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
    },
    extraction: {
      label: isVi ? "Trích xuất" : "Extraction",
      icon: FileText,
      color: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    },
    normalization: {
      label: isVi ? "Chuẩn hóa" : "Normalization",
      icon: FileText,
      color: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
    },
    media: {
      label: "Media",
      icon: ImageIcon,
      color: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30",
    },
    reconciliation: {
      label: isVi ? "Đối soát" : "Reconciliation",
      icon: CheckCircle,
      color: "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30",
    },
    // Fallback aliases for legacy or custom phases
    detail: {
      label: isVi ? "Trích xuất" : "Detail",
      icon: FileText,
      color: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    },
    complete: {
      label: isVi ? "Hoàn thành" : "Complete",
      icon: CheckCircle,
      color: "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30",
    },
  }

  const conf = phaseMap[phase] ?? {
    label: phase,
    icon: Compass,
    color: "bg-muted text-muted-foreground border-border",
  }

  const Icon = conf.icon

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border",
        conf.color
      )}
    >
      <Icon className="h-3 w-3" />
      {conf.label}
    </span>
  )
}

export function JobSourceRunsTable({
  runs,
  isVi,
}: {
  runs: CrawlBatchDetailResult["sourceRuns"]
  isVi: boolean
}) {
  return (
    <Card className="border shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
          {isVi ? "Tiến độ & Giai đoạn từng nguồn" : "Source Runs & Phase Breakdown"}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-t border-b bg-muted/40 font-semibold text-muted-foreground">
                <th className="p-3">{isVi ? "Nguồn" : "Source"}</th>
                <th className="p-3">{isVi ? "Giai đoạn" : "Phase"}</th>
                <th className="p-3">{isVi ? "Trạng thái" : "Status"}</th>
                <th className="p-3">{isVi ? "Thời gian" : "Timing"}</th>
                <th className="p-3 text-right">{isVi ? "Khám phá/Xử lý" : "Disc/Proc"}</th>
                <th className="p-3 text-right">{isVi ? "Mới/Sửa" : "Created/Upd"}</th>
                <th className="p-3 text-right">{isVi ? "Media" : "Media"}</th>
                <th className="p-3 text-right">{isVi ? "Lỗi" : "Errors"}</th>
              </tr>
            </thead>
            <tbody className="divide-y text-muted-foreground">
              {runs.map((run) => (
                <tr key={run.id} className="hover:bg-muted/20 transition-colors">
                  {/* Source */}
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <SourceBadge source={run.sourceKey} />
                      <span className="font-semibold text-foreground">
                        {run.sourceDisplayName}
                      </span>
                    </div>
                    <span className="text-[10px] text-muted-foreground/80 font-mono block mt-0.5">
                      {run.id.slice(0, 8)}…
                    </span>
                  </td>

                  {/* Phase */}
                  <td className="p-3">
                    <PhaseBadge phase={run.phase} isVi={isVi} />
                  </td>

                  {/* Status */}
                  <td className="p-3">
                    <StatusBadge status={run.status} />
                  </td>

                  {/* Timing */}
                  <td className="p-3 text-[11px] space-y-0.5">
                    <div>
                      {isVi ? "Bắt đầu:" : "Start:"}{" "}
                      <span className="text-foreground font-mono">
                        {formatPromptTime(run.startedAt)}
                      </span>
                    </div>
                    {run.finishedAt && (
                      <div>
                        {isVi ? "Xong:" : "End:"}{" "}
                        <span className="text-foreground font-mono">
                          {formatPromptTime(run.finishedAt)}
                        </span>
                      </div>
                    )}
                    {run.heartbeatAt && (
                      <div className="text-[10px] text-muted-foreground">
                        HB: {formatPromptTime(run.heartbeatAt)}
                      </div>
                    )}
                  </td>

                  {/* Discovered / Processed */}
                  <td className="p-3 text-right font-medium">
                    <span className="text-foreground">
                      {run.processedCount} / {run.discoveredCount}
                    </span>
                  </td>

                  {/* Created / Updated / Unchanged */}
                  <td className="p-3 text-right">
                    <span className="text-green-600 dark:text-green-400 font-medium">
                      +{run.createdCount}
                    </span>
                    <span className="text-muted-foreground mx-1">/</span>
                    <span className="text-foreground">{run.updatedCount}</span>
                  </td>

                  {/* Media */}
                  <td className="p-3 text-right">
                    <span className="text-purple-600 dark:text-purple-400 font-medium">
                      {run.mediaReadyCount}
                    </span>
                    {run.mediaFailedCount > 0 && (
                      <span className="text-destructive text-[11px] ml-1">
                        ({run.mediaFailedCount} err)
                      </span>
                    )}
                  </td>

                  {/* Errors */}
                  <td className="p-3 text-right">
                    {run.errorCount > 0 ? (
                      <span className="font-bold text-destructive">
                        {run.errorCount}
                      </span>
                    ) : (
                      <span>0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
