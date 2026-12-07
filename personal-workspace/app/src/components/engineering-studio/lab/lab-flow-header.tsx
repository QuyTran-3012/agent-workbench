"use client";

import { useMemo } from "react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState, RunStatus } from "@/modules/engineering-studio/lab/engine";
import { getMetrics } from "./lab-derive";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Maximize2, Minimize2, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface LabFlowHeaderProps {
  manifest: LabManifest;
  state?: LabState;
  locale?: Locale;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  className?: string;
}

const STATUS_BADGES: Record<
  RunStatus,
  {
    labelKey:
      | "labStatusIdle"
      | "labStatusRunning"
      | "labStatusPaused"
      | "labStatusCompleted"
      | "labStatusFailed";
    badgeClass: string;
    dotClass: string;
  }
> = {
  idle: {
    labelKey: "labStatusIdle",
    badgeClass: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    dotClass: "bg-slate-400",
  },
  running: {
    labelKey: "labStatusRunning",
    badgeClass: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
    dotClass: "bg-cyan-400 animate-pulse",
  },
  paused: {
    labelKey: "labStatusPaused",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  completed: {
    labelKey: "labStatusCompleted",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  failed: {
    labelKey: "labStatusFailed",
    badgeClass: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    dotClass: "bg-rose-400",
  },
};

export function LabFlowHeader({
  manifest,
  state,
  locale = "vi",
  isExpanded = false,
  onToggleExpand,
  className,
}: LabFlowHeaderProps) {
  const t = dictionaries[locale].engineeringStudio;

  const metrics = useMemo(() => {
    if (!state) {
      return { stepsDone: 0, totalSteps: manifest.steps.length };
    }
    return getMetrics(manifest, state);
  }, [manifest, state]);

  const runStatus: RunStatus = state?.status ?? "idle";
  const statusConfig = STATUS_BADGES[runStatus];

  const stepText = t.labFlowStepProgress
    .replace("{step}", String(metrics.stepsDone))
    .replace("{total}", String(metrics.totalSteps));

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-border/50 bg-background/90 px-3 py-2 text-xs backdrop-blur-xs select-none",
        className
      )}
    >
      {/* Title & Manifest */}
      <div className="flex items-center gap-2 min-w-0">
        <Workflow className="size-4 shrink-0 text-cyan-400" />
        <span className="font-semibold text-foreground shrink-0">
          Execution Flow
        </span>
        <span className="text-muted-foreground/50">·</span>
        <span className="truncate text-muted-foreground">
          {manifest.title}
        </span>
      </div>

      {/* Status badge, Step counter & Expand button */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
            statusConfig.badgeClass
          )}
        >
          <span className={cn("size-1.5 rounded-full", statusConfig.dotClass)} />
          <span>{t[statusConfig.labelKey]}</span>
        </div>

        <span className="font-mono text-[11px] text-muted-foreground">
          {stepText}
        </span>

        {onToggleExpand && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleExpand}
            aria-label={isExpanded ? t.labFlowClose : t.labFlowExpand}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            {isExpanded ? (
              <Minimize2 className="size-3.5" />
            ) : (
              <Maximize2 className="size-3.5" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
