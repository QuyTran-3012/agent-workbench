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
});
