import { describe, expect, it } from "vitest";
import { deriveStepperFrame } from "./stepper";
import type { StepperLab } from "./manifest";

describe("deriveStepperFrame", () => {
  const baseStateLab: StepperLab = {
    labId: "test-state-lab",
    lessonId: "01",
    title: "Event Loop State Lab",
    mode: "stepper",
    view: "state",
    panels: [
      { id: "call-stack", label: "Call Stack", kind: "stack" },
      { id: "microtask-queue", label: "Microtask Queue", kind: "queue" },
      { id: "task-queue", label: "Task Queue", kind: "queue" },
      { id: "scope", label: "Scope", kind: "kv" },
      { id: "counter", label: "Counter", kind: "value" },
    ],
    code: {
      language: "typescript",
      source: "console.log('1');\nsetTimeout(() => console.log('2'), 0);\nconsole.log('3');",
      highlight: {
        "1": [1],
        "2": [2],
        "3": [3],
      },
    },
    steps: [
      {
        seq: 1,
        note: "Start executing main script",
        console: ["1"],
        panels: {
          "call-stack": ["main()"],
          counter: "1",
          scope: { x: "10" },
        },
      },
      {
        seq: 2,
        note: "Schedule setTimeout callback",
        console: [],
        panels: {
          // call-stack updated, microtask-queue empty, task-queue updated
          "call-stack": ["main()", "setTimeout()"],
          "task-queue": ["cb()"],
        },
      },
      {
        seq: 3,
        note: "Log final statement",
        console: ["3"],
        panels: {
          "call-stack": ["main()"],
        },
      },
    ],
    assertions: ["Call stack becomes empty"],
  };

  it("resolves panel snapshots with unchanged panels carried forward and default empty values", () => {
    // Step 0
    const frame0 = deriveStepperFrame(baseStateLab, 0);
    expect(frame0.index).toBe(0);
    expect(frame0.isFirst).toBe(true);
    expect(frame0.isLast).toBe(false);
    expect(frame0.panels["call-stack"]).toEqual(["main()"]);
    expect(frame0.panels["microtask-queue"]).toEqual([]); // default empty
    expect(frame0.panels["task-queue"]).toEqual([]); // default empty
    expect(frame0.panels["scope"]).toEqual({ x: "10" });
    expect(frame0.panels["counter"]).toBe("1");

    // Step 1: microtask-queue, scope and counter should be carried forward
    const frame1 = deriveStepperFrame(baseStateLab, 1);
    expect(frame1.index).toBe(1);
    expect(frame1.panels["call-stack"]).toEqual(["main()", "setTimeout()"]);
    expect(frame1.panels["task-queue"]).toEqual(["cb()"]);
    expect(frame1.panels["microtask-queue"]).toEqual([]); // carried forward from default
    expect(frame1.panels["scope"]).toEqual({ x: "10" }); // carried forward from step 0
    expect(frame1.panels["counter"]).toBe("1"); // carried forward from step 0

    // Step 2: task-queue, scope, counter carried forward from previous steps
    const frame2 = deriveStepperFrame(baseStateLab, 2);
    expect(frame2.index).toBe(2);
    expect(frame2.isLast).toBe(true);
    expect(frame2.panels["call-stack"]).toEqual(["main()"]);
    expect(frame2.panels["task-queue"]).toEqual(["cb()"]); // carried forward from step 1
    expect(frame2.panels["counter"]).toBe("1"); // carried forward from step 0
  });

  it("accumulates console lines across steps with isNew flag indicating current step lines", () => {
    const frame0 = deriveStepperFrame(baseStateLab, 0);
    expect(frame0.consoleLines).toEqual([
      { seq: 1, text: "1", stepSeq: 1, isNew: true },
    ]);

    const frame1 = deriveStepperFrame(baseStateLab, 1);
    expect(frame1.consoleLines).toEqual([
      { seq: 1, text: "1", stepSeq: 1, isNew: false },
    ]);

    const frame2 = deriveStepperFrame(baseStateLab, 2);
    expect(frame2.consoleLines).toEqual([
      { seq: 1, text: "1", stepSeq: 1, isNew: false },
      { seq: 2, text: "3", stepSeq: 3, isNew: true },
    ]);
  });

  it("extracts highlight lines from code configuration", () => {
    const frame0 = deriveStepperFrame(baseStateLab, 0);
    expect(frame0.highlightLines).toEqual([1]);

    const frame1 = deriveStepperFrame(baseStateLab, 1);
    expect(frame1.highlightLines).toEqual([2]);

    const frame2 = deriveStepperFrame(baseStateLab, 2);
    expect(frame2.highlightLines).toEqual([3]);
  });

  it("clamps out-of-bounds indices gracefully", () => {
    const frameNegative = deriveStepperFrame(baseStateLab, -5);
    expect(frameNegative.index).toBe(0);

    const frameExcessive = deriveStepperFrame(baseStateLab, 99);
    expect(frameExcessive.index).toBe(2);
  });

  it("accumulates messages for sequence view with isCurrent flag", () => {
    const sequenceLab: StepperLab = {
      labId: "seq-lab",
      lessonId: "02",
      title: "OAuth Flow",
      mode: "stepper",
      view: "sequence",
      actors: [
        { id: "browser", label: "Browser" },
        { id: "api", label: "API Gateway" },
        { id: "auth", label: "Auth Server" },
      ],
      steps: [
        {
          seq: 1,
          note: "User clicks login",
          message: { from: "browser", to: "api", label: "GET /login", kind: "request" },
        },
        {
          seq: 2,
          note: "API forwards to Auth Server",
          message: { from: "api", to: "auth", label: "Authorize Request", kind: "request" },
        },
        {
          seq: 3,
          note: "Auth Server returns error",
          message: { from: "auth", to: "api", label: "401 Unauthorized", kind: "error" },
        },
      ],
      assertions: ["Auth handles 401"],
    };

    const frame0 = deriveStepperFrame(sequenceLab, 0);
    expect(frame0.messages).toHaveLength(1);
    expect(frame0.messages[0].isCurrent).toBe(true);

    const frame1 = deriveStepperFrame(sequenceLab, 1);
    expect(frame1.messages).toHaveLength(2);
    expect(frame1.messages[0].isCurrent).toBe(false);
    expect(frame1.messages[1].isCurrent).toBe(true);
    expect(frame1.messages[1].label).toBe("Authorize Request");

    const frame2 = deriveStepperFrame(sequenceLab, 2);
    expect(frame2.messages).toHaveLength(3);
    expect(frame2.messages[0].isCurrent).toBe(false);
    expect(frame2.messages[1].isCurrent).toBe(false);
    expect(frame2.messages[2].isCurrent).toBe(true);
    expect(frame2.messages[2].kind).toBe("error");
  });

  it("tracks state machine current state and fired events", () => {
    const smLab: StepperLab = {
      labId: "circuit-breaker-lab",
      lessonId: "03",
      title: "Circuit Breaker",
      mode: "stepper",
      view: "state-machine",
      initialState: "closed",
      states: [
        { id: "closed", label: "Closed", tone: "ok" },
        { id: "open", label: "Open", tone: "error" },
        { id: "half-open", label: "Half-Open", tone: "warn" },
      ],
      transitions: [
        { from: "closed", to: "open", event: "failure_threshold_exceeded" },
        { from: "open", to: "half-open", event: "cooldown_elapsed" },
      ],
      steps: [
        { seq: 1, note: "Initial normal operation", state: "closed" },
        { seq: 2, note: "Failures exceed threshold", state: "open", event: "failure_threshold_exceeded" },
        { seq: 3, note: "Cooldown timer triggers probe", state: "half-open", event: "cooldown_elapsed" },
      ],
      assertions: ["Transitions cycle through states"],
    };

    const frame0 = deriveStepperFrame(smLab, 0);
    expect(frame0.currentState).toBe("closed");
    expect(frame0.firedEvent).toBeNull();

    const frame1 = deriveStepperFrame(smLab, 1);
    expect(frame1.currentState).toBe("open");
    expect(frame1.firedEvent).toBe("failure_threshold_exceeded");

    const frame2 = deriveStepperFrame(smLab, 2);
    expect(frame2.currentState).toBe("half-open");
    expect(frame2.firedEvent).toBe("cooldown_elapsed");
  });

  it("accumulates timeline bars with isNew flag", () => {
    const timelineLab: StepperLab = {
      labId: "timeline-lab",
      lessonId: "04",
      title: "Frame Pipeline",
      mode: "stepper",
      view: "timeline",
      frameBudgetMs: 16.7,
      tracks: [
        { id: "main-thread", label: "Main Thread" },
        { id: "compositor", label: "Compositor" },
      ],
      steps: [
        {
          seq: 1,
          note: "JavaScript execution",
          bars: [{ track: "main-thread", start: 0, end: 5.2, label: "JS evaluate", tone: "ok" }],
        },
        {
          seq: 2,
          note: "Style & Layout calculation",
          bars: [{ track: "main-thread", start: 5.2, end: 12.0, label: "Recalc Style", tone: "warn" }],
        },
        {
          seq: 3,
          note: "Compositing on worker thread",
          bars: [{ track: "compositor", start: 12.0, end: 15.5, label: "Composite Layers", tone: "ok" }],
        },
      ],
      assertions: ["Completes within 16.7ms frame budget"],
    };

    const frame0 = deriveStepperFrame(timelineLab, 0);
    expect(frame0.bars).toHaveLength(1);
    expect(frame0.bars[0].isNew).toBe(true);

    const frame1 = deriveStepperFrame(timelineLab, 1);
    expect(frame1.bars).toHaveLength(2);
    expect(frame1.bars[0].isNew).toBe(false);
    expect(frame1.bars[1].isNew).toBe(true);
    expect(frame1.bars[1].label).toBe("Recalc Style");

    const frame2 = deriveStepperFrame(timelineLab, 2);
    expect(frame2.bars).toHaveLength(3);
    expect(frame2.bars[0].isNew).toBe(false);
    expect(frame2.bars[1].isNew).toBe(false);
    expect(frame2.bars[2].isNew).toBe(true);
    expect(frame2.bars[2].track).toBe("compositor");
  });
});
