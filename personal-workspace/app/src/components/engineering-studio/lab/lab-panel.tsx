"use client";

import { useMemo } from "react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import { useLabRun } from "./use-lab-run";
import { LabControls } from "./lab-controls";
import { LabGraph } from "./lab-graph";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Terminal, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface LabPanelProps {
  manifest: LabManifest;
  locale?: Locale;
  className?: string;
}

export function LabPanel({
  manifest,
  locale = "vi",
  className,
}: LabPanelProps) {
  const {
    state,
    dispatch,
    stepMode,
    setStepMode,
    selectedNodeId,
    setSelectedNodeId,
  } = useLabRun(manifest);

  const t = dictionaries[locale].engineeringStudio;

  const filteredLogs = useMemo(() => {
    const list = selectedNodeId
      ? state.logs.filter((l) => l.nodeId === selectedNodeId)
      : state.logs;
    return list.slice(-50);
  }, [state.logs, selectedNodeId]);

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden bg-background",
        className
      )}
    >
      {/* Controls toolbar */}
      <LabControls
        state={state}
        stepMode={stepMode}
        onToggleStepMode={setStepMode}
        onDispatch={(type) => dispatch({ type })}
        locale={locale}
      />

      {/* Graph area */}
      <div className="relative flex-1 min-h-[300px] overflow-hidden">
        <LabGraph
          manifest={manifest}
          nodeStatuses={state.nodes}
          activeEdgeId={state.activeEdgeId}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
        />
      </div>

      {/* Bottom Dock / Logs */}
      <div className="flex h-44 shrink-0 flex-col border-t border-border/50 bg-slate-950/80">
        <div className="flex items-center justify-between border-b border-border/40 px-3 py-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Terminal className="size-3.5 text-cyan-400" />
            <span className="font-medium text-foreground">{t.labLogs}</span>
            <span className="rounded bg-muted px-1.5 py-0.2 text-[10px]">
              {filteredLogs.length}
            </span>
          </div>

          {selectedNodeId && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-cyan-400">
                {t.labFilterNode.replace("{nodeId}", selectedNodeId)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setSelectedNodeId(null)}
                className="h-5 px-1.5 text-[10px]"
              >
                <X className="size-3" />
                <span>{t.labClearFilter}</span>
              </Button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 font-mono text-[11px] leading-relaxed">
          {filteredLogs.length === 0 ? (
            <div className="p-2 text-muted-foreground">{t.labEmptyLogs}</div>
          ) : (
            filteredLogs.map((log) => {
              const isError = log.level === "ERROR";
              const isWarn = log.level === "WARN";

              return (
                <div
                  key={`${log.seq}-${log.at}`}
                  className={cn(
                    "flex items-start gap-2 py-0.5",
                    isError
                      ? "text-red-400"
                      : isWarn
                        ? "text-amber-400"
                        : "text-slate-300"
                  )}
                >
                  <span className="shrink-0 text-muted-foreground select-none">
                    #{log.seq}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-semibold uppercase",
                      isError
                        ? "text-red-500"
                        : isWarn
                          ? "text-amber-500"
                          : "text-slate-500"
                    )}
                  >
                    [{log.level}]
                  </span>
                  {log.nodeId && (
                    <span className="shrink-0 text-cyan-400/80">
                      @{log.nodeId}:
                    </span>
                  )}
                  <span className="break-all">{log.message}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
