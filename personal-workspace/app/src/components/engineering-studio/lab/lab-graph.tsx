"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Cpu,
  Database,
  GitBranch,
  Layers,
  Monitor,
  Radio,
  Server,
} from "lucide-react";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState, NodeStatus } from "@/modules/engineering-studio/lab/engine";
import { getNodeElapsedSeconds } from "./lab-derive";
import { LabFlowHeader } from "./lab-flow-header";
import { dictionaries, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type LabNodeData = {
  label: string;
  nodeType: string;
  status: NodeStatus;
  stepNumber: number;
  statusSubtitle: string;
  elapsedSeconds: number | null;
  selected?: boolean;
  [key: string]: unknown;
};

export type LabNodeType = Node<LabNodeData>;

const NODE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  api: Server,
  database: Database,
  queue: Layers,
  worker: Cpu,
  sse: Radio,
  ui: Monitor,
  decision: GitBranch,
};

const STATUS_PILL_STYLES: Record<
  NodeStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  idle: {
    label: "idle",
    badgeClass: "bg-slate-500/15 text-slate-400 border-slate-500/30",
    dotClass: "bg-slate-400",
  },
  queued: {
    label: "queued",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  running: {
    label: "running",
    badgeClass:
      "bg-cyan-500/20 text-cyan-400 border-cyan-500/40 animate-pulse",
    dotClass: "bg-cyan-400 animate-pulse",
  },
  completed: {
    label: "completed",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  failed: {
    label: "failed",
    badgeClass: "bg-rose-500/20 text-rose-400 border-rose-500/40",
    dotClass: "bg-rose-400",
  },
  retrying: {
    label: "retrying",
    badgeClass: "bg-purple-500/20 text-purple-400 border-purple-500/40",
    dotClass: "bg-purple-400",
  },
};

function CustomLabNode({ data }: NodeProps<Node<LabNodeData>>) {
  const Icon = NODE_ICONS[data.nodeType] ?? Server;
  const statusInfo = STATUS_PILL_STYLES[data.status] ?? STATUS_PILL_STYLES.idle;
  const isSelected = !!data.selected;
  const isRunning = data.status === "running";
  const isFailed = data.status === "failed";
  const isRetrying = data.status === "retrying";

  let ringClass = "border-border/60 hover:border-border";
  if (isRunning) {
    ringClass =
      "ring-2 ring-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.45)] border-cyan-400/60";
  } else if (isFailed) {
    ringClass =
      "ring-2 ring-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.45)] border-rose-500/60";
  } else if (isRetrying) {
    ringClass =
      "ring-2 ring-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.45)] border-purple-500/60";
  } else if (isSelected) {
    ringClass = "ring-2 ring-cyan-400/70 border-cyan-400/70 shadow-md";
  }

  const elapsedText =
    data.elapsedSeconds !== null &&
    (data.status === "running" ||
      data.status === "completed" ||
      data.status === "retrying" ||
      data.status === "failed")
      ? ` (${data.elapsedSeconds}s)`
      : "";

  return (
    <div
      tabIndex={0}
      role="button"
      aria-label={`${data.label}: ${data.status}`}
      className={cn(
        "group relative flex w-[160px] flex-col items-center gap-2 rounded-xl border bg-card/95 p-3 text-card-foreground shadow-sm transition-all outline-hidden select-none",
        ringClass
      )}
    >
      {/* 1-based step position badge at top-left */}
      <span className="absolute -top-2 -left-2 flex size-5 items-center justify-center rounded-full bg-slate-800 border border-slate-600 text-[10px] font-mono font-bold text-slate-200 shadow-sm z-10">
        {data.stepNumber}
      </span>

      <Handle
        type="target"
        position={Position.Left}
        className="!size-2 !border-none !bg-muted-foreground/60"
      />

      {/* Large icon (about 28px) in rounded tile */}
      <div className="flex size-11 items-center justify-center rounded-lg bg-muted/60 border border-border/50 text-foreground transition-colors group-hover:bg-muted/80">
        <Icon className="size-7" />
      </div>

      {/* Node label */}
      <span className="w-full truncate text-center text-xs font-semibold text-foreground">
        {data.label}
      </span>

      {/* Subtitle with status text + elapsed time + dot */}
      <div className="flex items-center justify-center gap-1.5 w-full">
        <span className={cn("size-1.5 rounded-full shrink-0", statusInfo.dotClass)} />
        <span className="truncate text-[11px] text-muted-foreground">
          {data.statusSubtitle}
          {elapsedText}
        </span>
      </div>

      {/* Accessible text */}
      <span className="sr-only">
        {data.label}: {data.status}
      </span>

      <Handle
        type="source"
        position={Position.Right}
        className="!size-2 !border-none !bg-muted-foreground/60"
      />
    </div>
  );
}

const nodeTypes = {
  customLabNode: CustomLabNode,
};

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) {
    return () => {};
  }
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
}

const STATUS_KEYS: Record<
  NodeStatus,
  | "labNodeStatusIdle"
  | "labNodeStatusQueued"
  | "labNodeStatusRunning"
  | "labNodeStatusCompleted"
  | "labNodeStatusFailed"
  | "labNodeStatusRetrying"
> = {
  idle: "labNodeStatusIdle",
  queued: "labNodeStatusQueued",
  running: "labNodeStatusRunning",
  completed: "labNodeStatusCompleted",
  failed: "labNodeStatusFailed",
  retrying: "labNodeStatusRetrying",
};

export interface LabGraphProps {
  manifest: LabManifest;
  nodeStatuses: Record<string, NodeStatus>;
  activeEdgeId: string | null;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  state?: LabState;
  locale?: Locale;
  className?: string;
}

export function LabGraph({
  manifest,
  nodeStatuses,
  activeEdgeId,
  selectedNodeId,
  onSelectNode,
  state,
  locale = "vi",
  className,
}: LabGraphProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const t = dictionaries[locale].engineeringStudio;

  // Handle Escape key to close expanded fullscreen
  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded]);

  const nodes: Node<LabNodeData>[] = useMemo(() => {
    return manifest.nodes.map((n, index) => {
      const status: NodeStatus = nodeStatuses[n.id] ?? "idle";
      const statusKey = STATUS_KEYS[status] ?? "labNodeStatusIdle";
      const statusSubtitle = t[statusKey] ?? status;

      const elapsedSeconds = state
        ? getNodeElapsedSeconds(state, n.id)
        : null;

      return {
        id: n.id,
        type: "customLabNode",
        position: { x: n.x ?? 0, y: n.y ?? 0 },
        data: {
          label: n.label,
          nodeType: n.type,
          status,
          stepNumber: index + 1,
          statusSubtitle,
          elapsedSeconds,
          selected: n.id === selectedNodeId,
        },
      };
    });
  }, [manifest.nodes, nodeStatuses, selectedNodeId, state, t]);

  const edges: Edge[] = useMemo(() => {
    return manifest.edges.map((edge) => {
      const isActive = edge.id === activeEdgeId;
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        animated: !prefersReducedMotion && isActive,
        style: {
          stroke: isActive ? "#2DD4BF" : "#475569",
          strokeWidth: isActive ? 2.5 : 1.5,
        },
      };
    });
  }, [manifest.edges, activeEdgeId, prefersReducedMotion]);

  return (
    <div
      className={cn(
        "relative flex h-full w-full flex-col overflow-hidden bg-slate-950/40",
        className
      )}
    >
      {/* Flow Header */}
      <LabFlowHeader
        manifest={manifest}
        state={state}
        locale={locale}
        isExpanded={false}
        onToggleExpand={() => setIsExpanded(true)}
      />

      {/* Main Flow Canvas */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_, node) => onSelectNode(node.id)}
          onPaneClick={() => onSelectNode(null)}
          fitView
          fitViewOptions={{ padding: 0.25 }}
          minZoom={0.5}
          maxZoom={1.5}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={16} size={1} color="#334155" />
          <Controls className="!bg-background !border-border !text-foreground [&_button]:!border-border [&_button]:!bg-background [&_button]:!fill-foreground" />
        </ReactFlow>
      </div>

      {/* Full-screen expand overlay */}
      {isExpanded && (
        <div className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-md p-4 animate-in fade-in-50 duration-150">
          <LabFlowHeader
            manifest={manifest}
            state={state}
            locale={locale}
            isExpanded={true}
            onToggleExpand={() => setIsExpanded(false)}
          />
          <div className="relative flex-1 w-full h-full min-h-0 mt-2 rounded-lg border border-border/50 overflow-hidden bg-slate-950/40">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodeClick={(_, node) => onSelectNode(node.id)}
              onPaneClick={() => onSelectNode(null)}
              fitView
              fitViewOptions={{ padding: 0.25 }}
              minZoom={0.5}
              maxZoom={1.5}
              proOptions={{ hideAttribution: true }}
            >
              <Background gap={16} size={1} color="#334155" />
              <Controls className="!bg-background !border-border !text-foreground [&_button]:!border-border [&_button]:!bg-background [&_button]:!fill-foreground" />
            </ReactFlow>
          </div>
        </div>
      )}
    </div>
  );
}
