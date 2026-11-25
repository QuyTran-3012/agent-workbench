import { describe, expect, it } from "vitest";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import {
  getChecklist,
  getSimulatedJobRow,
  getMetrics,
  mapRunStatusToJobStatus,
  getStepTimeline,
  getNodeElapsedSeconds,
  getNodeElapsedTime,
  formatTimeHHmmss,
} from "./lab-derive";

const mockManifest: LabManifest = {
  labId: "test-lab",
  lessonId: "22",
  title: "Test Lab",
  mode: "simulation",
  nodes: [
    { id: "api", type: "api", label: "API Gateway" },
    { id: "queue", type: "queue", label: "pg-boss Queue" },
    { id: "worker", type: "worker", label: "Background Worker" },
  ],
  edges: [
    { id: "e1", source: "api", target: "queue" },
    { id: "e2", source: "queue", target: "worker" },
  ],
  allowedActions: ["start", "next", "retry", "reset"],
  failurePoints: [{ nodeId: "worker", errorCode: "ERR_TIMEOUT" }],
  steps: [
    {
      seq: 1,
      nodeId: "api",
      type: "node.status.changed",
      status: "completed",
      log: "Accepted",
    },
    {
      seq: 2,
      nodeId: "queue",
      type: "node.status.changed",
      status: "completed",
      log: "Enqueued",
    },
    {
      seq: 3,
      nodeId: "worker",
      type: "node.status.changed",
      status: "completed",
      log: "Finished",
    },
  ],
  assertions: [
    "run ends completed on success path",
    "failure at worker is visible in graph and logs",
    "retry creates a new attempt and preserves audit history",
  ],
};

function createMockState(overrides: Partial<LabState> = {}): LabState {
  return {
    status: "idle",
    attempt: 1,
    cursor: 0,
    nodes: { api: "idle", queue: "idle", worker: "idle" },
    activeEdgeId: null,
    failureArmed: false,
    failedNodeId: null,
    logs: [],
    events: [],
    console: [],
    startedAt: null,
    finishedAt: null,
    stepDurations: {},
    ...overrides,
  };
}

describe("lab-derive: getChecklist", () => {
  it("returns all assertions as unpassed in initial idle state", () => {
    const state = createMockState();
    const checklist = getChecklist(mockManifest, state);

    expect(checklist).toHaveLength(3);
    expect(checklist.every((c) => !c.passed)).toBe(true);
    expect(checklist[0].text).toBe("run ends completed on success path");
  });

  it("ticks 'run ends completed on success path' when status is completed on attempt 1", () => {
    const state = createMockState({
      status: "completed",
      attempt: 1,
    });
    const checklist = getChecklist(mockManifest, state);

    expect(checklist[0].passed).toBe(true);
    expect(checklist[1].passed).toBe(false);
    expect(checklist[2].passed).toBe(false);
  });

  it("does not tick 'success path' if status is completed but attempt >= 2", () => {
    const state = createMockState({
      status: "completed",
      attempt: 2,
    });
    const checklist = getChecklist(mockManifest, state);

    expect(checklist[0].passed).toBe(false);
  });

  it("ticks 'failure at worker is visible...' once an ERROR log exists", () => {
    const state = createMockState({
      status: "failed",
      failedNodeId: "worker",
      logs: [
        {
          seq: 1,
          level: "INFO",
          nodeId: "api",
          message: "Accepted",
          attempt: 1,
          at: 1000,
        },
        {
          seq: 2,
          level: "ERROR",
          nodeId: "worker",
          message: "ERR_TIMEOUT",
          attempt: 1,
          at: 1500,
        },
      ],
    });
    const checklist = getChecklist(mockManifest, state);

    expect(checklist[0].passed).toBe(false);
    expect(checklist[1].passed).toBe(true);
    expect(checklist[2].passed).toBe(false);
  });

  it("ticks 'retry creates a new attempt...' once attempt >= 2 and status is completed", () => {
    const state = createMockState({
      status: "completed",
      attempt: 2,
      logs: [
        {
          seq: 1,
          level: "ERROR",
          nodeId: "worker",
          message: "ERR_TIMEOUT",
          attempt: 1,
          at: 1500,
        },
        {
          seq: 2,
          level: "INFO",
          nodeId: "worker",
          message: "Success",
          attempt: 2,
          at: 2500,
        },
      ],
    });
    const checklist = getChecklist(mockManifest, state);

    expect(checklist[0].passed).toBe(false);
    expect(checklist[1].passed).toBe(true);
    expect(checklist[2].passed).toBe(true);
  });

  it("does not tick 'retry creates a new attempt...' if attempt >= 2 but status is still running or failed", () => {
    const runningState = createMockState({
      status: "running",
      attempt: 2,
    });
    expect(getChecklist(mockManifest, runningState)[2].passed).toBe(false);

    const failedState = createMockState({
      status: "failed",
      attempt: 2,
    });
    expect(getChecklist(mockManifest, failedState)[2].passed).toBe(false);
  });
});

describe("lab-derive: mapRunStatusToJobStatus", () => {
  it("maps idle to queued", () => {
    expect(mapRunStatusToJobStatus("idle")).toBe("queued");
  });

  it("maps running and paused to running", () => {
    expect(mapRunStatusToJobStatus("running")).toBe("running");
    expect(mapRunStatusToJobStatus("paused")).toBe("running");
  });

  it("maps completed to completed", () => {
    expect(mapRunStatusToJobStatus("completed")).toBe("completed");
  });

  it("maps failed to failed", () => {
    expect(mapRunStatusToJobStatus("failed")).toBe("failed");
  });
});

describe("lab-derive: getSimulatedJobRow", () => {
  it("derives queued job row for initial state", () => {
    const state = createMockState();
    const row = getSimulatedJobRow(state, 1000);

    expect(row.id).toBe("job-1");
    expect(row.status).toBe("queued");
    expect(row.attempt).toBe(1);
    expect(row.updated_at).toBe(new Date(1000).toISOString());
  });

  it("updates status to running and tracks event timestamp", () => {
    const state = createMockState({
      status: "running",
      startedAt: 1000,
      events: [
        {
          seq: 1,
          type: "run.started",
          attempt: 1,
          at: 1000,
        },
        {
          seq: 2,
          type: "node.status.changed",
          nodeId: "api",
          status: "running",
          attempt: 1,
          at: 1200,
        },
      ],
    });
    const row = getSimulatedJobRow(state);

    expect(row.id).toBe("job-1");
    expect(row.status).toBe("running");
    expect(row.attempt).toBe(1);
    expect(row.updated_at).toBe(new Date(1200).toISOString());
  });

  it("reflects attempt >= 2 and failed status correctly", () => {
    const state = createMockState({
      status: "failed",
      attempt: 2,
      failedNodeId: "worker",
      finishedAt: 3000,
    });
    const row = getSimulatedJobRow(state);

    expect(row.id).toBe("job-2");
    expect(row.status).toBe("failed");
    expect(row.attempt).toBe(2);
    expect(row.updated_at).toBe(new Date(3000).toISOString());
  });
});

describe("lab-derive: getMetrics", () => {
  it("calculates metrics for completed run", () => {
    const state = createMockState({
      status: "completed",
      cursor: 3,
      startedAt: 1000,
      finishedAt: 2500,
      stepDurations: {
        api: 300,
        queue: 400,
        worker: 800,
      },
      logs: [
        {
          seq: 1,
          level: "INFO",
          nodeId: "api",
          message: "ok",
          attempt: 1,
          at: 1300,
        },
      ],
    });

    const metrics = getMetrics(mockManifest, state);

    expect(metrics.totalDurationMs).toBe(1500);
    expect(metrics.stepsDone).toBe(3);
    expect(metrics.totalSteps).toBe(3);
    expect(metrics.failureCount).toBe(0);
    expect(metrics.retryCount).toBe(0);
    expect(metrics.nodeDurations).toEqual([
      { nodeId: "api", label: "API Gateway", durationMs: 300 },
      { nodeId: "queue", label: "pg-boss Queue", durationMs: 400 },
      { nodeId: "worker", label: "Background Worker", durationMs: 800 },
    ]);
  });

  it("calculates failures and retries accurately", () => {
    const state = createMockState({
      status: "failed",
      attempt: 3,
      cursor: 1,
      logs: [
        {
          seq: 1,
          level: "ERROR",
          nodeId: "worker",
          message: "Timeout",
          attempt: 1,
          at: 2000,
        },
        {
          seq: 2,
          level: "ERROR",
          nodeId: "worker",
          message: "Timeout",
          attempt: 2,
          at: 4000,
        },
      ],
    });

    const metrics = getMetrics(mockManifest, state);
    expect(metrics.failureCount).toBe(2);
    expect(metrics.retryCount).toBe(2);
    expect(metrics.stepsDone).toBe(1);
  });

  it("calculates queuedCount and successRate correctly including 0 attempts", () => {
    // 0 finished attempts (idle state)
    const idleState = createMockState({
      status: "idle",
      attempt: 1,
      nodes: { api: "idle", queue: "idle", worker: "idle" },
    });
    const idleMetrics = getMetrics(mockManifest, idleState);
    expect(idleMetrics.queuedCount).toBe(1);
    expect(idleMetrics.successRate).toBeNull();

    // 1 completed attempt
    const completedState = createMockState({
      status: "completed",
      attempt: 1,
      nodes: { api: "completed", queue: "completed", worker: "completed" },
    });
    const completedMetrics = getMetrics(mockManifest, completedState);
    expect(completedMetrics.queuedCount).toBe(0);
    expect(completedMetrics.successRate).toBe(100);

    // 1 failed attempt
    const failedState = createMockState({
      status: "failed",
      attempt: 1,
      nodes: { api: "completed", queue: "idle", worker: "failed" },
    });
    const failedMetrics = getMetrics(mockManifest, failedState);
    expect(failedMetrics.queuedCount).toBe(1);
    expect(failedMetrics.successRate).toBe(0);

    // 2 attempts: 1 failed, 1 completed (50%)
    const retryCompletedState = createMockState({
      status: "completed",
      attempt: 2,
      nodes: { api: "completed", queue: "completed", worker: "completed" },
      events: [
        { seq: 1, type: "run.started", attempt: 1, at: 1000 },
        { seq: 2, type: "run.failed", attempt: 1, at: 2000 },
        { seq: 3, type: "run.retried", attempt: 2, at: 2500 },
        { seq: 4, type: "run.completed", attempt: 2, at: 4000 },
      ],
    });
    const retryMetrics = getMetrics(mockManifest, retryCompletedState);
    expect(retryMetrics.queuedCount).toBe(0);
    expect(retryMetrics.successRate).toBe(50);
  });
});

describe("lab-derive: getStepTimeline", () => {
  it("derives idle state timeline: all steps pending with no timestamp", () => {
    const state = createMockState({ status: "idle" });
    const timeline = getStepTimeline(mockManifest, state);

    expect(timeline).toHaveLength(3);
    expect(timeline[0]).toEqual({
      seq: 1,
      nodeId: "api",
      label: "Accepted",
      state: "pending",
      at: undefined,
    });
    expect(timeline[1]).toEqual({
      seq: 2,
      nodeId: "queue",
      label: "Enqueued",
      state: "pending",
      at: undefined,
    });
    expect(timeline[2]).toEqual({
      seq: 3,
      nodeId: "worker",
      label: "Finished",
      state: "pending",
      at: undefined,
    });
  });

  it("derives mid-run timeline: past steps done, current step running, next pending", () => {
    const state = createMockState({
      status: "running",
      cursor: 1,
      startedAt: 1000,
      logs: [
        { seq: 1, level: "INFO", nodeId: "api", message: "Accepted", attempt: 1, at: 1200 },
      ],
      events: [
        { seq: 1, type: "run.started", attempt: 1, at: 1000 },
        { seq: 2, type: "node.status.changed", nodeId: "api", status: "completed", attempt: 1, at: 1200 },
      ],
    });
    const timeline = getStepTimeline(mockManifest, state);

    expect(timeline).toHaveLength(3);
    expect(timeline[0]).toEqual({
      seq: 1,
      nodeId: "api",
      label: "Accepted",
      state: "done",
      at: 1200,
    });
    expect(timeline[1]).toEqual({
      seq: 2,
      nodeId: "queue",
      label: "Enqueued",
      state: "running",
      at: 1200,
    });
    expect(timeline[2]).toEqual({
      seq: 3,
      nodeId: "worker",
      label: "Finished",
      state: "pending",
      at: undefined,
    });
  });

  it("derives completed timeline: all steps done with timestamps", () => {
    const state = createMockState({
      status: "completed",
      cursor: 3,
      startedAt: 1000,
      logs: [
        { seq: 1, level: "INFO", nodeId: "api", message: "Accepted", attempt: 1, at: 1100 },
        { seq: 2, level: "INFO", nodeId: "queue", message: "Enqueued", attempt: 1, at: 1300 },
        { seq: 3, level: "INFO", nodeId: "worker", message: "Finished", attempt: 1, at: 1600 },
      ],
    });
    const timeline = getStepTimeline(mockManifest, state);

    expect(timeline).toHaveLength(3);
    expect(timeline[0].state).toBe("done");
    expect(timeline[0].at).toBe(1100);
    expect(timeline[1].state).toBe("done");
    expect(timeline[1].at).toBe(1300);
    expect(timeline[2].state).toBe("done");
    expect(timeline[2].at).toBe(1600);
  });

  it("derives failed timeline: prior steps done, failing step failed, subsequent pending", () => {
    const state = createMockState({
      status: "failed",
      cursor: 1,
      failedNodeId: "queue",
      startedAt: 1000,
      logs: [
        { seq: 1, level: "INFO", nodeId: "api", message: "Accepted", attempt: 1, at: 1100 },
        { seq: 2, level: "ERROR", nodeId: "queue", message: "ERR_QUEUE_FULL", attempt: 1, at: 1400 },
      ],
      events: [
        { seq: 1, type: "run.started", attempt: 1, at: 1000 },
        { seq: 2, type: "node.status.changed", nodeId: "api", status: "completed", attempt: 1, at: 1100 },
        { seq: 3, type: "run.failed", nodeId: "queue", attempt: 1, at: 1400 },
      ],
    });
    const timeline = getStepTimeline(mockManifest, state);

    expect(timeline).toHaveLength(3);
    expect(timeline[0].state).toBe("done");
    expect(timeline[0].at).toBe(1100);
    expect(timeline[1].state).toBe("failed");
    expect(timeline[1].at).toBe(1400);
    expect(timeline[2].state).toBe("pending");
    expect(timeline[2].at).toBeUndefined();
  });
});

describe("lab-derive: getNodeElapsedSeconds", () => {
  it("returns null for idle or queued nodes", () => {
    const state = createMockState({
      nodes: { api: "idle", queue: "queued", worker: "idle" },
    });
    expect(getNodeElapsedSeconds(state, "api")).toBeNull();
    expect(getNodeElapsedSeconds(state, "queue")).toBeNull();
    expect(getNodeElapsedTime(state, "worker")).toBeNull();
  });

  it("returns duration in seconds from stepDurations for completed nodes", () => {
    const state = createMockState({
      nodes: { api: "completed", queue: "completed", worker: "idle" },
      stepDurations: {
        api: 3400,
        queue: 12000,
      },
    });
    expect(getNodeElapsedSeconds(state, "api")).toBe(3);
    expect(getNodeElapsedSeconds(state, "queue")).toBe(12);
  });

  it("computes elapsed seconds for currently running node", () => {
    const state = createMockState({
      status: "running",
      startedAt: 10000,
      nodes: { api: "running", queue: "idle", worker: "idle" },
      events: [{ seq: 1, type: "run.started", attempt: 1, at: 10000 }],
    });
    // now = 22000 => 12 seconds elapsed
    expect(getNodeElapsedSeconds(state, "api", 22000)).toBe(12);
  });

  it("formats time correctly using formatTimeHHmmss", () => {
    expect(formatTimeHHmmss(undefined)).toBe("");
    expect(formatTimeHHmmss(0)).toBe("");
    // A concrete timestamp
    const date = new Date(2026, 0, 1, 14, 5, 9);
    expect(formatTimeHHmmss(date.getTime())).toBe("14:05:09");
  });
});

