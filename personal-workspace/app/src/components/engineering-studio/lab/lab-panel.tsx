"use client";

import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { useLabRun } from "./use-lab-run";
import { LabControls } from "./lab-controls";
import { LabGraph } from "./lab-graph";
import { LabStepTimeline } from "./lab-step-timeline";
import { LabMetrics } from "./lab-metrics";
import { StepperLab as StepperLabView } from "./stepper/stepper-lab";
import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface LabPanelProps {
  manifest: LabManifest;
  locale?: Locale;
  className?: string;
  state?: ReturnType<typeof useLabRun>["state"];
  dispatch?: ReturnType<typeof useLabRun>["dispatch"];
  stepMode?: boolean;
  setStepMode?: (mode: boolean | ((prev: boolean) => boolean)) => void;
  selectedNodeId?: string | null;
  setSelectedNodeId?: (id: string | null) => void;
}

export function LabPanel({
  manifest,
  locale = "vi",
  className,
  state,
  dispatch,
  stepMode = false,
  setStepMode = () => {},
  selectedNodeId = null,
  setSelectedNodeId = () => {},
}: LabPanelProps) {
  if (manifest.mode === "stepper") {
    return (
      <StepperLabView
        lab={manifest as unknown as StepperLab}
        locale={locale}
        className={className}
      />
    );
  }

  // If simulation mode without state (defensive fallback)
  if (!state || !dispatch) {
    return null;
  }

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

      {/* Main section: Graph area above, cards underneath */}
      <div className="flex flex-1 min-h-0 flex-col overflow-y-auto">
        {/* Graph area */}
        <div className="relative min-h-[320px] xl:min-h-[380px] flex-1 shrink-0 overflow-hidden border-b border-border/50">
          <LabGraph
            manifest={manifest}
            nodeStatuses={state.nodes}
            activeEdgeId={state.activeEdgeId}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            state={state}
            locale={locale}
          />
        </div>

        {/* Two cards side by side at xl, stacked below xl */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 p-3.5 bg-background/50 shrink-0">
          <LabStepTimeline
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
    </div>
  );
}
