"use client";

import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import type { StepperFrame } from "@/modules/engineering-studio/lab/stepper";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Layers, ListOrdered, Database, Binary, KeyRound } from "lucide-react";

export interface ViewStateProps {
  lab: StepperLab;
  frame: StepperFrame;
  locale?: Locale;
  className?: string;
}

export function ViewState({
  lab,
  frame,
  className,
}: ViewStateProps) {
  const panels = lab.panels ?? [];

  const getKindIcon = (kind: string) => {
    switch (kind) {
      case "stack":
        return <Layers className="size-3.5 text-cyan-400" />;
      case "queue":
        return <ListOrdered className="size-3.5 text-emerald-400" />;
      case "kv":
        return <Database className="size-3.5 text-amber-400" />;
      case "value":
        return <Binary className="size-3.5 text-violet-400" />;
      default:
        return <KeyRound className="size-3.5 text-muted-foreground" />;
    }
  };

  return (
    <div
      className={cn(
        "grid grid-cols-1 md:grid-cols-2 gap-3.5 w-full",
        className
      )}
    >
      {panels.map((panel, idx) => {
        const val = frame.panels[panel.id];
        // If first panel is stack and we have 3 panels (like Call Stack + Microtask + Task queues),
        // give the first panel full width (wide Call Stack) and others side by side.
        const isWide =
          panels.length >= 3 && idx === 0 && panel.kind === "stack";

        return (
          <div
            key={panel.id}
            className={cn(
              "flex flex-col rounded-lg border border-border/70 bg-card/60 p-3 shadow-xs transition-all",
              isWide && "md:col-span-2"
            )}
          >
            {/* Panel Header */}
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/40 select-none">
              <div className="flex items-center gap-1.5">
                {getKindIcon(panel.kind)}
                <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  {panel.label}
                </span>
              </div>
              <span className="text-[10px] font-mono uppercase text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                {panel.kind}
              </span>
            </div>

            {/* Panel Body */}
            <div className="flex-1 min-h-[64px] flex flex-col justify-center">
              {panel.kind === "stack" && (
                <div>
                  {Array.isArray(val) && val.length > 0 ? (
                    <div className="flex flex-col gap-1.5 font-mono text-xs">
                      {val.map((item, itemIdx) => {
                        const isTop = itemIdx === val.length - 1;
                        return (
                          <div
                            key={`${panel.id}-stack-${itemIdx}-${item}`}
                            className={cn(
                              "flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs transition-colors",
                              isTop
                                ? "border-cyan-500/40 bg-cyan-950/20 text-cyan-200 font-semibold"
                                : "border-border/50 bg-background/50 text-foreground/80"
                            )}
                          >
                            <span>{item}</span>
                            {isTop && (
                              <span className="text-[10px] uppercase font-mono text-cyan-400">
                                top
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center font-mono text-sm text-muted-foreground select-none py-2">
                      —
                    </div>
                  )}
                </div>
              )}

              {panel.kind === "queue" && (
                <div>
                  {Array.isArray(val) && val.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                      {val.map((item, itemIdx) => (
                        <div
                          key={`${panel.id}-q-${itemIdx}-${item}`}
                          className="flex items-center gap-1"
                        >
                          <span className="px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-950/20 text-emerald-200 font-medium">
                            {item}
                          </span>
                          {itemIdx < val.length - 1 && (
                            <span className="text-muted-foreground text-xs select-none">
                              →
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center font-mono text-sm text-muted-foreground select-none py-2">
                      —
                    </div>
                  )}
                </div>
              )}

              {panel.kind === "list" && (
                <div>
                  {Array.isArray(val) && val.length > 0 ? (
                    <div className="flex flex-col gap-1 font-mono text-xs">
                      {val.map((item, itemIdx) => (
                        <div
                          key={`${panel.id}-list-${itemIdx}-${item}`}
                          className="flex items-center gap-2 px-2 py-1 rounded border border-border/40 bg-background/40"
                        >
                          <span className="text-muted-foreground/60 w-4 text-right">
                            {itemIdx + 1}.
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center font-mono text-sm text-muted-foreground select-none py-2">
                      —
                    </div>
                  )}
                </div>
              )}

              {panel.kind === "kv" && (
                <div>
                  {val &&
                  typeof val === "object" &&
                  !Array.isArray(val) &&
                  Object.keys(val).length > 0 ? (
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                      {Object.entries(val).map(([k, v]) => (
                        <div
                          key={`${panel.id}-kv-${k}`}
                          className="flex items-center justify-between px-2 py-1 rounded border border-border/40 bg-background/40"
                        >
                          <span className="text-muted-foreground">{k}:</span>
                          <span className="font-semibold text-foreground">
                            {String(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center font-mono text-sm text-muted-foreground select-none py-2">
                      —
                    </div>
                  )}
                </div>
              )}

              {panel.kind === "value" && (
                <div>
                  {val && typeof val === "string" && val.length > 0 ? (
                    <div className="px-3 py-2 rounded-md border border-violet-500/30 bg-violet-950/20 text-violet-200 font-mono text-center font-semibold text-sm">
                      {val}
                    </div>
                  ) : (
                    <div className="text-center font-mono text-sm text-muted-foreground select-none py-2">
                      —
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
