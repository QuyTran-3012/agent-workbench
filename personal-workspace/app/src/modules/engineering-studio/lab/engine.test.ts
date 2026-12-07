import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createLabState, reduceLab } from "./engine";
import { parseLabManifest, type LabManifest } from "./manifest";

describe("lab engine", () => {
  const realManifestPath = path.resolve(
    process.cwd(),
    "content/engineering-studio/labs/22-event-driven.json"
  );
  const raw = fs.readFileSync(realManifestPath, "utf-8");
  const manifest: LabManifest = parseLabManifest(JSON.parse(raw));

  it("happy path start -> 6x next ends completed with api..ui all completed and activeEdge following e1..e5", () => {
    let state = createLabState(manifest);
    expect(state.status).toBe("idle");
    expect(state.attempt).toBe(1);
    expect(state.cursor).toBe(0);
    expect(state.activeEdgeId).toBeNull();
    for (const node of manifest.nodes) {
      expect(state.nodes[node.id]).toBe("idle");
    }

    // start action
    state = reduceLab(manifest, state, { type: "start", now: 1000 });
    expect(state.status).toBe("running");
    expect(state.startedAt).toBe(1000);
    expect(state.nodes.api).toBe("running");
    expect(state.events).toHaveLength(1);
    expect(state.events[0]).toMatchObject({
      seq: 1,
      type: "run.started",
      attempt: 1,
      at: 1000,
    });

    // Step 1: api -> completed, activeEdge: e1, db: running
    state = reduceLab(manifest, state, { type: "next", now: 1100 });
    expect(state.nodes.api).toBe("completed");
    expect(state.activeEdgeId).toBe("e1");
    expect(state.nodes.db).toBe("running");
    expect(state.cursor).toBe(1);

    // Step 2: db -> completed, activeEdge: e2, queue: running
    state = reduceLab(manifest, state, { type: "next", now: 1200 });
    expect(state.nodes.db).toBe("completed");
    expect(state.activeEdgeId).toBe("e2");
    expect(state.nodes.queue).toBe("running");
    expect(state.cursor).toBe(2);

    // Step 3: queue -> completed, activeEdge: e3, worker: running
    state = reduceLab(manifest, state, { type: "next", now: 1300 });
    expect(state.nodes.queue).toBe("completed");
    expect(state.activeEdgeId).toBe("e3");
    expect(state.nodes.worker).toBe("running");
    expect(state.cursor).toBe(3);

    // Step 4: worker -> completed, activeEdge: e4, sse: running
    state = reduceLab(manifest, state, { type: "next", now: 1400 });
    expect(state.nodes.worker).toBe("completed");
    expect(state.activeEdgeId).toBe("e4");
    expect(state.nodes.sse).toBe("running");
    expect(state.cursor).toBe(4);

    // Step 5: sse -> completed, activeEdge: e5, ui: running
    state = reduceLab(manifest, state, { type: "next", now: 1500 });
    expect(state.nodes.sse).toBe("completed");
    expect(state.activeEdgeId).toBe("e5");
    expect(state.nodes.ui).toBe("running");
    expect(state.cursor).toBe(5);

    // Step 6: ui -> completed, activeEdge: null, status: completed
    state = reduceLab(manifest, state, { type: "next", now: 1600 });
    expect(state.status).toBe("completed");
    expect(state.finishedAt).toBe(1600);
    expect(state.activeEdgeId).toBeNull();
    expect(state.cursor).toBe(6);

    // Verify all nodes are completed
    expect(state.nodes.api).toBe("completed");
    expect(state.nodes.db).toBe("completed");
    expect(state.nodes.queue).toBe("completed");
    expect(state.nodes.worker).toBe("completed");
    expect(state.nodes.sse).toBe("completed");
    expect(state.nodes.ui).toBe("completed");

    // Check stepDurations
    expect(state.stepDurations.api).toBe(100);
    expect(state.stepDurations.db).toBe(100);
    expect(state.stepDurations.queue).toBe(100);
    expect(state.stepDurations.worker).toBe(100);
    expect(state.stepDurations.sse).toBe(100);
    expect(state.stepDurations.ui).toBe(100);

    // Check event sequence continuity
    for (let i = 0; i < state.events.length; i++) {
      expect(state.events[i].seq).toBe(i + 1);
    }

    // Check log sequence continuity and final log
    for (let i = 0; i < state.logs.length; i++) {
      expect(state.logs[i].seq).toBe(i + 1);
    }
    expect(state.logs[state.logs.length - 1].message).toBe("Run completed");
  });

  it("inject_failure then run -> worker failed, ERROR log, status failed", () => {
    let state = createLabState(manifest);

    // Arm failure before starting
    state = reduceLab(manifest, state, { type: "inject_failure", now: 500 });
    expect(state.failureArmed).toBe(true);
    expect(state.logs).toHaveLength(1);
    expect(state.logs[0]).toMatchObject({
      level: "WARN",
      nodeId: "worker",
      message: "Failure armed at worker",
    });

    state = reduceLab(manifest, state, { type: "start", now: 1000 });
    // Steps 1, 2, 3: api, db, queue
    state = reduceLab(manifest, state, { type: "next", now: 1100 });
    state = reduceLab(manifest, state, { type: "next", now: 1200 });
    state = reduceLab(manifest, state, { type: "next", now: 1300 });

    // Step 4 is worker (failure point)
    expect(state.cursor).toBe(3);
    state = reduceLab(manifest, state, { type: "next", now: 1400 });

    expect(state.status).toBe("failed");
    expect(state.failedNodeId).toBe("worker");
    expect(state.nodes.worker).toBe("failed");
    expect(state.activeEdgeId).toBeNull();
    expect(state.cursor).toBe(3); // cursor unchanged

    const errorLog = state.logs.find((l) => l.level === "ERROR");
    expect(errorLog).toBeDefined();
    expect(errorLog?.nodeId).toBe("worker");
    expect(errorLog?.message).toBe("SIMULATED_TIMEOUT");

    const failEvent = state.events.find((e) => e.type === "run.failed");
    expect(failEvent).toBeDefined();
    expect(failEvent?.nodeId).toBe("worker");
  });

  it("retry -> attempt 2, worker retrying, then finishing completes and old ERROR log is still there", () => {
    let state = createLabState(manifest);
    state = reduceLab(manifest, state, { type: "inject_failure", now: 500 });
    state = reduceLab(manifest, state, { type: "start", now: 1000 });
    state = reduceLab(manifest, state, { type: "next", now: 1100 });
    state = reduceLab(manifest, state, { type: "next", now: 1200 });
    state = reduceLab(manifest, state, { type: "next", now: 1300 });
    state = reduceLab(manifest, state, { type: "next", now: 1400 }); // worker fails

    expect(state.status).toBe("failed");
    expect(state.nodes.worker).toBe("failed");

    // Retry
    state = reduceLab(manifest, state, { type: "retry", now: 2000 });
    expect(state.status).toBe("running");
    expect(state.attempt).toBe(2);
    expect(state.failureArmed).toBe(false);
    expect(state.nodes.worker).toBe("retrying");
    expect(state.cursor).toBe(3); // cursor still 3 to re-run worker step

    const retryLog = state.logs.find((l) => l.message === "Retry attempt 2");
    expect(retryLog).toMatchObject({
      level: "WARN",
      attempt: 2,
    });

    const retryEvent = state.events.find((e) => e.type === "run.retried");
    expect(retryEvent).toMatchObject({
      attempt: 2,
    });

    // Step 4 (worker) re-runs successfully
    state = reduceLab(manifest, state, { type: "next", now: 2100 });
    expect(state.nodes.worker).toBe("completed");
    expect(state.activeEdgeId).toBe("e4");
    expect(state.nodes.sse).toBe("running");

    // Step 5 (sse) and Step 6 (ui)
    state = reduceLab(manifest, state, { type: "next", now: 2200 });
    state = reduceLab(manifest, state, { type: "next", now: 2300 });

    expect(state.status).toBe("completed");
    expect(state.nodes.worker).toBe("completed");
    expect(state.nodes.sse).toBe("completed");
    expect(state.nodes.ui).toBe("completed");

    // Old ERROR log must still be in the log audit trail
    const oldErrorLog = state.logs.find(
      (l) => l.level === "ERROR" && l.message === "SIMULATED_TIMEOUT"
    );
    expect(oldErrorLog).toBeDefined();
    expect(oldErrorLog?.attempt).toBe(1);
  });

  it("pause blocks tick but allows next", () => {
    let state = createLabState(manifest);
    state = reduceLab(manifest, state, { type: "start", now: 1000 });

    // In running state, tick works
    const tickedState = reduceLab(manifest, state, { type: "tick", now: 1100 });
    expect(tickedState).not.toBe(state);
    expect(tickedState.cursor).toBe(1);

    // Pause state
    const pausedState = reduceLab(manifest, tickedState, {
      type: "pause",
      now: 1200,
    });
    expect(pausedState.status).toBe("paused");

    // In paused state, tick is blocked and returns the same reference
    const blockedTick = reduceLab(manifest, pausedState, {
      type: "tick",
      now: 1300,
    });
    expect(blockedTick).toBe(pausedState);
    expect(blockedTick.cursor).toBe(1);

    // In paused state, next is allowed
    const nextWhilePaused = reduceLab(manifest, pausedState, {
      type: "next",
      now: 1400,
    });
    expect(nextWhilePaused).not.toBe(pausedState);
    expect(nextWhilePaused.cursor).toBe(2);
    expect(nextWhilePaused.status).toBe("paused"); // status remains paused

    // Resume restores running
    const resumedState = reduceLab(manifest, nextWhilePaused, {
      type: "resume",
      now: 1500,
    });
    expect(resumedState.status).toBe("running");
  });

  it("invalid actions return the same reference", () => {
    const idleState = createLabState(manifest);

    // start is only from idle
    const started = reduceLab(manifest, idleState, { type: "start", now: 1000 });
    expect(reduceLab(manifest, started, { type: "start", now: 1050 })).toBe(started);

    // pause/resume invalid transitions
    expect(reduceLab(manifest, idleState, { type: "pause", now: 1000 })).toBe(idleState);
    expect(reduceLab(manifest, idleState, { type: "resume", now: 1000 })).toBe(idleState);
    expect(reduceLab(manifest, started, { type: "resume", now: 1050 })).toBe(started);

    // retry only from failed
    expect(reduceLab(manifest, idleState, { type: "retry", now: 1000 })).toBe(idleState);
    expect(reduceLab(manifest, started, { type: "retry", now: 1050 })).toBe(started);

    // reset not allowed from idle
    expect(reduceLab(manifest, idleState, { type: "reset", now: 1000 })).toBe(idleState);

    // next/tick not allowed from idle
    expect(reduceLab(manifest, idleState, { type: "next", now: 1000 })).toBe(idleState);
    expect(reduceLab(manifest, idleState, { type: "tick", now: 1000 })).toBe(idleState);

    // action not in allowedActions
    const restrictedManifest: LabManifest = {
      ...manifest,
      allowedActions: ["start"],
    };
    expect(
      reduceLab(restrictedManifest, idleState, { type: "next", now: 1000 })
    ).toBe(idleState);
  });

  it("reset restores initial nodes and emits run.reset", () => {
    let state = createLabState(manifest);
    state = reduceLab(manifest, state, { type: "start", now: 1000 });
    state = reduceLab(manifest, state, { type: "next", now: 1100 });
    state = reduceLab(manifest, state, { type: "next", now: 1200 });

    expect(state.cursor).toBe(2);
    expect(state.nodes.api).toBe("completed");
    expect(state.logs.length).toBeGreaterThan(0);

    const resetState = reduceLab(manifest, state, { type: "reset", now: 2000 });
    expect(resetState.status).toBe("idle");
    expect(resetState.cursor).toBe(0);
    expect(resetState.attempt).toBe(1);
    expect(resetState.activeEdgeId).toBeNull();
    expect(resetState.logs).toEqual([]);
    expect(resetState.console).toEqual([]);
    expect(resetState.stepDurations).toEqual({});

    for (const node of manifest.nodes) {
      expect(resetState.nodes[node.id]).toBe("idle");
    }

    expect(resetState.events).toEqual([
      {
        seq: 1,
        type: "run.reset",
        attempt: 1,
        at: 2000,
      },
    ]);
  });

  it("appends console lines with stepSeq and attempt when steps are applied", () => {
    const manifestWithConsole: LabManifest = {
      ...manifest,
      steps: manifest.steps.map((step) => {
        if (step.seq === 1) {
          return { ...step, console: ["Listening on :3000", "Handled POST /jobs"] };
        }
        if (step.seq === 2) {
          return { ...step, console: ["INSERT INTO jobs VALUES (...)"] };
        }
        return step;
      }),
    };

    let state = createLabState(manifestWithConsole);
    expect(state.console).toEqual([]);

    state = reduceLab(manifestWithConsole, state, { type: "start", now: 1000 });
    expect(state.console).toEqual([]);

    // Step 1 applied
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1100 });
    expect(state.console).toEqual([
      {
        seq: 1,
        stepSeq: 1,
        text: "Listening on :3000",
        attempt: 1,
        at: 1100,
      },
      {
        seq: 2,
        stepSeq: 1,
        text: "Handled POST /jobs",
        attempt: 1,
        at: 1100,
      },
    ]);

    // Step 2 applied
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1200 });
    expect(state.console).toHaveLength(3);
    expect(state.console?.[2]).toEqual({
      seq: 3,
      stepSeq: 2,
      text: "INSERT INTO jobs VALUES (...)",
      attempt: 1,
      at: 1200,
    });
  });

  it("reset clears console stream", () => {
    const manifestWithConsole: LabManifest = {
      ...manifest,
      steps: manifest.steps.map((step) => ({
        ...step,
        console: [`output-${step.seq}`],
      })),
    };

    let state = createLabState(manifestWithConsole);
    state = reduceLab(manifestWithConsole, state, { type: "start", now: 1000 });
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1100 });
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1200 });
    expect(state.console?.length).toBe(2);

    const resetState = reduceLab(manifestWithConsole, state, { type: "reset", now: 2000 });
    expect(resetState.console).toEqual([]);
  });

  it("retry preserves earlier console lines and marks new ones with the new attempt", () => {
    const manifestWithConsole: LabManifest = {
      ...manifest,
      steps: manifest.steps.map((step) => ({
        ...step,
        console: [`output-step-${step.seq}`],
      })),
    };

    let state = createLabState(manifestWithConsole);
    // Arm failure at worker (step 4)
    state = reduceLab(manifestWithConsole, state, { type: "inject_failure", now: 500 });
    state = reduceLab(manifestWithConsole, state, { type: "start", now: 1000 });
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1100 }); // api (seq 1)
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1200 }); // db (seq 2)
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1300 }); // queue (seq 3)

    expect(state.console).toHaveLength(3);
    expect(state.console?.every((c) => c.attempt === 1)).toBe(true);

    // Step 4 (worker) fails -> step is NOT applied, console lines not added
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 1400 });
    expect(state.status).toBe("failed");
    expect(state.console).toHaveLength(3);

    // Retry -> attempt 2
    state = reduceLab(manifestWithConsole, state, { type: "retry", now: 2000 });
    expect(state.attempt).toBe(2);
    // Earlier lines are still preserved!
    expect(state.console).toHaveLength(3);
    expect(state.console?.every((c) => c.attempt === 1)).toBe(true);

    // Re-run worker step 4 successfully
    state = reduceLab(manifestWithConsole, state, { type: "next", now: 2100 });
    expect(state.console).toHaveLength(4);
    expect(state.console?.[3]).toEqual({
      seq: 4,
      stepSeq: 4,
      text: "output-step-4",
      attempt: 2,
      at: 2100,
    });
  });
});
