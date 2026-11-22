"use client";

import { useMemo, useSyncExternalStore } from "react";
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
import type { NodeStatus } from "@/modules/engineering-studio/lab/engine";
import { cn } from "@/lib/utils";

export type LabNodeData = {
  label: string;
  nodeType: string;
  status: NodeStatus;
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
    dotClass: "bg-cyan-400",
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

  return (
    <div
      tabIndex={0}
      role="button"
      aria-label={`${data.label}: ${data.status}`}
      className={cn(
        "group relative flex min-w-[130px] flex-col gap-1.5 rounded-lg border bg-card/90 px-3 py-2 text-card-foreground shadow-sm transition-all outline-none",
        isSelected
          ? "border-cyan-400 ring-2 ring-cyan-400/50 shadow-md"
          : "border-border/60 hover:border-border"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2 !border-none !bg-muted-foreground/60"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
          <span className="truncate text-xs font-semibold">{data.label}</span>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none",
            statusInfo.badgeClass
          )}
        >
          <span className={cn("size-1 rounded-full", statusInfo.dotClass)} />
          <span>{statusInfo.label}</span>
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

export interface LabGraphProps {
  manifest: LabManifest;
  nodeStatuses: Record<string, NodeStatus>;
  activeEdgeId: string | null;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  className?: string;
}

export function LabGraph({
  manifest,
  nodeStatuses,
  activeEdgeId,
  selectedNodeId,
  onSelectNode,
  className,
}: LabGraphProps) {
  const prefersReducedMotion = usePrefersReducedMotion();

  const nodes: Node<LabNodeData>[] = useMemo(() => {
    return manifest.nodes.map((n) => ({
      id: n.id,
      type: "customLabNode",
      position: { x: n.x ?? 0, y: n.y ?? 0 },
      data: {
        label: n.label,
        nodeType: n.type,
        status: nodeStatuses[n.id] ?? "idle",
        selected: n.id === selectedNodeId,
      },
    }));
  }, [manifest.nodes, nodeStatuses, selectedNodeId]);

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
    <div className={cn("relative h-full w-full bg-slate-950/40", className)}>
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
  );
}
