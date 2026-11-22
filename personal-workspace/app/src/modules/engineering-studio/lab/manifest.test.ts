import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseLabManifest } from "./manifest";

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
});
