"use client";

import { useMemo } from "react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import {
  formatTimeHHmmss,
  getStepTimeline,
  type StepTimelineState,
} from "./lab-derive";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
} from "lucide-react";

export interface LabStepTimelineProps {
  manifest: LabManifest;
  state: LabState;
  locale?: Locale;
  className?: string;
}

const STEP_STATE_ICONS: Record<
  StepTimelineState,
  React.ComponentType<{ className?: string }>
> = {
  done: CheckCircle2,
  running: Loader2,
  pending: Circle,
  failed: AlertCircle,
};

const STEP_STATE_STYLES: Record<
  StepTimelineState,
  {
    iconClass: string;
    textClass: string;
    bgClass: string;
    borderClass: string;
  }
> = {
  done: {
    iconClass: "text-emerald-400",
    textClass: "text-foreground",
    bgClass: "bg-emerald-950/15",
    borderClass: "border-emerald-500/20",
  },
  running: {
    iconClass: "text-cyan-400 animate-spin",
    textClass: "text-foreground font-medium",
    bgClass: "bg-cyan-950/25",
    borderClass: "border-cyan-500/30 ring-1 ring-cyan-500/20",
  },
  pending: {
    iconClass: "text-muted-foreground/40",
    textClass: "text-muted-foreground",
    bgClass: "bg-muted/15",
    borderClass: "border-transparent",
  },
  failed: {
    iconClass: "text-rose-400",
    textClass: "text-rose-400 font-medium",
    bgClass: "bg-rose-950/20",
    borderClass: "border-rose-500/30",
  },
};

export function LabStepTimeline({
  manifest,
  state,
  locale = "vi",
  className,
}: LabStepTimelineProps) {
  const t = dictionaries[locale].engineeringStudio;
  const items = useMemo(() => getStepTimeline(manifest, state), [manifest, state]);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border/60 bg-card/60 p-3 shadow-xs",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-border/40 pb-2">
        <div className="flex items-center gap-2">
          <Clock className="size-4 text-cyan-400" />
          <span className="text-xs font-semibold text-foreground tracking-tight">
            {t.labStepTimelineTitle}
          </span>
        </div>
        <span className="text-[11px] font-mono text-muted-foreground">
          {items.filter((i) => i.state === "done").length} / {items.length}
        </span>
      </div>

      <div className="flex flex-col gap-1.5" role="list">
        {items.map((item) => {
          const Icon = STEP_STATE_ICONS[item.state];
          const style = STEP_STATE_STYLES[item.state];
          const timeFormatted = formatTimeHHmmss(item.at);

          return (
            <div
              key={`step-${item.seq}-${item.nodeId}`}
              role="listitem"
              className={cn(
                "flex items-center justify-between gap-2.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                style.bgClass,
                style.borderClass
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon className={cn("size-3.5 shrink-0", style.iconClass)} />
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  #{item.seq}
                </span>
                <span className={cn("truncate", style.textClass)}>
                  {item.label}
                </span>
              </div>

              {timeFormatted && (
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  {timeFormatted}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
