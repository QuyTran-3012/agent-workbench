import type { LabManifest } from "./manifest";

export type NodeStatus =
  | "idle"
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "retrying";

export type RunStatus =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "failed";

export type LabLog = {
  seq: number;
  level: "INFO" | "WARN" | "ERROR";
  nodeId: string | null;
  message: string;
  attempt: number;
  at: number;
};

export type LabEvent = {
  seq: number;
  type:
    | "node.status.changed"
    | "edge.activated"
    | "run.started"
    | "run.completed"
    | "run.failed"
    | "run.retried"
    | "run.reset";
  nodeId?: string;
  edgeId?: string;
  status?: string;
  attempt: number;
  at: number;
};

export type LabConsoleLine = {
  seq: number;
  stepSeq: number;
  text: string;
  attempt: number;
  at: number;
};

export type LabState = {
  status: RunStatus;
  attempt: number;
  cursor: number;
  nodes: Record<string, NodeStatus>;
  activeEdgeId: string | null;
  failureArmed: boolean;
  failedNodeId: string | null;
  logs: LabLog[];
  events: LabEvent[];
  console?: LabConsoleLine[];
  startedAt: number | null;
  finishedAt: number | null;
  stepDurations: Record<string, number>;
};

export type LabAction = {
  type:
    | "start"
    | "next"
    | "tick"
    | "pause"
    | "resume"
    | "retry"
    | "inject_failure"
    | "reset";
  now: number;
};

export function createLabState(manifest: LabManifest): LabState {
  const nodes: Record<string, NodeStatus> = {};
  for (const node of manifest.nodes) {
    nodes[node.id] = "idle";
  }

  return {
    status: "idle",
    attempt: 1,
    cursor: 0,
    nodes,
    activeEdgeId: null,
    failureArmed: false,
    failedNodeId: null,
    logs: [],
    events: [],
    console: [],
    startedAt: null,
    finishedAt: null,
    stepDurations: {},
  };
}

export function reduceLab(
  manifest: LabManifest,
  state: LabState,
  action: LabAction
): LabState {
  const isActionAllowedInManifest =
    manifest.allowedActions.includes(action.type) ||
    (action.type === "tick" && manifest.allowedActions.includes("next"));

  if (!isActionAllowedInManifest) {
    return state;
  }

  switch (action.type) {
    case "start": {
      if (state.status !== "idle") {
        return state;
      }

      const nextNodes: Record<string, NodeStatus> = { ...state.nodes };
      const firstStep = manifest.steps[0];
      if (firstStep) {
        nextNodes[firstStep.nodeId] = "running";
      }

      const startEvent: LabEvent = {
        seq: state.events.length + 1,
        type: "run.started",
        attempt: state.attempt,
        at: action.now,
      };

      return {
        ...state,
        status: "running",
        startedAt: action.now,
        nodes: nextNodes,
        events: [...state.events, startEvent],
      };
    }

    case "pause": {
      if (state.status !== "running") {
        return state;
      }
      return {
        ...state,
        status: "paused",
      };
    }

    case "resume": {
      if (state.status !== "paused") {
        return state;
      }
      return {
        ...state,
        status: "running",
      };
    }

    case "inject_failure": {
      if (
        state.status !== "idle" &&
        state.status !== "running" &&
        state.status !== "paused"
      ) {
        return state;
      }

      const targetNodeId = manifest.failurePoints[0]?.nodeId ?? null;
      const targetLabel = targetNodeId ?? "unknown";
      const warnLog: LabLog = {
        seq: state.logs.length + 1,
        level: "WARN",
        nodeId: targetNodeId,
        message: `Failure armed at ${targetLabel}`,
        attempt: state.attempt,
        at: action.now,
      };

      return {
        ...state,
        failureArmed: true,
        logs: [...state.logs, warnLog],
      };
    }

    case "retry": {
      if (state.status !== "failed") {
        return state;
      }

      const nextAttempt = state.attempt + 1;
      const nextNodes: Record<string, NodeStatus> = { ...state.nodes };
      if (state.failedNodeId) {
        nextNodes[state.failedNodeId] = "retrying";
      }

      const retryLog: LabLog = {
        seq: state.logs.length + 1,
        level: "WARN",
        nodeId: state.failedNodeId,
        message: `Retry attempt ${nextAttempt}`,
        attempt: nextAttempt,
        at: action.now,
      };

      const retryEvent: LabEvent = {
        seq: state.events.length + 1,
        type: "run.retried",
        nodeId: state.failedNodeId ?? undefined,
        attempt: nextAttempt,
        at: action.now,
      };

      return {
        ...state,
        status: "running",
        attempt: nextAttempt,
        failureArmed: false,
        failedNodeId: null,
        nodes: nextNodes,
        logs: [...state.logs, retryLog],
        events: [...state.events, retryEvent],
      };
    }

    case "reset": {
      if (state.status === "idle") {
        return state;
      }

      const initial = createLabState(manifest);
      return {
        ...initial,
        events: [
          {
            seq: 1,
            type: "run.reset",
            attempt: 1,
            at: action.now,
          },
        ],
      };
    }

    case "next":
    case "tick": {
      if (action.type === "tick" && state.status !== "running") {
        return state;
      }
      if (
        action.type === "next" &&
        state.status !== "running" &&
        state.status !== "paused"
      ) {
        return state;
      }

      if (state.cursor >= manifest.steps.length) {
        return state;
      }

      const step = manifest.steps[state.cursor];
      const failurePoint = manifest.failurePoints.find(
        (fp) => fp.nodeId === step.nodeId
      );

      if (state.failureArmed && failurePoint) {
        const nextNodes: Record<string, NodeStatus> = {
          ...state.nodes,
          [step.nodeId]: "failed",
        };

        const errorLog: LabLog = {
          seq: state.logs.length + 1,
          level: "ERROR",
          nodeId: step.nodeId,
          message: failurePoint.errorCode,
          attempt: state.attempt,
          at: action.now,
        };

        const failEvent: LabEvent = {
          seq: state.events.length + 1,
          type: "run.failed",
          nodeId: step.nodeId,
          attempt: state.attempt,
          at: action.now,
        };

        return {
          ...state,
          status: "failed",
          failedNodeId: step.nodeId,
          activeEdgeId: null,
          nodes: nextNodes,
          logs: [...state.logs, errorLog],
          events: [...state.events, failEvent],
        };
      }

      const nextNodes: Record<string, NodeStatus> = {
        ...state.nodes,
        [step.nodeId]: step.status as NodeStatus,
      };

      const prevTime =
        state.events.length > 0
          ? state.events[state.events.length - 1].at
          : (state.startedAt ?? action.now);

      const nextStepDurations = {
        ...state.stepDurations,
        [step.nodeId]: action.now - prevTime,
      };

      const stepLog: LabLog = {
        seq: state.logs.length + 1,
        level: "INFO",
        nodeId: step.nodeId,
        message: step.log,
        attempt: state.attempt,
        at: action.now,
      };

      const nodeEvent: LabEvent = {
        seq: state.events.length + 1,
        type: "node.status.changed",
        nodeId: step.nodeId,
        status: step.status,
        attempt: state.attempt,
        at: action.now,
      };

      const currentConsole = state.console ?? [];
      const newConsoleLines: LabConsoleLine[] = (step.console ?? []).map(
        (text, index) => ({
          seq: currentConsole.length + index + 1,
          stepSeq: step.seq,
          text,
          attempt: state.attempt,
          at: action.now,
        })
      );

      const nextCursor = state.cursor + 1;
      const isLastStep = nextCursor >= manifest.steps.length;

      if (!isLastStep) {
        const nextStep = manifest.steps[nextCursor];
        nextNodes[nextStep.nodeId] = "running";

        const edge = manifest.edges.find(
          (e) => e.source === step.nodeId && e.target === nextStep.nodeId
        );
        const activeEdgeId = edge ? edge.id : null;

        const edgeEvent: LabEvent = {
          seq: state.events.length + 2,
          type: "edge.activated",
          edgeId: activeEdgeId ?? undefined,
          attempt: state.attempt,
          at: action.now,
        };

        return {
          ...state,
          cursor: nextCursor,
          activeEdgeId,
          nodes: nextNodes,
          stepDurations: nextStepDurations,
          logs: [...state.logs, stepLog],
          events: [...state.events, nodeEvent, edgeEvent],
          console: [...currentConsole, ...newConsoleLines],
        };
      }

      const completedLog: LabLog = {
        seq: state.logs.length + 2,
        level: "INFO",
        nodeId: null,
        message: "Run completed",
        attempt: state.attempt,
        at: action.now,
      };

      const completedEvent: LabEvent = {
        seq: state.events.length + 2,
        type: "run.completed",
        attempt: state.attempt,
        at: action.now,
      };

      return {
        ...state,
        status: "completed",
        cursor: nextCursor,
        finishedAt: action.now,
        activeEdgeId: null,
        nodes: nextNodes,
        stepDurations: nextStepDurations,
        logs: [...state.logs, stepLog, completedLog],
        events: [...state.events, nodeEvent, completedEvent],
        console: [...currentConsole, ...newConsoleLines],
      };
    }

    default:
      return state;
  }
}
