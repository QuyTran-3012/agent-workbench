"use client";

import { useMemo, useState } from "react";
import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import { useStepper } from "./use-stepper";
import { ViewState } from "./view-state";
import { ViewSequence } from "./view-sequence";
import { ViewStateMachine } from "./view-state-machine";
import { ViewTimeline } from "./view-timeline";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Code2,
  Terminal,
  HelpCircle,
  CheckCircle2,
  XCircle,
  Info,
  Layers,
  FastForward,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface StepperLabProps {
  lab: StepperLab;
  locale?: Locale;
  className?: string;
}

export function StepperLab({
  lab,
  locale = "vi",
  className,
}: StepperLabProps) {
  const t = dictionaries[locale].engineeringStudio.lab.stepper;
  const [activeTab, setActiveTab] = useState<"visual" | "code">("visual");

  const {
    index,
    totalSteps,
    isFirst,
    isLast,
    isRevealed,
    frame,
    predictState,
    next,
    prev,
    reset,
    answerPredict,
    skipPredict,
  } = useStepper(lab);

  const currentStep = lab.steps[index];
  const predict = currentStep.predict;

  // Code listing lines and highlight
  const codeLines = useMemo(() => {
    if (!lab.code?.source) return [];
    return lab.code.source.split("\n");
  }, [lab.code]);

  const highlightSet = useMemo(
    () => new Set<number>(frame.highlightLines),
    [frame.highlightLines]
  );

  const stepProgressText = t.stepProgress
    .replace("{current}", String(index + 1))
    .replace("{total}", String(totalSteps));

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden bg-background",
        className
      )}
    >
      {/* 1. Header Toolbar */}
      <div className="flex items-center justify-between border-b border-border/50 bg-background/95 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-sm truncate text-foreground">
            {lab.title}
          </span>
          <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground/80">
            {stepProgressText}
          </span>
        </div>

        {/* Code tab toggle if code panel is available */}
        {lab.code && (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant={activeTab === "visual" ? "default" : "outline"}
              onClick={() => setActiveTab("visual")}
              className="h-7 text-xs gap-1 px-2.5"
            >
              <Layers className="size-3.5" />
              <span className="hidden sm:inline">Visual</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "code" ? "default" : "outline"}
              onClick={() => setActiveTab("code")}
              className="h-7 text-xs gap-1 px-2.5"
            >
              <Code2 className="size-3.5" />
              <span className="hidden sm:inline">{t.codeTitle}</span>
            </Button>
          </div>
        )}
      </div>

      {/* 2. Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col gap-3.5 min-h-0">
        {/* Predict Question Card (shown before step's result when configured) */}
        {predict && (
          <div
            className={cn(
              "rounded-lg border p-3.5 shadow-sm transition-all",
              !isRevealed
                ? "border-amber-500/50 bg-amber-950/20 text-foreground"
                : predictState?.skipped
                  ? "border-muted bg-muted/30 text-muted-foreground"
                  : predictState?.choiceIndex === predict.answer
                    ? "border-emerald-500/50 bg-emerald-950/20 text-foreground"
                    : "border-rose-500/50 bg-rose-950/20 text-foreground"
            )}
          >
            <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-border/30">
              <div className="flex items-center gap-2">
                <HelpCircle className="size-4 text-amber-400 shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {t.predictTitle}
                </span>
              </div>
              {isRevealed && (
                <div className="flex items-center gap-1 text-xs font-medium">
                  {predictState?.skipped ? (
                    <span className="text-muted-foreground">{t.skip}</span>
                  ) : predictState?.choiceIndex === predict.answer ? (
                    <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                      <CheckCircle2 className="size-3.5" /> {t.correct}
                    </span>
                  ) : (
                    <span className="text-rose-400 flex items-center gap-1 font-semibold">
                      <XCircle className="size-3.5" /> {t.incorrect}
                    </span>
                  )}
                </div>
              )}
            </div>

            <p className="text-xs sm:text-sm font-medium mb-3">
              {predict.question}
            </p>

            {/* Choices list */}
            {!isRevealed ? (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {predict.choices.map((choice, cIdx) => (
                    <button
                      key={`predict-choice-${cIdx}`}
                      type="button"
                      onClick={() => answerPredict(cIdx)}
                      className="flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-background/80 hover:bg-slate-900/60 hover:border-amber-400/60 text-left text-xs font-medium transition-colors"
                    >
                      <span className="w-5 h-5 rounded-full bg-muted flex items-center justify-center font-mono text-[10px] shrink-0 font-semibold">
                        {String.fromCharCode(65 + cIdx)}
                      </span>
                      <span className="flex-1">{choice}</span>
                    </button>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={skipPredict}
                    className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                  >
                    <FastForward className="size-3" />
                    <span>{t.skip}</span>
                  </Button>
                </div>
              </div>
            ) : (
              /* Revealed explanation */
              <div className="flex flex-col gap-2 pt-1 font-sans text-xs">
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  {!predictState?.skipped && (
                    <span>
                      {t.yourAnswer}:{" "}
                      <strong className="text-foreground">
                        {predict.choices[predictState?.choiceIndex ?? 0]}
                      </strong>
                    </span>
                  )}
                  {predictState?.choiceIndex !== predict.answer && (
                    <span className="text-emerald-400 font-semibold">
                      (Đáp án đúng: {predict.choices[predict.answer]})
                    </span>
                  )}
                </div>
                <div className="rounded bg-background/60 p-2.5 border border-border/40 text-foreground/90 leading-relaxed text-xs">
                  <strong className="text-muted-foreground mr-1.5">
                    {t.explanation}:
                  </strong>
                  {predict.explanation}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Visual View OR Code View */}
        {activeTab === "visual" ? (
          <div className="flex flex-col gap-3.5">
            {lab.view === "state" && (
              <ViewState lab={lab} frame={frame} locale={locale} />
            )}
            {lab.view === "sequence" && (
              <ViewSequence lab={lab} frame={frame} locale={locale} />
            )}
            {lab.view === "state-machine" && (
              <ViewStateMachine lab={lab} frame={frame} locale={locale} />
            )}
            {lab.view === "timeline" && (
              <ViewTimeline lab={lab} frame={frame} locale={locale} />
            )}
          </div>
        ) : (
          /* Code View Listing */
          <div className="rounded-lg border border-border/70 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed overflow-x-auto">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/30 text-[10px] text-muted-foreground select-none">
              <span className="font-semibold uppercase text-cyan-400">
                {lab.code?.language}
              </span>
              <span>Step #{frame.currentStepSeq}</span>
            </div>
            <div className="flex flex-col">
              {codeLines.map((line, idx) => {
                const lineNum = idx + 1;
                const isHighlighted = highlightSet.has(lineNum);
                return (
                  <div
                    key={`code-line-${lineNum}`}
                    className={cn(
                      "flex items-start px-2 py-0.5 rounded transition-colors",
                      isHighlighted
                        ? "bg-cyan-500/15 text-cyan-200 font-semibold border-l-2 border-cyan-400"
                        : "text-slate-300 border-l-2 border-transparent hover:bg-slate-900/40"
                    )}
                  >
                    <span className="w-8 shrink-0 text-right pr-3 select-none text-muted-foreground/40 font-mono text-[10px]">
                      {lineNum}
                    </span>
                    <pre className="flex-1 overflow-x-auto font-mono text-[11px] whitespace-pre">
                      {line || " "}
                    </pre>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Dark Cumulative Console Box (stays dark in both themes) */}
        <div className="flex flex-col rounded-lg border border-slate-800 bg-slate-950 p-3 shadow-md">
          <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-slate-800 select-none">
            <Terminal className="size-3.5 text-emerald-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              {t.consoleTitle}
            </span>
            <span className="text-[10px] font-mono text-slate-500 ml-auto">
              {frame.consoleLines.length} lines
            </span>
          </div>

          <div className="flex flex-col gap-1 font-mono text-xs min-h-[48px] max-h-[160px] overflow-y-auto">
            {frame.consoleLines.length === 0 ? (
              <div className="text-slate-600 text-center py-2 select-none">
                {t.emptyPanel}
              </div>
            ) : (
              frame.consoleLines.map((line) => (
                <div
                  key={`console-line-${line.seq}-${line.stepSeq}`}
                  className={cn(
                    "flex items-start gap-2 px-1.5 py-0.5 rounded transition-colors",
                    line.isNew
                      ? "text-emerald-400 font-semibold bg-emerald-950/40"
                      : "text-slate-300"
                  )}
                >
                  <span className="text-slate-600 select-none w-5 text-right shrink-0">
                    {line.seq}.
                  </span>
                  <span className="whitespace-pre-wrap break-all">
                    {line.text}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 4. Step Note Card */}
        <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-card/60 p-3 text-xs leading-relaxed">
          <Info className="size-4 text-cyan-400 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold text-foreground/80 text-[11px] uppercase tracking-wider">
              {t.stepNote}
            </span>
            <p className="text-foreground/90">{currentStep.note}</p>
          </div>
        </div>
      </div>

      {/* 5. Footer Controls Toolbar */}
      <div className="flex items-center justify-between border-t border-border/50 bg-background/95 px-3 py-2 sm:px-4">
        {/* Previous Button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={prev}
          disabled={isFirst}
          className="h-8 gap-1 text-xs"
        >
          <ChevronLeft className="size-4" />
          <span>{t.prev}</span>
        </Button>

        {/* Reset Icon Button */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={reset}
          aria-label={t.reset}
          title={t.reset}
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="size-4" />
        </Button>

        {/* Primary Next Button */}
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={next}
          disabled={isLast || !isRevealed}
          className="h-8 gap-1 text-xs font-semibold px-4"
        >
          <span>{t.next}</span>
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
