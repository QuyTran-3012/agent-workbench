import { describe, expect, it } from "vitest";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import {
  getChecklist,
  getSimulatedJobRow,
  getMetrics,
  mapRunStatusToJobStatus,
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
});
