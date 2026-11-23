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
  queuedCount: number;
  successRate: number | null;
  nodeDurations: Array<{ nodeId: string; label: string; durationMs: number }>;
}

export type StepTimelineState = "done" | "running" | "pending" | "failed";

export interface StepTimelineItem {
  seq: number;
  nodeId: string;
  label: string;
  state: StepTimelineState;
  at?: number;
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

  // queuedCount: nodes of type 'queue' not yet done
  const queueNodes = manifest.nodes.filter((n) => n.type === "queue");
  const queuedCount = queueNodes.filter(
    (n) => state.nodes[n.id] !== "completed"
  ).length;

  // successRate: percent of finished attempts that completed (0 finished attempts -> null)
  let failedAttempts = state.events.filter((e) => e.type === "run.failed").length;
  if (state.status === "failed" && failedAttempts === 0) {
    failedAttempts = 1;
  }
  if (state.attempt > 1) {
    failedAttempts = Math.max(
      failedAttempts,
      state.attempt - 1 + (state.status === "failed" ? 1 : 0)
    );
  }

  let completedAttempts = state.events.filter((e) => e.type === "run.completed").length;
  if (state.status === "completed" && completedAttempts === 0) {
    completedAttempts = 1;
  }

  const totalFinishedAttempts = failedAttempts + completedAttempts;
  const successRate =
    totalFinishedAttempts > 0
      ? Math.round((completedAttempts / totalFinishedAttempts) * 100)
      : null;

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
    queuedCount,
    successRate,
    nodeDurations,
  };
}

/**
 * Derives step timeline rows from manifest steps and engine state
 */
export function getStepTimeline(
  manifest: LabManifest,
  state: LabState
): StepTimelineItem[] {
  return manifest.steps.map((step, index) => {
    let itemState: StepTimelineState = "pending";
    let at: number | undefined;

    if (state.status === "idle") {
      itemState = "pending";
    } else if (state.status === "completed") {
      itemState = "done";
      // Find matching completion event or log
      const matchingLog = state.logs
        .slice()
        .reverse()
        .find((l) => l.nodeId === step.nodeId && l.message === step.log);
      const matchingEvent = state.events
        .slice()
        .reverse()
        .find((e) => e.type === "node.status.changed" && e.nodeId === step.nodeId);
      at = matchingLog?.at ?? matchingEvent?.at;
    } else if (state.status === "failed") {
      if (index < state.cursor) {
        itemState = "done";
        const matchingLog = state.logs
          .slice()
          .reverse()
          .find((l) => l.nodeId === step.nodeId && l.message === step.log);
        const matchingEvent = state.events
          .slice()
          .reverse()
          .find((e) => e.type === "node.status.changed" && e.nodeId === step.nodeId);
        at = matchingLog?.at ?? matchingEvent?.at;
      } else if (index === state.cursor) {
        itemState = "failed";
        const failEvent = state.events
          .slice()
          .reverse()
          .find((e) => e.type === "run.failed" && e.nodeId === step.nodeId);
        const failLog = state.logs
          .slice()
          .reverse()
          .find((l) => l.level === "ERROR" && l.nodeId === step.nodeId);
        at = failEvent?.at ?? failLog?.at ?? state.finishedAt ?? undefined;
      } else {
        itemState = "pending";
      }
    } else {
      // running or paused
      if (index < state.cursor) {
        itemState = "done";
        const matchingLog = state.logs
          .slice()
          .reverse()
          .find((l) => l.nodeId === step.nodeId && l.message === step.log);
        const matchingEvent = state.events
          .slice()
          .reverse()
          .find((e) => e.type === "node.status.changed" && e.nodeId === step.nodeId);
        at = matchingLog?.at ?? matchingEvent?.at;
      } else if (index === state.cursor) {
        itemState = "running";
        // Timestamp when this step started running
        if (index === 0) {
          at = state.startedAt ?? state.events[0]?.at;
        } else {
          // Time when previous step completed
          const prevLog = state.logs[state.logs.length - 1];
          const prevEvent = state.events[state.events.length - 1];
          at = prevLog?.at ?? prevEvent?.at ?? state.startedAt ?? undefined;
        }
      } else {
        itemState = "pending";
      }
    }

    return {
      seq: step.seq,
      nodeId: step.nodeId,
      label: step.log,
      state: itemState,
      at,
    };
  });
}

/**
 * Formats a millisecond epoch timestamp as HH:mm:ss, returning empty string if missing
 */
export function formatTimeHHmmss(timestamp?: number): string {
  if (!timestamp) return "";
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Pure helper to compute elapsed time in seconds for a node when running or done
 */
export function getNodeElapsedSeconds(
  state: LabState,
  nodeId: string,
  now = Date.now()
): number | null {
  const nodeStatus = state.nodes[nodeId];

  // If node is idle or queued, not running or done
  if (!nodeStatus || nodeStatus === "idle" || nodeStatus === "queued") {
    return null;
  }

  // If node is completed or has recorded duration
  if (state.stepDurations[nodeId] != null) {
    return Math.max(0, Math.round(state.stepDurations[nodeId] / 1000));
  }

  // If node is currently running or retrying
  if (nodeStatus === "running" || nodeStatus === "retrying") {
    if (!state.startedAt) {
      return null;
    }
    // Activation timestamp of this node
    let startTime = state.startedAt;
    if (nodeStatus === "retrying") {
      const retryEvent = state.events
        .slice()
        .reverse()
        .find((e) => e.type === "run.retried" && e.nodeId === nodeId);
      startTime = retryEvent?.at ?? state.events[state.events.length - 1]?.at ?? state.startedAt;
    } else {
      const lastEvent = state.events[state.events.length - 1];
      startTime = lastEvent?.at ?? state.startedAt;
    }
    const elapsedMs = Math.max(0, now - startTime);
    return Math.max(0, Math.round(elapsedMs / 1000));
  }

  // If failed
  if (nodeStatus === "failed") {
    const failEvent = state.events
      .slice()
      .reverse()
      .find((e) => e.type === "run.failed" && e.nodeId === nodeId);
    if (failEvent && state.startedAt) {
      const lastBeforeFail = state.events
        .filter((e) => e.seq < failEvent.seq && e.at <= failEvent.at)
        .pop();
      const startTime = lastBeforeFail?.at ?? state.startedAt;
      return Math.max(0, Math.round((failEvent.at - startTime) / 1000));
    }
  }

  return null;
}

export const getNodeElapsedTime = getNodeElapsedSeconds;
