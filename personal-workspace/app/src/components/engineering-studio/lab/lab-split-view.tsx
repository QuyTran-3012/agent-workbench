"use client";

import { useState } from "react";
import { BookOpen, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LabPanel } from "./lab-panel";
import { LabDock } from "./lab-dock";
import { StepperLab as StepperLabView } from "./stepper/stepper-lab";
import { useLabRun } from "./use-lab-run";
import type {
  LabManifest,
  SimulationLab,
  StepperLab,
} from "@/modules/engineering-studio/lab/manifest";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface LabSplitViewProps {
  manifest: LabManifest;
  locale?: Locale;
  children: React.ReactNode;
}

function SimulationSplitView({
  manifest,
  locale = "vi",
  children,
}: {
  manifest: SimulationLab;
  locale?: Locale;
  children: React.ReactNode;
}) {
  const [mobileTab, setMobileTab] = useState<"reader" | "lab">("reader");
  const t = dictionaries[locale].engineeringStudio;

  const {
    state,
    dispatch,
    stepMode,
    setStepMode,
    selectedNodeId,
    setSelectedNodeId,
  } = useLabRun(manifest);

  return (
    <div className="flex flex-1 flex-col overflow-hidden h-full">
      {/* Mobile-only toggle bar */}
      <div className="flex items-center justify-between border-b border-border/50 bg-background/95 px-4 py-2 lg:hidden">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mobileTab === "reader" ? "default" : "outline"}
            onClick={() => setMobileTab("reader")}
            className="text-xs h-7 gap-1.5"
          >
            <BookOpen className="size-3.5" />
            <span>{t.tabContent}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mobileTab === "lab" ? "default" : "outline"}
            onClick={() => setMobileTab("lab")}
            className="text-xs h-7 gap-1.5"
          >
            <FlaskConical className="size-3.5" />
            <span>{t.labTitle}</span>
          </Button>
        </div>
      </div>

      {/* Main split: on lg, 45% reader and 55% lab; on mobile, toggle based on mobileTab */}
      <div className="flex flex-1 flex-col lg:flex-row overflow-hidden min-h-0">
        <div
          className={`flex-1 lg:w-[45%] lg:flex-initial overflow-y-auto lg:border-r border-border/50 ${
            mobileTab === "reader" ? "flex flex-col" : "hidden lg:flex lg:flex-col"
          }`}
        >
          {children}
        </div>
        <div
          className={`flex-1 lg:w-[55%] lg:flex-initial overflow-hidden ${
            mobileTab === "lab" ? "flex flex-col" : "hidden lg:flex lg:flex-col"
          }`}
        >
          <LabPanel
            manifest={manifest}
            locale={locale}
            state={state}
            dispatch={dispatch}
            stepMode={stepMode}
            setStepMode={setStepMode}
            selectedNodeId={selectedNodeId}
            setSelectedNodeId={setSelectedNodeId}
          />
        </div>
      </div>

      {/* Dock below two columns: spans full width at lg; on mobile, shows only when mobileTab === 'lab' */}
      <div
        className={cn(
          "w-full shrink-0",
          mobileTab === "lab" ? "block" : "hidden lg:block"
        )}
      >
        <LabDock
          manifest={manifest}
          state={state}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          locale={locale}
        />
      </div>
    </div>
  );
}

function StepperSplitView({
  manifest,
  locale = "vi",
  children,
}: {
  manifest: StepperLab;
  locale?: Locale;
  children: React.ReactNode;
}) {
  const [mobileTab, setMobileTab] = useState<"reader" | "lab">("reader");
  const t = dictionaries[locale].engineeringStudio;

  return (
    <div className="flex flex-1 flex-col overflow-hidden h-full">
      {/* Mobile-only toggle bar */}
      <div className="flex items-center justify-between border-b border-border/50 bg-background/95 px-4 py-2 lg:hidden">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={mobileTab === "reader" ? "default" : "outline"}
            onClick={() => setMobileTab("reader")}
            className="text-xs h-7 gap-1.5"
          >
            <BookOpen className="size-3.5" />
            <span>{t.tabContent}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mobileTab === "lab" ? "default" : "outline"}
            onClick={() => setMobileTab("lab")}
            className="text-xs h-7 gap-1.5"
          >
            <FlaskConical className="size-3.5" />
            <span>{t.labTitle}</span>
          </Button>
        </div>
      </div>

      {/* Main split: on lg, 45% reader and 55% lab; on mobile, toggle based on mobileTab */}
      <div className="flex flex-1 flex-col lg:flex-row overflow-hidden min-h-0">
        <div
          className={`flex-1 lg:w-[45%] lg:flex-initial overflow-y-auto lg:border-r border-border/50 ${
            mobileTab === "reader" ? "flex flex-col" : "hidden lg:flex lg:flex-col"
          }`}
        >
          {children}
        </div>
        <div
          className={`flex-1 lg:w-[55%] lg:flex-initial overflow-hidden ${
            mobileTab === "lab" ? "flex flex-col" : "hidden lg:flex lg:flex-col"
          }`}
        >
          <StepperLabView lab={manifest} locale={locale} />
        </div>
      </div>
    </div>
  );
}

export function LabSplitView({
  manifest,
  locale = "vi",
  children,
}: LabSplitViewProps) {
  if (manifest.mode === "stepper") {
    return (
      <StepperSplitView
        manifest={manifest as unknown as StepperLab}
        locale={locale}
      >
        {children}
      </StepperSplitView>
    );
  }

  return (
    <SimulationSplitView
      manifest={manifest as SimulationLab}
      locale={locale}
    >
      {children}
    </SimulationSplitView>
  );
}
