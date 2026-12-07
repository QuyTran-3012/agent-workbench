import { describe, expect, it } from "vitest";
import type { LabState } from "@/modules/engineering-studio/lab/engine";
import { getControlState } from "./lab-controls";

function makeMockState(overrides: Partial<LabState> = {}): LabState {
  return {
    status: "idle",
    attempt: 1,
    cursor: 0,
    nodes: { api: "idle" },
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

describe("getControlState", () => {
  it("when idle: can start, inject failure, but cannot next, pause, resume, retry, or reset", () => {
    const state = makeMockState({ status: "idle" });
    const controlsAuto = getControlState(state, false);
    const controlsStep = getControlState(state, true);

    expect(controlsAuto.canStart).toBe(true);
    expect(controlsAuto.canNext).toBe(false);
    expect(controlsAuto.canPause).toBe(false);
    expect(controlsAuto.canResume).toBe(false);
    expect(controlsAuto.canRetry).toBe(false);
    expect(controlsAuto.canInjectFailure).toBe(true);
    expect(controlsAuto.canReset).toBe(false);

    // In idle, step mode does not enable next
    expect(controlsStep.canStart).toBe(true);
    expect(controlsStep.canNext).toBe(false);
  });

  it("when running in auto mode (stepMode = false): can pause, inject failure, reset; cannot start, next, resume, retry", () => {
    const state = makeMockState({ status: "running" });
    const controls = getControlState(state, false);

    expect(controls.canStart).toBe(false);
    expect(controls.canNext).toBe(false);
    expect(controls.canPause).toBe(true);
    expect(controls.canResume).toBe(false);
    expect(controls.canRetry).toBe(false);
    expect(controls.canInjectFailure).toBe(true);
    expect(controls.canReset).toBe(true);
  });

  it("when running in step mode (stepMode = true): next is enabled", () => {
    const state = makeMockState({ status: "running" });
    const controls = getControlState(state, true);

    expect(controls.canStart).toBe(false);
    expect(controls.canNext).toBe(true);
    expect(controls.canPause).toBe(true);
    expect(controls.canResume).toBe(false);
    expect(controls.canRetry).toBe(false);
    expect(controls.canInjectFailure).toBe(true);
    expect(controls.canReset).toBe(true);
  });

  it("when paused: next is enabled in both auto and step mode; can resume, inject failure, reset", () => {
    const state = makeMockState({ status: "paused" });
    const controlsAuto = getControlState(state, false);
    const controlsStep = getControlState(state, true);

    expect(controlsAuto.canNext).toBe(true);
    expect(controlsAuto.canResume).toBe(true);
    expect(controlsAuto.canPause).toBe(false);
    expect(controlsAuto.canStart).toBe(false);
    expect(controlsAuto.canRetry).toBe(false);
    expect(controlsAuto.canInjectFailure).toBe(true);
    expect(controlsAuto.canReset).toBe(true);

    expect(controlsStep.canNext).toBe(true);
    expect(controlsStep.canResume).toBe(true);
  });

  it("when failed: can retry and reset; cannot start, next, pause, resume, or inject failure", () => {
    const state = makeMockState({ status: "failed", failedNodeId: "worker" });
    const controls = getControlState(state, false);

    expect(controls.canStart).toBe(false);
    expect(controls.canNext).toBe(false);
    expect(controls.canPause).toBe(false);
    expect(controls.canResume).toBe(false);
    expect(controls.canRetry).toBe(true);
    expect(controls.canInjectFailure).toBe(false);
    expect(controls.canReset).toBe(true);
  });

  it("when completed: can reset; cannot start, next, pause, resume, retry, or inject failure", () => {
    const state = makeMockState({ status: "completed" });
    const controls = getControlState(state, false);

    expect(controls.canStart).toBe(false);
    expect(controls.canNext).toBe(false);
    expect(controls.canPause).toBe(false);
    expect(controls.canResume).toBe(false);
    expect(controls.canRetry).toBe(false);
    expect(controls.canInjectFailure).toBe(false);
    expect(controls.canReset).toBe(true);
  });

  it("when failure is already armed: inject failure is disabled", () => {
    const state = makeMockState({ status: "running", failureArmed: true });
    const controls = getControlState(state, false);

    expect(controls.canInjectFailure).toBe(false);
  });
});
