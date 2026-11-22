"use client";

import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import { useLabRun } from "./use-lab-run";
import { LabControls } from "./lab-controls";
import { LabGraph } from "./lab-graph";
import { LabChecklist } from "./lab-checklist";
import { LabMetrics } from "./lab-metrics";
import { LabDock } from "./lab-dock";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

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

      {/* Middle section: Graph area + Right column (Checklist & Metrics on wide screens) */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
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

        {/* Right column on wide screens: Checklist & Metrics */}
        <div className="w-full xl:w-80 shrink-0 border-t xl:border-t-0 xl:border-l border-border/50 bg-background/50 overflow-y-auto p-3.5 flex flex-col gap-3.5">
          <LabChecklist
            manifest={manifest}
            state={state}
            locale={locale}
          />
          <LabMetrics
            manifest={manifest}
            state={state}
            locale={locale}
          />
        </div>
      </div>

      {/* Collapsible bottom dock */}
      <LabDock
        manifest={manifest}
        state={state}
        selectedNodeId={selectedNodeId}
        onSelectNode={setSelectedNodeId}
        locale={locale}
      />
    </div>
  );
}
