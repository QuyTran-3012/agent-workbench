import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState, RunStatus } from "@/modules/engineering-studio/lab/engine";

export interface LabChecklistItem {
  id: string;
  text: string;
  passed: boolean;
}

export type SimulatedJobStatus = "queued" | "running" | "completed" | "failed";

export interface SimulatedJobRow {
  id: string;
  status: SimulatedJobStatus;
  attempt: number;
  updated_at: string;
}

export interface LabMetricsData {
  totalDurationMs: number;
  stepsDone: number;
  totalSteps: number;
  failureCount: number;
  retryCount: number;
  nodeDurations: Array<{ nodeId: string; label: string; durationMs: number }>;
}

/**
 * Maps engine run status to simulated Postgres jobs row status
 */
export function mapRunStatusToJobStatus(status: RunStatus): SimulatedJobStatus {
  switch (status) {
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "running":
    case "paused":
      return "running";
    case "idle":
    default:
      return "queued";
  }
}

/**
 * Pure derivation of checklist items from manifest assertions and engine state.
 * - "run ends completed on success path": passed when status is completed with attempt 1
 * - "failure at worker is visible...": passed once an ERROR log exists
 * - "retry creates a new attempt...": passed once attempt >= 2 and status is completed
 */
export function getChecklist(
  manifest: LabManifest,
  state: LabState
): LabChecklistItem[] {
  const hasErrorLog = state.logs.some((l) => l.level === "ERROR");

  return (manifest.assertions ?? []).map((assertion, index) => {
    let passed = false;
    const lower = assertion.toLowerCase();

    if (
      lower.includes("success path") ||
      (lower.includes("ends completed") && !lower.includes("retry"))
    ) {
      passed = state.status === "completed" && state.attempt === 1;
    } else if (lower.includes("retry") || lower.includes("new attempt")) {
      passed = state.attempt >= 2 && state.status === "completed";
    } else if (
      lower.includes("failure") ||
      lower.includes("visible") ||
      lower.includes("error")
    ) {
      passed = hasErrorLog;
    }

    return {
      id: `assertion-${index}`,
      text: assertion,
      passed,
    };
  });
}

/**
 * Generates simulated database jobs row representing state in PostgreSQL / queue
 */
export function getSimulatedJobRow(
  state: LabState,
  fallbackTime = 0
): SimulatedJobRow {
  const lastEvent = state.events[state.events.length - 1];
  const timestamp =
    state.finishedAt ??
    lastEvent?.at ??
    state.startedAt ??
    fallbackTime;

  return {
    id: `job-${state.attempt}`,
    status: mapRunStatusToJobStatus(state.status),
    attempt: state.attempt,
    updated_at: new Date(timestamp).toISOString(),
  };
}

/**
 * Pure calculation of metrics for display in cards and tabs
 */
export function getMetrics(
  manifest: LabManifest,
  state: LabState,
  now = Date.now()
): LabMetricsData {
  let totalDurationMs = 0;
  if (state.startedAt) {
    if (state.finishedAt) {
      totalDurationMs = Math.max(0, state.finishedAt - state.startedAt);
    } else {
      const lastEvent = state.events[state.events.length - 1];
      const current = lastEvent?.at ?? now;
      totalDurationMs = Math.max(0, current - state.startedAt);
    }
  }

  const failureCount = state.logs.filter((l) => l.level === "ERROR").length;
  const retryCount = Math.max(0, state.attempt - 1);
  const stepsDone = Math.min(state.cursor, manifest.steps.length);
  const totalSteps = manifest.steps.length;

  const nodeMap = new Map<string, string>();
  for (const node of manifest.nodes) {
    nodeMap.set(node.id, node.label);
  }

  const nodeDurations = Object.entries(state.stepDurations).map(
    ([nodeId, durationMs]) => ({
      nodeId,
      label: nodeMap.get(nodeId) ?? nodeId,
      durationMs,
    })
  );

  return {
    totalDurationMs,
    stepsDone,
    totalSteps,
    failureCount,
    retryCount,
    nodeDurations,
  };
}
