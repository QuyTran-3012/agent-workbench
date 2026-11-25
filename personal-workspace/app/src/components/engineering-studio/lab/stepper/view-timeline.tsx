"use client";

import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import type { StepperFrame } from "@/modules/engineering-studio/lab/stepper";
import type { Locale } from "@/lib/i18n";
import { dictionaries } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface ViewTimelineProps {
  lab: StepperLab;
  frame: StepperFrame;
  locale?: Locale;
  className?: string;
}

export function ViewTimeline({
  lab,
  frame,
  locale = "vi",
  className,
}: ViewTimelineProps) {
  const tracks = lab.tracks ?? [];
  const bars = frame.bars;
  const t = dictionaries[locale].engineeringStudio.lab.stepper;

  const maxBarTime = Math.max(0, ...bars.map((b) => b.end));
  const budget = lab.frameBudgetMs ?? 0;
  const maxTime = Math.max(20, Math.ceil(Math.max(maxBarTime, budget) * 1.25));

  const budgetPct = budget > 0 ? (budget / maxTime) * 100 : null;

  const getToneClasses = (tone?: "ok" | "warn" | "error") => {
    switch (tone) {
      case "ok":
        return "bg-emerald-600 border-emerald-400 text-white";
      case "warn":
        return "bg-amber-600 border-amber-400 text-white";
      case "error":
        return "bg-rose-600 border-rose-400 text-white";
      default:
        return "bg-sky-600 border-sky-400 text-white";
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col w-full rounded-lg border border-border/70 bg-card/60 p-4 overflow-x-auto",
        className
      )}
    >
      <div className="min-w-[480px] flex flex-col relative">
        {/* Time Axis Header */}
        <div className="flex items-center pb-2 mb-2 border-b border-border/40 select-none">
          <div className="w-32 sm:w-40 shrink-0 text-xs font-semibold uppercase text-muted-foreground">
            Tracks
          </div>
          <div className="flex-1 relative h-6 font-mono text-[10px] text-muted-foreground/70">
            <span className="absolute left-0 top-1">0ms</span>
            <span className="absolute left-[25%] -translate-x-1/2 top-1">
              {(maxTime * 0.25).toFixed(1)}ms
            </span>
            <span className="absolute left-[50%] -translate-x-1/2 top-1">
              {(maxTime * 0.5).toFixed(1)}ms
            </span>
            <span className="absolute left-[75%] -translate-x-1/2 top-1">
              {(maxTime * 0.75).toFixed(1)}ms
            </span>
            <span className="absolute right-0 top-1">
              {maxTime.toFixed(1)}ms
            </span>

            {/* Frame Budget Indicator Marker */}
            {budgetPct !== null && (
              <div
                className="absolute top-0 bottom-0 flex flex-col items-center pointer-events-none z-20"
                style={{ left: `${budgetPct}%` }}
              >
                <span className="text-[9px] font-bold px-1 rounded bg-amber-500 text-amber-950 shadow-xs -translate-x-1/2 whitespace-nowrap">
                  {budget}ms ({t.frameBudget})
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Tracks Area */}
        <div className="flex flex-col gap-2.5 relative py-1">
          {/* Vertical frame budget line across all tracks */}
          {budgetPct !== null && (
            <div
              className="absolute top-0 bottom-0 w-px border-r-2 border-dashed border-amber-500/70 pointer-events-none z-10"
              style={{ left: `calc(${budgetPct}% + 8rem)` }} // 8rem matches the w-32 left column offset
            />
          )}

          {tracks.map((track) => {
            const trackBars = bars.filter((b) => b.track === track.id);

            return (
              <div key={track.id} className="flex items-center gap-2 w-full">
                {/* Track label */}
                <div className="w-32 sm:w-40 shrink-0 flex flex-col justify-center select-none pr-2">
                  <span className="text-xs font-semibold text-foreground truncate">
                    {track.label}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/70 truncate">
                    {track.id}
                  </span>
                </div>

                {/* Track lane */}
                <div className="flex-1 relative h-8 rounded-md bg-slate-950 border border-slate-800/80 overflow-hidden shadow-inner">
                  {/* Subtle 25% grid lines */}
                  <div className="absolute inset-0 grid grid-cols-4 pointer-events-none opacity-20">
                    <div className="border-r border-slate-600" />
                    <div className="border-r border-slate-600" />
                    <div className="border-r border-slate-600" />
                    <div />
                  </div>

                  {trackBars.map((bar, barIdx) => {
                    const leftPct = (bar.start / maxTime) * 100;
                    const widthPct = Math.max(
                      1.5,
                      ((bar.end - bar.start) / maxTime) * 100
                    );
                    const duration = (bar.end - bar.start).toFixed(1);

                    return (
                      <div
                        key={`bar-${track.id}-${bar.stepSeq}-${barIdx}`}
                        className={cn(
                          "absolute top-1 bottom-1 rounded border px-1.5 flex items-center justify-between text-[10px] font-mono font-medium shadow-xs truncate transition-all duration-200",
                          getToneClasses(bar.tone),
                          bar.isNew && "ring-2 ring-white/90 z-20 brightness-110"
                        )}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                        title={`${bar.label}: ${bar.start}ms – ${bar.end}ms (${duration}ms)`}
                      >
                        <span className="truncate">{bar.label}</span>
                        {widthPct > 12 && (
                          <span className="text-[9px] opacity-80 shrink-0 ml-1">
                            {duration}ms
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
