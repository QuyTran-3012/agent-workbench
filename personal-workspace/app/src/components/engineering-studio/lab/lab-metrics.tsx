"use client";

import { useMemo } from "react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import { getMetrics } from "./lab-derive";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  Clock,
  Layers,
  AlertTriangle,
  RotateCcw,
  BarChart2,
} from "lucide-react";

export interface LabMetricsProps {
  manifest: LabManifest;
  state: LabState;
  locale?: Locale;
  className?: string;
}

export function LabMetrics({
  manifest,
  state,
  locale = "vi",
  className,
}: LabMetricsProps) {
  const t = dictionaries[locale].engineeringStudio;

  const metrics = useMemo(
    () => getMetrics(manifest, state),
    [manifest, state]
  );

  const durationFormatted =
    metrics.totalDurationMs >= 1000
      ? `${(metrics.totalDurationMs / 1000).toFixed(1)}s`
      : `${metrics.totalDurationMs}ms`;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border/60 bg-card/60 p-3 shadow-xs",
        className
      )}
    >
      <div className="flex items-center gap-2 border-b border-border/40 pb-2">
        <BarChart2 className="size-4 text-cyan-400" />
        <span className="text-xs font-semibold text-foreground tracking-tight">
          {t.labMetrics}
        </span>
      </div>

      {/* 4 Overview metric cards */}
      <div className="grid grid-cols-2 gap-2 font-mono">
        {/* Total Duration */}
        <div className="flex flex-col rounded-md border border-border/40 bg-muted/20 p-2">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-sans">
            <Clock className="size-3 text-cyan-400" />
            <span>{t.labMetricDuration}</span>
          </div>
          <span className="mt-1 text-sm font-semibold text-foreground">
            {durationFormatted}
          </span>
        </div>

        {/* Steps Done / Total */}
        <div className="flex flex-col rounded-md border border-border/40 bg-muted/20 p-2">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-sans">
            <Layers className="size-3 text-blue-400" />
            <span>{t.labMetricSteps}</span>
          </div>
          <span className="mt-1 text-sm font-semibold text-foreground">
            {metrics.stepsDone} / {metrics.totalSteps}
          </span>
        </div>

        {/* Failures */}
        <div
          className={cn(
            "flex flex-col rounded-md border p-2 transition-colors",
            metrics.failureCount > 0
              ? "border-red-500/30 bg-red-950/20 text-red-400"
              : "border-border/40 bg-muted/20 text-muted-foreground"
          )}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-sans">
            <AlertTriangle
              className={cn(
                "size-3",
                metrics.failureCount > 0 ? "text-red-400" : "text-muted-foreground"
              )}
            />
            <span>{t.labMetricFailures}</span>
          </div>
          <span
            className={cn(
              "mt-1 text-sm font-semibold",
              metrics.failureCount > 0 ? "text-red-400" : "text-foreground"
            )}
          >
            {metrics.failureCount}
          </span>
        </div>

        {/* Retries */}
        <div
          className={cn(
            "flex flex-col rounded-md border p-2 transition-colors",
            metrics.retryCount > 0
              ? "border-amber-500/30 bg-amber-950/20 text-amber-400"
              : "border-border/40 bg-muted/20 text-muted-foreground"
          )}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-sans">
            <RotateCcw
              className={cn(
                "size-3",
                metrics.retryCount > 0 ? "text-amber-400" : "text-muted-foreground"
              )}
            />
            <span>{t.labMetricRetries}</span>
          </div>
          <span
            className={cn(
              "mt-1 text-sm font-semibold",
              metrics.retryCount > 0 ? "text-amber-400" : "text-foreground"
            )}
          >
            {metrics.retryCount}
          </span>
        </div>
      </div>

      {/* Per-node Durations */}
      <div className="flex flex-col gap-1.5 pt-1">
        <span className="text-[11px] font-medium text-muted-foreground">
          {t.labMetricNodeDurations}
        </span>
        {metrics.nodeDurations.length === 0 ? (
          <span className="text-[11px] italic text-muted-foreground/70">
            {t.labMetricNoDurations}
          </span>
        ) : (
          <div className="flex flex-col gap-1 font-mono text-[11px]">
            {metrics.nodeDurations.map((item) => (
              <div
                key={item.nodeId}
                className="flex items-center justify-between rounded px-2 py-1 bg-muted/30"
              >
                <span className="text-foreground font-sans truncate mr-2">
                  {item.label}
                </span>
                <span className="text-cyan-400 shrink-0 font-medium">
                  {item.durationMs}ms
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
