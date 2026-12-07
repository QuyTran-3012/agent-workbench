"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import { getChecklist, getSimulatedJobRow } from "./lab-derive";
import { LabMetrics } from "./lab-metrics";
import { LabChecklist } from "./lab-checklist";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  Terminal,
  SquareTerminal,
  Code2,
  Activity,
  BarChart2,
  FileCode2,
  Database,
  ListChecks,
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export type LabDockTab =
  | "code"
  | "console"
  | "logs"
  | "events"
  | "metrics"
  | "jobDetails"
  | "database"
  | "checklist";

export interface LabDockProps {
  manifest: LabManifest;
  state: LabState;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  locale?: Locale;
  className?: string;
}

export function LabDock({
  manifest,
  state,
  selectedNodeId,
  onSelectNode,
  locale = "vi",
  className,
}: LabDockProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<LabDockTab>("logs");
  const [levelFilter, setLevelFilter] = useState<"ALL" | "INFO" | "WARN" | "ERROR">("ALL");

  const tabListRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  const t = dictionaries[locale].engineeringStudio;

  // Filter logs by level and by selected node
  const filteredLogs = useMemo(() => {
    return state.logs.filter((log) => {
      if (levelFilter !== "ALL" && log.level !== levelFilter) {
        return false;
      }
      if (selectedNodeId && log.nodeId !== selectedNodeId) {
        return false;
      }
      return true;
    });
  }, [state.logs, levelFilter, selectedNodeId]);

  // Derived simulated DB job row
  const simulatedJob = useMemo(
    () => getSimulatedJobRow(state),
    [state]
  );

  const checklistItems = useMemo(
    () => getChecklist(manifest, state),
    [manifest, state]
  );
  const passedChecklistCount = checklistItems.filter((i) => i.passed).length;

  const consoleLines = useMemo(() => state.console ?? [], [state.console]);

  // Code tab lines and step highlighting
  const codeLines = useMemo(() => {
    if (!manifest.code?.source) return [];
    return manifest.code.source.split("\n");
  }, [manifest.code]);

  const currentStepSeq = useMemo(() => {
    if (state.cursor < manifest.steps.length) {
      return manifest.steps[state.cursor]?.seq;
    }
    return manifest.steps[manifest.steps.length - 1]?.seq;
  }, [manifest.steps, state.cursor]);

  const highlightedLineNumbers = useMemo(() => {
    if (!manifest.code?.highlight || currentStepSeq == null) {
      return new Set<number>();
    }
    const lines =
      manifest.code.highlight[String(currentStepSeq)] ??
      [];
    return new Set<number>(lines);
  }, [manifest.code, currentStepSeq]);

  const tabs: Array<{ id: LabDockTab; label: string; icon: typeof Terminal; badge?: string | number }> = [
    ...(manifest.code
      ? [
          {
            id: "code" as const,
            label: t.labDockCode,
            icon: Code2,
          },
        ]
      : []),
    {
      id: "console",
      label: t.labDockConsole,
      icon: SquareTerminal,
      badge: consoleLines.length,
    },
    {
      id: "logs",
      label: t.labDockLogs,
      icon: Terminal,
      badge: state.logs.length,
    },
    {
      id: "events",
      label: t.labDockEvents,
      icon: Activity,
      badge: state.events.length,
    },
    {
      id: "checklist",
      label: t.labDockChecklist,
      icon: ListChecks,
      badge: `${passedChecklistCount}/${checklistItems.length}`,
    },
    {
      id: "metrics",
      label: t.labDockMetrics,
      icon: BarChart2,
    },
    {
      id: "jobDetails",
      label: t.labDockJobDetails,
      icon: FileCode2,
      badge: `run-${state.attempt}`,
    },
    {
      id: "database",
      label: t.labDockDatabase,
      icon: Database,
      badge: simulatedJob.status,
    },
  ];

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let targetIndex = currentIndex;
    if (e.key === "ArrowRight") {
      targetIndex = (currentIndex + 1) % tabs.length;
    } else if (e.key === "ArrowLeft") {
      targetIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (e.key === "Home") {
      targetIndex = 0;
    } else if (e.key === "End") {
      targetIndex = tabs.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    const nextTab = tabs[targetIndex];
    setActiveTab(nextTab.id);
    if (isCollapsed) {
      setIsCollapsed(false);
    }
    const buttons = tabListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[targetIndex]?.focus();
  };

  return (
    <div
      className={cn(
        "flex shrink-0 flex-col border-t border-border/50 bg-slate-950/90 text-foreground transition-all duration-200",
        isCollapsed ? "h-10" : "h-64",
        className
      )}
    >
      {/* Header bar with accessible tabs and dock controls */}
      <div className="flex h-10 items-center justify-between border-b border-border/40 px-2 sm:px-3 text-xs bg-slate-950">
        {/* Tab list */}
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Lab Telemetry Tabs"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {tabs.map((tab, index) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${baseId}-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={isSelected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (isCollapsed) {
                    setIsCollapsed(false);
                  }
                }}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-hidden focus-visible:ring-1 focus-visible:ring-cyan-400",
                  isSelected
                    ? "bg-slate-800 text-cyan-400 shadow-xs"
                    : "text-muted-foreground hover:bg-slate-900 hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.2 text-[10px] font-mono",
                      isSelected
                        ? "bg-cyan-950 text-cyan-300"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right action controls */}
        <div className="flex items-center gap-2">
          {activeTab === "logs" && !isCollapsed && (
            <div className="flex items-center gap-2">
              {/* Level Filter */}
              <div className="flex items-center gap-1 font-mono text-[10px]">
                {(["ALL", "INFO", "WARN", "ERROR"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={cn(
                      "rounded px-1.5 py-0.5 transition-colors",
                      levelFilter === lvl
                        ? "bg-cyan-500/20 text-cyan-300 font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {lvl === "ALL" ? t.labAllLevels : lvl}
                  </button>
                ))}
              </div>

              {/* Node filter active indicator */}
              {selectedNodeId && (
                <div className="flex items-center gap-1 rounded bg-cyan-950/60 px-1.5 py-0.5 text-[10px] text-cyan-400 border border-cyan-800/40">
                  <span>@{selectedNodeId}</span>
                  <button
                    type="button"
                    onClick={() => onSelectNode(null)}
                    aria-label={t.labClearFilter}
                    className="hover:text-cyan-200"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Collapse / Expand Toggle */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? t.labExpandDock : t.labCollapseDock}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            {isCollapsed ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Tab Panels */}
      {!isCollapsed && (
        <div className="flex-1 overflow-hidden bg-slate-950/60">
          {/* Code tab */}
          {activeTab === "code" && manifest.code && (
            <div
              id={`${baseId}-panel-code`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-code`}
              className="h-full overflow-y-auto p-2 font-mono text-[11px] leading-relaxed outline-hidden"
            >
              <div className="flex items-center justify-between px-2 pb-1.5 mb-1.5 border-b border-border/20 text-[10px] text-muted-foreground select-none">
                <span className="font-semibold uppercase tracking-wider text-cyan-400">
                  {manifest.code.language}
                </span>
                {currentStepSeq != null && (
                  <span className="text-muted-foreground font-mono">
                    Step #{currentStepSeq}
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px] leading-5">
                {codeLines.map((lineText, idx) => {
                  const lineNum = idx + 1;
                  const isHighlighted = highlightedLineNumbers.has(lineNum);
                  return (
                    <div
                      key={lineNum}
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
                        {lineText || " "}
                      </pre>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Console tab */}
          {activeTab === "console" && (
            <div
              id={`${baseId}-panel-console`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-console`}
              className="h-full overflow-y-auto p-2 font-mono text-[11px] leading-relaxed outline-hidden"
            >
              {consoleLines.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">
                  {t.labEmptyConsole}
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border/30 text-[10px] uppercase text-muted-foreground select-none">
                      <th className="py-1 px-2 w-12">{t.labColumnSeq}</th>
                      <th className="py-1 px-2 w-24">{t.labColumnStep}</th>
                      <th className="py-1 px-2 w-16">{t.labColumnAttempt}</th>
                      <th className="py-1 px-2">{t.labColumnOutput}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consoleLines.map((line) => (
                      <tr
                        key={`${line.seq}-${line.stepSeq}-${line.attempt}-${line.at}`}
                        className="border-b border-border/15 hover:bg-slate-900/60 font-mono text-[11px]"
                      >
                        <td className="py-1 px-2 text-muted-foreground">
                          #{line.seq}
                        </td>
                        <td className="py-1 px-2 text-cyan-400 font-medium">
                          Step #{line.stepSeq}
                        </td>
                        <td className="py-1 px-2 text-muted-foreground font-mono">
                          {line.attempt}
                        </td>
                        <td className="py-1 px-2 text-slate-200 whitespace-pre-wrap break-all font-mono">
                          {line.text}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Logs tab */}
          {activeTab === "logs" && (
            <div
              id={`${baseId}-panel-logs`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-logs`}
              className="h-full overflow-y-auto p-2 font-mono text-[11px] leading-relaxed outline-hidden"
            >
              {filteredLogs.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">
                  {t.labEmptyLogs}
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border/30 text-[10px] uppercase text-muted-foreground select-none">
                      <th className="py-1 px-2 w-12">{t.labColumnSeq}</th>
                      <th className="py-1 px-2 w-20">{t.labColumnTime}</th>
                      <th className="py-1 px-2 w-16">{t.labColumnLevel}</th>
                      <th className="py-1 px-2 w-24">{t.labColumnNode}</th>
                      <th className="py-1 px-2">{t.labColumnMessage}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((log) => {
                      const isError = log.level === "ERROR";
                      const isWarn = log.level === "WARN";
                      const isSelected = selectedNodeId === log.nodeId;
                      const relativeTime = state.startedAt
                        ? `+${Math.max(0, log.at - state.startedAt)}ms`
                        : `${log.at}ms`;

                      return (
                        <tr
                          key={`${log.seq}-${log.at}`}
                          onClick={() => onSelectNode(log.nodeId)}
                          className={cn(
                            "cursor-pointer border-b border-border/15 transition-colors hover:bg-slate-900/80",
                            isSelected && "bg-cyan-950/30"
                          )}
                        >
                          <td className="py-1 px-2 text-muted-foreground">
                            #{log.seq}
                          </td>
                          <td className="py-1 px-2 text-muted-foreground/80">
                            {relativeTime}
                          </td>
                          <td className="py-1 px-2">
                            <span
                              className={cn(
                                "rounded px-1 py-0.2 text-[10px] font-semibold",
                                isError
                                  ? "bg-red-950 text-red-400 border border-red-800/40"
                                  : isWarn
                                    ? "bg-amber-950 text-amber-400 border border-amber-800/40"
                                    : "bg-slate-900 text-slate-400"
                              )}
                            >
                              {log.level}
                            </span>
                          </td>
                          <td className="py-1 px-2 text-cyan-400/90 truncate max-w-[120px]">
                            {log.nodeId ? `@${log.nodeId}` : "-"}
                          </td>
                          <td
                            className={cn(
                              "py-1 px-2 break-all",
                              isError
                                ? "text-red-300 font-medium"
                                : isWarn
                                  ? "text-amber-200"
                                  : "text-slate-300"
                            )}
                          >
                            {/* Text only, never HTML */}
                            {log.message}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Events tab */}
          {activeTab === "events" && (
            <div
              id={`${baseId}-panel-events`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-events`}
              className="h-full overflow-y-auto p-2 font-mono text-[11px] leading-relaxed outline-hidden"
            >
              {state.events.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">
                  {t.labEmptyEvents}
                </div>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border/30 text-[10px] uppercase text-muted-foreground select-none">
                      <th className="py-1 px-2 w-12">{t.labColumnSeq}</th>
                      <th className="py-1 px-2 w-20">{t.labColumnTime}</th>
                      <th className="py-1 px-2 w-36">{t.labColumnType}</th>
                      <th className="py-1 px-2 w-24">{t.labColumnNode}</th>
                      <th className="py-1 px-2">{t.labColumnStatus}</th>
                      <th className="py-1 px-2 w-16">{t.labColumnAttempt}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.events.map((evt) => {
                      const relativeTime = state.startedAt
                        ? `+${Math.max(0, evt.at - state.startedAt)}ms`
                        : `${evt.at}ms`;

                      return (
                        <tr
                          key={`${evt.seq}-${evt.type}-${evt.at}`}
                          className="border-b border-border/15 hover:bg-slate-900/60"
                        >
                          <td className="py-1 px-2 text-muted-foreground">
                            #{evt.seq}
                          </td>
                          <td className="py-1 px-2 text-muted-foreground/80">
                            {relativeTime}
                          </td>
                          <td className="py-1 px-2 text-cyan-300">
                            {evt.type}
                          </td>
                          <td className="py-1 px-2 text-slate-300 truncate">
                            {evt.nodeId ? `@${evt.nodeId}` : "-"}
                          </td>
                          <td className="py-1 px-2 text-muted-foreground">
                            {evt.status ?? evt.edgeId ?? "-"}
                          </td>
                          <td className="py-1 px-2 text-muted-foreground font-mono">
                            {evt.attempt}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Checklist tab */}
          {activeTab === "checklist" && (
            <div
              id={`${baseId}-panel-checklist`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-checklist`}
              className="h-full overflow-y-auto p-3 outline-hidden"
            >
              <LabChecklist
                manifest={manifest}
                state={state}
                locale={locale}
                className="max-w-2xl bg-transparent border-0 p-0 shadow-none"
              />
            </div>
          )}

          {/* Metrics tab */}
          {activeTab === "metrics" && (
            <div
              id={`${baseId}-panel-metrics`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-metrics`}
              className="h-full overflow-y-auto p-3 outline-hidden"
            >
              <LabMetrics
                manifest={manifest}
                state={state}
                locale={locale}
                className="max-w-2xl bg-transparent border-0 p-0 shadow-none"
              />
            </div>
          )}

          {/* Job Details tab */}
          {activeTab === "jobDetails" && (
            <div
              id={`${baseId}-panel-jobDetails`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-jobDetails`}
              className="h-full overflow-y-auto p-4 outline-hidden"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs max-w-3xl">
                <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-slate-900/40 p-2.5">
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {t.labRunId}
                  </span>
                  <span className="font-mono font-medium text-cyan-400">
                    run-{state.attempt}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-slate-900/40 p-2.5">
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {t.labColumnStatus}
                  </span>
                  <span className="font-mono font-medium capitalize text-foreground">
                    {state.status}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-slate-900/40 p-2.5">
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {t.labAttempt}
                  </span>
                  <span className="font-mono font-medium text-foreground">
                    {state.attempt}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-slate-900/40 p-2.5">
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {t.labStartedAt}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {state.startedAt ? new Date(state.startedAt).toLocaleTimeString() : t.labNone}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-slate-900/40 p-2.5">
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {t.labFinishedAt}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {state.finishedAt ? new Date(state.finishedAt).toLocaleTimeString() : t.labNone}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-slate-900/40 p-2.5">
                  <span className="text-[10px] uppercase text-muted-foreground">
                    {t.labFailedNode}
                  </span>
                  <span className="font-mono font-medium text-red-400">
                    {state.failedNodeId ? `@${state.failedNodeId}` : t.labNone}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Database tab */}
          {activeTab === "database" && (
            <div
              id={`${baseId}-panel-database`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`${baseId}-tab-database`}
              className="h-full overflow-y-auto p-3 outline-hidden flex flex-col gap-3 font-mono text-xs"
            >
              <div className="text-[11px] font-sans text-muted-foreground">
                {t.labSimulatedDbHint}
              </div>

              {/* Database Table View */}
              <div className="rounded-md border border-border/40 bg-slate-900/40 overflow-hidden">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border/30 bg-slate-900/80 text-[10px] uppercase text-muted-foreground select-none">
                      <th className="py-1.5 px-3">id (text)</th>
                      <th className="py-1.5 px-3">status (text)</th>
                      <th className="py-1.5 px-3">attempt (integer)</th>
                      <th className="py-1.5 px-3">updated_at (timestamptz)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border/15 bg-slate-950">
                      <td className="py-2 px-3 text-cyan-400 font-semibold">
                        {simulatedJob.id}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={cn(
                            "rounded px-2 py-0.5 text-[11px] font-semibold uppercase",
                            simulatedJob.status === "completed"
                              ? "bg-emerald-950 text-emerald-400 border border-emerald-800/40"
                              : simulatedJob.status === "failed"
                                ? "bg-red-950 text-red-400 border border-red-800/40"
                                : simulatedJob.status === "running"
                                  ? "bg-cyan-950 text-cyan-400 border border-cyan-800/40"
                                  : "bg-slate-900 text-slate-400"
                          )}
                        >
                          {simulatedJob.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-foreground">
                        {simulatedJob.attempt}
                      </td>
                      <td className="py-2 px-3 text-muted-foreground">
                        {simulatedJob.updated_at}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Simulated SQL Query */}
              <div className="rounded-md border border-border/30 bg-slate-950 p-2 text-[10px] text-muted-foreground">
                <span className="text-slate-500">-- SELECT id, status, attempt, updated_at FROM jobs WHERE id = &apos;{simulatedJob.id}&apos;;</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
