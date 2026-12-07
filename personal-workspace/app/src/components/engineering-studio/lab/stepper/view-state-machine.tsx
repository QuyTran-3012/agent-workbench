"use client";

import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import type { StepperFrame } from "@/modules/engineering-studio/lab/stepper";
import type { Locale } from "@/lib/i18n";
import { dictionaries } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Zap, ArrowRight, CircleDot } from "lucide-react";

export interface ViewStateMachineProps {
  lab: StepperLab;
  frame: StepperFrame;
  locale?: Locale;
  className?: string;
}

export function ViewStateMachine({
  lab,
  frame,
  locale = "vi",
  className,
}: ViewStateMachineProps) {
  const states = lab.states ?? [];
  const transitions = lab.transitions ?? [];
  const t = dictionaries[locale].engineeringStudio.lab.stepper;

  const getToneClasses = (tone?: "ok" | "warn" | "error") => {
    switch (tone) {
      case "ok":
        return {
          base: "border-emerald-500/40 bg-emerald-950/20 text-emerald-200",
          active: "ring-2 ring-emerald-400 bg-emerald-950/50 shadow-emerald-500/20 shadow-md",
          badge: "bg-emerald-500 text-emerald-950",
        };
      case "warn":
        return {
          base: "border-amber-500/40 bg-amber-950/20 text-amber-200",
          active: "ring-2 ring-amber-400 bg-amber-950/50 shadow-amber-500/20 shadow-md",
          badge: "bg-amber-500 text-amber-950",
        };
      case "error":
        return {
          base: "border-rose-500/40 bg-rose-950/20 text-rose-200",
          active: "ring-2 ring-rose-400 bg-rose-950/50 shadow-rose-500/20 shadow-md",
          badge: "bg-rose-500 text-rose-950",
        };
      default:
        return {
          base: "border-border/60 bg-card/60 text-foreground",
          active: "ring-2 ring-cyan-400 bg-cyan-950/40 shadow-cyan-500/20 shadow-md",
          badge: "bg-cyan-500 text-cyan-950",
        };
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-4 w-full rounded-lg border border-border/70 bg-card/60 p-4",
        className
      )}
    >
      {/* Fired Event Banner */}
      <div className="flex items-center justify-between pb-2 border-b border-border/40 select-none">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t.currentState}:{" "}
          <span className="font-mono text-cyan-400 font-bold">
            {frame.currentState ?? "—"}
          </span>
        </span>
        {frame.firedEvent ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/50 border border-amber-500/40 text-amber-300 text-xs font-mono font-semibold animate-pulse">
            <Zap className="size-3.5 fill-amber-400" />
            <span>
              {t.firedEvent}: {frame.firedEvent}
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground/60 font-mono">
            (Chưa có sự kiện)
          </span>
        )}
      </div>

      {/* States boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {states.map((st) => {
          const isActive = st.id === frame.currentState;
          const styles = getToneClasses(st.tone);

          return (
            <div
              key={st.id}
              className={cn(
                "relative flex flex-col justify-between p-3.5 rounded-lg border transition-all duration-200",
                styles.base,
                isActive ? cn(styles.active, "scale-[1.02]") : "opacity-80 hover:opacity-100"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CircleDot
                    className={cn(
                      "size-4 shrink-0",
                      isActive ? "text-cyan-400" : "text-muted-foreground/60"
                    )}
                  />
                  <span className="font-semibold text-sm">{st.label}</span>
                </div>
                {isActive && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider",
                      styles.badge
                    )}
                  >
                    {t.currentState}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-mono text-muted-foreground/80 mt-2">
                id: {st.id}
              </span>
            </div>
          );
        })}
      </div>

      {/* Transitions Flow */}
      {transitions.length > 0 && (
        <div className="flex flex-col gap-2 mt-2 pt-3 border-t border-border/40">
          <span className="text-xs font-medium text-muted-foreground select-none">
            Chuyển trạng thái (Transitions):
          </span>
          <div className="flex flex-wrap gap-2">
            {transitions.map((tr, trIdx) => {
              const isFired =
                frame.firedEvent === tr.event &&
                frame.currentState === tr.to;

              return (
                <div
                  key={`tr-${trIdx}-${tr.from}-${tr.to}-${tr.event}`}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-mono transition-colors",
                    isFired
                      ? "border-amber-400 bg-amber-950/40 text-amber-200 font-bold ring-1 ring-amber-400"
                      : "border-border/40 bg-background/50 text-muted-foreground"
                  )}
                >
                  <span className="font-semibold text-foreground/90">
                    {tr.from}
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground" />
                  <span className="font-semibold text-foreground/90">
                    {tr.to}
                  </span>
                  <span className="text-[10px] px-1 rounded bg-muted/60 text-cyan-300">
                    {tr.event}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
