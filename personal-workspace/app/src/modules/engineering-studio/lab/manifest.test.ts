import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseLabManifest, type StepperLab } from "./manifest";

describe("lab manifest", () => {
  const realManifestPath = path.resolve(
    process.cwd(),
    "content/engineering-studio/labs/22-event-driven.json"
  );

  it("parses the real 22-event-driven.json correctly", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const json = JSON.parse(raw);
    const manifest = parseLabManifest(json);

    expect(manifest.labId).toBe("lesson-22-event-driven");
    expect(manifest.lessonId).toBe("22");
    expect(manifest.mode).toBe("simulation");
    expect(manifest.nodes).toHaveLength(6);
    expect(manifest.edges).toHaveLength(5);
    expect(manifest.steps).toHaveLength(6);
    expect(manifest.steps[5].status).toBe("completed");

    // All nodes should have x and y coordinates
    for (const node of manifest.nodes) {
      expect(typeof node.x).toBe("number");
      expect(typeof node.y).toBe("number");
    }
  });

  it("manifest refinements reject a duplicate node id", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const json = JSON.parse(raw);
    json.nodes.push({
      id: "api",
      type: "api",
      label: "Duplicate API",
    });

    expect(() => parseLabManifest(json)).toThrow(/nodes\.6\.id.*Duplicate node id/);
  });

  it("manifest refinements reject a dangling edge", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const json = JSON.parse(raw);
    json.edges.push({
      id: "e-dangling",
      source: "api",
      target: "ghost-node",
    });

    expect(() => parseLabManifest(json)).toThrow(/edges\.5\.target.*references non-existent node/);
  });

  it("manifest refinements reject a dangling step or failure point", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const jsonWithDanglingStep = JSON.parse(raw);
    jsonWithDanglingStep.steps.push({
      seq: 7,
      nodeId: "unknown-node",
      type: "node.status.changed",
      status: "completed",
      log: "Unknown",
    });

    expect(() => parseLabManifest(jsonWithDanglingStep)).toThrow(
      /steps\.6\.nodeId.*references non-existent node/
    );

    const jsonWithDanglingFp = JSON.parse(raw);
    jsonWithDanglingFp.failurePoints.push({
      nodeId: "nonexistent-node",
      errorCode: "TEST_ERR",
    });

    expect(() => parseLabManifest(jsonWithDanglingFp)).toThrow(
      /failurePoints\.1\.nodeId.*references non-existent node/
    );
  });

  it("manifest refinements reject invalid step sequence", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const jsonBadStart = JSON.parse(raw);
    jsonBadStart.steps[0].seq = 2;
    expect(() => parseLabManifest(jsonBadStart)).toThrow(
      /steps\.0\.seq.*must start from 1/
    );

    const jsonNonIncreasing = JSON.parse(raw);
    jsonNonIncreasing.steps[1].seq = 1;
    expect(() => parseLabManifest(jsonNonIncreasing)).toThrow(
      /steps\.1\.seq.*must be strictly increasing/
    );
  });

  it("accepts optional step.console and lab code panel configuration", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const json = JSON.parse(raw);

    json.steps[0].console = ["POST /api/v1/jobs 200 OK", "Task scheduled"];
    json.code = {
      language: "typescript",
      source: "export async function handleJob() {\n  console.log('started');\n}",
      highlight: {
        "1": [1, 2],
      },
    };

    const manifest = parseLabManifest(json);
    expect(manifest.steps[0].console).toEqual([
      "POST /api/v1/jobs 200 OK",
      "Task scheduled",
    ]);
    expect(manifest.code).toBeDefined();
    expect(manifest.code?.language).toBe("typescript");
    expect(manifest.code?.source).toContain("handleJob");
    expect(manifest.code?.highlight?.["1"]).toEqual([1, 2]);
  });

  it("enforces console string length and count limits", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");

    // > 500 chars per line rejected
    const jsonLongLine = JSON.parse(raw);
    jsonLongLine.steps[0].console = ["a".repeat(501)];
    expect(() => parseLabManifest(jsonLongLine)).toThrow(/console\.0/);

    // exactly 500 chars accepted
    const jsonLimitLine = JSON.parse(raw);
    jsonLimitLine.steps[0].console = ["a".repeat(500)];
    expect(() => parseLabManifest(jsonLimitLine)).not.toThrow();

    // > 20 console lines per step rejected
    const jsonTooMany = JSON.parse(raw);
    jsonTooMany.steps[0].console = Array.from({ length: 21 }, (_, i) => `line ${i}`);
    expect(() => parseLabManifest(jsonTooMany)).toThrow(/console/);

    // exactly 20 console lines accepted
    const jsonMaxLines = JSON.parse(raw);
    jsonMaxLines.steps[0].console = Array.from({ length: 20 }, (_, i) => `line ${i}`);
    expect(() => parseLabManifest(jsonMaxLines)).not.toThrow();
  });

  it("enforces code source length limit", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");

    // > 8000 chars rejected
    const jsonLongSource = JSON.parse(raw);
    jsonLongSource.code = {
      language: "python",
      source: "x = 1\n".repeat(1500), // > 8000 chars
    };
    expect(() => parseLabManifest(jsonLongSource)).toThrow(/code\.source/);

    // <= 8000 chars accepted
    const jsonValidSource = JSON.parse(raw);
    jsonValidSource.code = {
      language: "python",
      source: "x = 1\n".repeat(1000), // 6000 chars
    };
    expect(() => parseLabManifest(jsonValidSource)).not.toThrow();
  });

  it("confirms original manifest without console and code is valid with undefined values", () => {
    const raw = fs.readFileSync(realManifestPath, "utf-8");
    const json = JSON.parse(raw);
    const manifest = parseLabManifest(json);

    expect(manifest.code).toBeUndefined();
    for (const step of manifest.steps) {
      expect(step.console).toBeUndefined();
    }
  });

  describe("stepper lab manifests", () => {
    const fixturesDir = path.resolve(
      process.cwd(),
      "src/modules/engineering-studio/__fixtures__/labs"
    );

    it("parses valid fixtures for all four views", () => {
      const views = ["state", "sequence", "state-machine", "timeline"];
      for (const view of views) {
        const filePath = path.join(fixturesDir, `${view}.json`);
        const raw = fs.readFileSync(filePath, "utf-8");
        const json = JSON.parse(raw);
        const manifest = parseLabManifest(json) as unknown as StepperLab;

        expect(manifest.mode).toBe("stepper");
        expect(manifest.view).toBe(view);
        expect(manifest.steps.length).toBeGreaterThan(0);
      }
    });

    it("enforces required view definitions", () => {
      // state view requires panels
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");
      const badState = JSON.parse(rawState);
      delete badState.panels;
      expect(() => parseLabManifest(badState)).toThrow(/panels.*requires panels/);

      // sequence view requires actors
      const rawSeq = fs.readFileSync(path.join(fixturesDir, "sequence.json"), "utf-8");
      const badSeq = JSON.parse(rawSeq);
      delete badSeq.actors;
      expect(() => parseLabManifest(badSeq)).toThrow(/actors.*requires actors/);

      // state-machine requires states
      const rawSm = fs.readFileSync(path.join(fixturesDir, "state-machine.json"), "utf-8");
      const badSm = JSON.parse(rawSm);
      delete badSm.states;
      expect(() => parseLabManifest(badSm)).toThrow(/states.*requires states/);

      // timeline requires tracks
      const rawTimeline = fs.readFileSync(path.join(fixturesDir, "timeline.json"), "utf-8");
      const badTimeline = JSON.parse(rawTimeline);
      delete badTimeline.tracks;
      expect(() => parseLabManifest(badTimeline)).toThrow(/tracks.*requires tracks/);
    });

    it("rejects cross-view definition contamination", () => {
      // state view defining actors
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");
      const badState = JSON.parse(rawState);
      badState.actors = [{ id: "bad-actor", label: "Bad" }];
      expect(() => parseLabManifest(badState)).toThrow(/actors.*must not define actors/);

      // sequence view defining panels
      const rawSeq = fs.readFileSync(path.join(fixturesDir, "sequence.json"), "utf-8");
      const badSeq = JSON.parse(rawSeq);
      badSeq.panels = [{ id: "bad-panel", label: "Bad", kind: "stack" }];
      expect(() => parseLabManifest(badSeq)).toThrow(/panels.*must not define panels/);

      // timeline defining panels
      const rawTimeline = fs.readFileSync(path.join(fixturesDir, "timeline.json"), "utf-8");
      const badTimeline = JSON.parse(rawTimeline);
      badTimeline.panels = [{ id: "bad-panel", label: "Bad", kind: "value" }];
      expect(() => parseLabManifest(badTimeline)).toThrow(/panels.*must not define panels/);
    });

    it("rejects cross-view step fields", () => {
      // message inside state view step
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");
      const badState = JSON.parse(rawState);
      badState.steps[0].message = { from: "a", to: "b", label: "bad" };
      expect(() => parseLabManifest(badState)).toThrow(/steps\.0\.message/);

      // panels inside sequence view step
      const rawSeq = fs.readFileSync(path.join(fixturesDir, "sequence.json"), "utf-8");
      const badSeq = JSON.parse(rawSeq);
      badSeq.steps[0].panels = { "test-panel": "val" };
      expect(() => parseLabManifest(badSeq)).toThrow(/steps\.0\.panels/);

      // event inside timeline view step
      const rawTimeline = fs.readFileSync(path.join(fixturesDir, "timeline.json"), "utf-8");
      const badTimeline = JSON.parse(rawTimeline);
      badTimeline.steps[0].event = "bad-event";
      expect(() => parseLabManifest(badTimeline)).toThrow(/steps\.0\.event/);
    });

    it("rejects broken references across all views", () => {
      // 1. Non-existent panel
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");
      const badStatePanel = JSON.parse(rawState);
      badStatePanel.steps[0].panels["phantom-panel"] = ["x"];
      expect(() => parseLabManifest(badStatePanel)).toThrow(/phantom-panel.*references non-existent panel/);

      // 2. Panel value kind mismatch: stack must be string[]
      const badStateKind = JSON.parse(rawState);
      badStateKind.steps[0].panels["call-stack"] = "not-an-array";
      expect(() => parseLabManifest(badStateKind)).toThrow(/must be string\[\]/);

      // 3. Sequence non-existent actor in from/to
      const rawSeq = fs.readFileSync(path.join(fixturesDir, "sequence.json"), "utf-8");
      const badSeqFrom = JSON.parse(rawSeq);
      badSeqFrom.steps[0].message.from = "ghost-actor";
      expect(() => parseLabManifest(badSeqFrom)).toThrow(/ghost-actor.*references non-existent actor/);

      // 4. State-machine non-existent transition or step state
      const rawSm = fs.readFileSync(path.join(fixturesDir, "state-machine.json"), "utf-8");
      const badSmTrans = JSON.parse(rawSm);
      badSmTrans.transitions[0].from = "unknown-state";
      expect(() => parseLabManifest(badSmTrans)).toThrow(/unknown-state.*references non-existent state/);

      const badSmState = JSON.parse(rawSm);
      badSmState.steps[0].state = "ghost-state";
      expect(() => parseLabManifest(badSmState)).toThrow(/ghost-state.*references non-existent state/);

      // 5. Timeline non-existent track
      const rawTimeline = fs.readFileSync(path.join(fixturesDir, "timeline.json"), "utf-8");
      const badTimelineTrack = JSON.parse(rawTimeline);
      badTimelineTrack.steps[0].bars[0].track = "ghost-track";
      expect(() => parseLabManifest(badTimelineTrack)).toThrow(/ghost-track.*references non-existent track/);

      // 6. Timeline end < start
      const badTimelineTime = JSON.parse(rawTimeline);
      badTimelineTime.steps[0].bars[0].start = 10;
      badTimelineTime.steps[0].bars[0].end = 5;
      expect(() => parseLabManifest(badTimelineTime)).toThrow(/Bar end \(5\) cannot be less than start \(10\)/);
    });

    it("rejects duplicate ids in panels, actors, states, tracks", () => {
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");
      const dupPanel = JSON.parse(rawState);
      dupPanel.panels.push({ id: "call-stack", label: "Dup", kind: "stack" });
      expect(() => parseLabManifest(dupPanel)).toThrow(/Duplicate panel id "call-stack"/);

      const rawSeq = fs.readFileSync(path.join(fixturesDir, "sequence.json"), "utf-8");
      const dupActor = JSON.parse(rawSeq);
      dupActor.actors.push({ id: "browser", label: "Dup" });
      expect(() => parseLabManifest(dupActor)).toThrow(/Duplicate actor id "browser"/);
    });

    it("validates predict question bounds and choices", () => {
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");

      // answer index out of bounds
      const badAnswer = JSON.parse(rawState);
      badAnswer.steps[1].predict.answer = 99;
      expect(() => parseLabManifest(badAnswer)).toThrow(/Predict answer 99 is out of bounds/);

      // choices < 2
      const tooFewChoices = JSON.parse(rawState);
      tooFewChoices.steps[1].predict.choices = ["only-one"];
      expect(() => parseLabManifest(tooFewChoices)).toThrow();

      // choices > 4
      const tooManyChoices = JSON.parse(rawState);
      tooManyChoices.steps[1].predict.choices = ["1", "2", "3", "4", "5"];
      expect(() => parseLabManifest(tooManyChoices)).toThrow();
    });

    it("validates step seq ordering and highlight step seq reference", () => {
      const rawState = fs.readFileSync(path.join(fixturesDir, "state.json"), "utf-8");

      // step seq starts at 2
      const badStart = JSON.parse(rawState);
      badStart.steps[0].seq = 2;
      expect(() => parseLabManifest(badStart)).toThrow(/must start from 1/);

      // code highlight references non-existent step seq
      const badHighlight = JSON.parse(rawState);
      badHighlight.code.highlight["999"] = [1];
      expect(() => parseLabManifest(badHighlight)).toThrow(/Code highlight key "999" references non-existent step seq/);
    });
  });
});
