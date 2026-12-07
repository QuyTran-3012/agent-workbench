"use client";

import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import type { StepperFrame } from "@/modules/engineering-studio/lab/stepper";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface ViewSequenceProps {
  lab: StepperLab;
  frame: StepperFrame;
  locale?: Locale;
  className?: string;
}

export function ViewSequence({
  lab,
  frame,
  className,
}: ViewSequenceProps) {
  const actors = lab.actors ?? [];
  const messages = frame.messages;
  const actorCount = actors.length;

  const actorIndexMap = new Map<string, number>();
  actors.forEach((a, i) => actorIndexMap.set(a.id, i));

  return (
    <div
      className={cn(
        "flex flex-col w-full rounded-lg border border-border/70 bg-card/60 p-4 overflow-x-auto",
        className
      )}
    >
      <div className="min-w-[420px] flex flex-col relative">
        {/* Actors header row */}
        <div className="grid grid-flow-col auto-cols-fr gap-2 pb-3 border-b border-border/50 text-center select-none relative z-10">
          {actors.map((actor) => (
            <div
              key={actor.id}
              className="flex flex-col items-center justify-center p-2 rounded-md bg-slate-900 border border-slate-800 shadow-xs"
            >
              <span className="text-xs font-semibold text-foreground truncate max-w-[120px]">
                {actor.label}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground/70">
                @{actor.id}
              </span>
            </div>
          ))}
        </div>

        {/* Sequence body area with lifelines and messages */}
        <div
          className="relative mt-2 min-h-[220px]"
          style={{ height: `${Math.max(220, (messages.length + 1) * 52)}px` }}
        >
          {/* Vertical lifelines */}
          {actors.map((actor, idx) => {
            const leftPct = ((idx + 0.5) / actorCount) * 100;
            return (
              <div
                key={`lifeline-${actor.id}`}
                className="absolute top-0 bottom-2 w-px border-r border-dashed border-border/60 pointer-events-none"
                style={{ left: `${leftPct}%` }}
              />
            );
          })}

          {/* Messages list */}
          {messages.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground font-mono">
              —
            </div>
          ) : (
            messages.map((msg, idx) => {
              const fromIdx = actorIndexMap.get(msg.from) ?? 0;
              const toIdx = actorIndexMap.get(msg.to) ?? 0;
              const isSelf = fromIdx === toIdx;
              const isForward = fromIdx < toIdx;

              const startCol = Math.min(fromIdx, toIdx);
              const endCol = Math.max(fromIdx, toIdx);

              const startLeftPct = ((startCol + 0.5) / actorCount) * 100;
              const endLeftPct = ((endCol + 0.5) / actorCount) * 100;
              const widthPct = Math.max(4, endLeftPct - startLeftPct);

              const styles = getKindKindStyles(msg.kind);
              const yPos = 16 + idx * 48;

              return (
                <div
                  key={`msg-${msg.stepSeq}-${idx}-${msg.from}-${msg.to}`}
                  className={cn(
                    "absolute transition-all duration-200",
                    msg.isCurrent ? "opacity-100 z-20" : "opacity-75 z-10 hover:opacity-100"
                  )}
                  style={{
                    top: `${yPos}px`,
                    left: `${isSelf ? startLeftPct : startLeftPct}%`,
                    width: isSelf ? "120px" : `${widthPct}%`,
                  }}
                >
                  {isSelf ? (
                    // Self-call loop
                    <div className="flex flex-col items-start pl-2">
                      <div
                        className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-mono border font-medium truncate max-w-[140px]",
                          styles.bg,
                          styles.text,
                          msg.isCurrent && styles.currentRing
                        )}
                      >
                        {msg.label} ⤹
                      </div>
                    </div>
                  ) : (
                    // Directed arrow from -> to
                    <div className="flex flex-col items-center w-full relative">
                      <div
                        className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-mono border font-medium truncate max-w-[95%] mb-0.5 shadow-xs",
                          styles.bg,
                          styles.text,
                          msg.isCurrent && styles.currentRing
                        )}
                      >
                        {msg.label}
                      </div>

                      {/* Line with arrow */}
                      <div className="w-full flex items-center relative h-3">
                        <div
                          className={cn(
                            "w-full border-t-2 transition-colors",
                            styles.line
                          )}
                        />
                        {/* Arrow tip */}
                        <span
                          className={cn(
                            "absolute text-xs leading-none select-none font-bold",
                            styles.text,
                            isForward ? "right-[-2px]" : "left-[-2px]"
                          )}
                        >
                          {isForward ? "▶" : "◀"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function getKindKindStyles(kind?: "request" | "response" | "error") {
  switch (kind) {
    case "request":
      return {
        line: "border-sky-400",
        text: "text-sky-300",
        bg: "bg-sky-950/70 border-sky-400/70",
        currentRing: "ring-2 ring-sky-400 shadow-sky-500/20 shadow-md",
      };
    case "response":
      return {
        line: "border-emerald-400",
        text: "text-emerald-300",
        bg: "bg-emerald-950/70 border-emerald-400/70",
        currentRing: "ring-2 ring-emerald-400 shadow-emerald-500/20 shadow-md",
      };
    case "error":
      return {
        line: "border-rose-400",
        text: "text-rose-300",
        bg: "bg-rose-950/70 border-rose-400/70",
        currentRing: "ring-2 ring-rose-400 shadow-rose-500/20 shadow-md",
      };
    default:
      return {
        line: "border-cyan-400",
        text: "text-cyan-300",
        bg: "bg-cyan-950/70 border-cyan-400/70",
        currentRing: "ring-2 ring-cyan-400 shadow-cyan-500/20 shadow-md",
      };
  }
}
