"use client";

import {
  AlertTriangle,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  StepForward,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { dictionaries, type Locale } from "@/lib/i18n";
import type { LabAction, LabState, RunStatus } from "@/modules/engineering-studio/lab/engine";
import { cn } from "@/lib/utils";

export interface ControlState {
  canStart: boolean;
  canNext: boolean;
  canPause: boolean;
  canResume: boolean;
  canRetry: boolean;
  canInjectFailure: boolean;
  canReset: boolean;
}

export function getControlState(
  state: LabState,
  stepMode: boolean
): ControlState {
  const isRunning = state.status === "running";
  const isPaused = state.status === "paused";
  const isFailed = state.status === "failed";
  const isIdle = state.status === "idle";

  return {
    canStart: isIdle,
    canNext: (isRunning || isPaused) && (stepMode || isPaused),
    canPause: isRunning,
    canResume: isPaused,
    canRetry: isFailed,
    canInjectFailure: (isIdle || isRunning || isPaused) && !state.failureArmed,
    canReset: !isIdle,
  };
}

export interface LabControlsProps {
  state: LabState;
  stepMode: boolean;
  onToggleStepMode: (checked: boolean) => void;
  onDispatch: (action: LabAction["type"]) => void;
  locale?: Locale;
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

export function LabControls({
  state,
  stepMode,
  onToggleStepMode,
  onDispatch,
  locale = "vi",
  className,
}: LabControlsProps) {
  const t = dictionaries[locale].engineeringStudio;
  const controls = getControlState(state, stepMode);
  const statusConfig = STATUS_BADGES[state.status];

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-background/80 p-3 backdrop-blur-sm",
        className
      )}
    >
      {/* Run status & attempt */}
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
            statusConfig.badgeClass
          )}
        >
          <span className={cn("size-1.5 rounded-full", statusConfig.dotClass)} />
          <span>{t[statusConfig.labelKey]}</span>
        </div>

        <span className="text-xs text-muted-foreground">
          {t.labAttempt} {state.attempt}
        </span>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={() => onDispatch("start")}
          disabled={!controls.canStart}
          className="h-10 bg-teal-600 hover:bg-teal-500 text-white border-transparent disabled:bg-teal-600/40 disabled:text-white/40 shadow-xs px-3.5 text-xs font-medium"
        >
          <Play className="size-4" />
          <span>{t.labStart}</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onDispatch("next")}
          disabled={!controls.canNext}
          className="h-10 border-border/80 hover:bg-muted/60 px-3.5 text-xs font-medium"
        >
          <StepForward className="size-4" />
          <span>{t.labNextStep}</span>
        </Button>

        {state.status === "paused" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onDispatch("resume")}
            disabled={!controls.canResume}
            className="h-10 border-border/80 hover:bg-muted/60 px-3.5 text-xs font-medium"
          >
            <Play className="size-4" />
            <span>{t.labResume}</span>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onDispatch("pause")}
            disabled={!controls.canPause}
            className="h-10 border-border/80 hover:bg-muted/60 px-3.5 text-xs font-medium"
          >
            <Pause className="size-4" />
            <span>{t.labPause}</span>
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onDispatch("retry")}
          disabled={!controls.canRetry}
          className="h-10 border-border/80 hover:bg-muted/60 px-3.5 text-xs font-medium"
        >
          <RotateCcw className="size-4" />
          <span>{t.labRetry}</span>
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={() => onDispatch("inject_failure")}
          disabled={!controls.canInjectFailure}
          className={cn(
            "h-10 text-white shadow-xs border-transparent px-3.5 text-xs font-medium",
            state.failureArmed
              ? "bg-red-700 hover:bg-red-600"
              : "bg-red-600 hover:bg-red-500 disabled:bg-red-600/40 disabled:text-white/40"
          )}
        >
          <AlertTriangle className="size-4" />
          <span>
            {state.failureArmed ? t.labFailureArmed : t.labInjectFailure}
          </span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onDispatch("reset")}
          disabled={!controls.canReset}
          className="h-10 border-border/80 hover:bg-muted/60 px-3.5 text-xs font-medium"
        >
          <RotateCw className="size-4" />
          <span>{t.labReset}</span>
        </Button>

        {/* Step mode toggle */}
        <div className="flex items-center gap-1.5 pl-2 border-l border-border/40">
          <Switch
            id="step-mode-switch"
            checked={stepMode}
            onCheckedChange={onToggleStepMode}
          />
          <label
            htmlFor="step-mode-switch"
            className="text-xs text-muted-foreground cursor-pointer select-none"
          >
            {t.labStepMode}
          </label>
        </div>
      </div>
    </div>
  );
}
