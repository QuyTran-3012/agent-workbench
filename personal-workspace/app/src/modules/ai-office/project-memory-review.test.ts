import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sha256Lf } from "./project-memory-contract";
import { loadProjectMemory, nodeMemoryFs } from "./project-memory";
import type { MemoryCandidate } from "./project-memory-candidate";
import {
  getMemoryOverview,
  readPatch,
  recordMemoryCandidate,
  reviewCandidate,
  type ReviewDeps,
} from "./project-memory-review";

const roots: string[] = [];
function tmp(): string {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), "pmr-"));
  roots.push(r);
  return r;
}
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

const PROJECT = { id: "prj-1", key: "alpha", repoRoot: "" };
const OTHER = { id: "prj-2", key: "beta", repoRoot: "" };

function candidate(id: string, over: Partial<MemoryCandidate> = {}): MemoryCandidate {
  return {
    candidateId: id,
    projectId: "prj-1",
    lesson: `Lesson ${id}: always run typecheck before commit.`,
    kind: "lesson",
    applicability: { tags: ["ts"], files: [], stackVersions: {} },
    source: { taskId: "T1", runId: "R1", revision: "abc" },
    evidence: ["log line"],
    confidence: "medium",
    proposal: { op: "add" },
    ...over,
  };
}

let baseDir: string;
let repo: string;
let events: Array<{ projectId: string; type: string; payload: Record<string, unknown> }>;
let deps: ReviewDeps;
let failEmit = 0;

function makeDeps(): ReviewDeps {
  return {
    baseDir,
    now: () => new Date("2026-11-30T00:00:00Z"),
    resolveProject: async (id) =>
      id === "prj-1" ? { ...PROJECT, repoRoot: repo } : id === "prj-2" ? { ...OTHER, repoRoot: repo } : null,
    loadMemory: (project) => loadProjectMemory({ project, sourceCommit: "x", fs: nodeMemoryFs }),
    emitEvent: async (projectId, type, payload) => {
      if (failEmit > 0) {
        failEmit--;
        throw new Error("db down");
      }
      events.push({ projectId, type, payload });
    },
    hasEvent: async (projectId, type, key) =>
      events.some((e) => e.projectId === projectId && e.type === type && e.payload.idempotencyKey === key),
    fs: {
      readFile: async (root, rel) => {
        try {
          return await fsp.readFile(path.join(root, rel), "utf8");
        } catch {
          return null;
        }
      },
      list: async (root, rel) => {
        try {
          return await fsp.readdir(path.join(root, rel));
        } catch {
          return [];
        }
      },
    },
  };
}

beforeEach(() => {
  baseDir = tmp();
  repo = tmp();
  fs.writeFileSync(path.join(repo, "memory.md"), "# Memory\n");
  events = [];
  failEmit = 0;
  deps = makeDeps();
});

async function digest(): Promise<string> {
  return (await deps.loadMemory({ ...PROJECT, repoRoot: repo })).indexDigest;
}

function snapshotRepo(): string {
  return fs.readdirSync(repo, { recursive: true }).sort().join("|") + sha256Lf(fs.readFileSync(path.join(repo, "memory.md"), "utf8"));
}

const accept = (candidateId: string, expectedIndexDigest: string, extra: object = {}) =>
  reviewCandidate(
    { projectId: "prj-1", candidateId, decision: "accept", expectedIndexDigest, actorId: "user-1", ...extra },
    deps,
  );

describe("project memory review service", () => {
  it("accept creates exactly one patch artifact carrying baseDigest and does not touch any project file", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const before = snapshotRepo();
    const d = await digest();
    const res = await accept("c1", d);
    expect(res.outcome).toBe("patch_created");
    const patchDir = path.join(baseDir, "projects/alpha/memory/patches");
    expect(fs.readdirSync(patchDir)).toEqual(["patch-c1.json"]);
    const patch = JSON.parse(fs.readFileSync(path.join(patchDir, "patch-c1.json"), "utf8"));
    expect(patch.baseDigest).toBe(d);
    expect(patch.ops.length).toBeGreaterThan(0);
    expect(snapshotRepo()).toBe(before);
    expect(events.map((e) => e.type)).toEqual([
      "memory.candidate_recorded", "memory.review_decided", "memory.patch_created",
    ]);
  });

  it("idempotency key projectId:candidateId:version makes a second accept return duplicate with the same patchArtifactId", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const d = await digest();
    const first = await accept("c1", d);
    const second = await accept("c1", d);
    expect(second).toEqual({ outcome: "duplicate", patchArtifactId: first.patchArtifactId });
    expect(fs.readdirSync(path.join(baseDir, "projects/alpha/memory/patches"))).toHaveLength(1);
    expect(events.filter((e) => e.type === "memory.patch_created")).toHaveLength(1);
  });

  it("expectedIndexDigest different from the current one returns conflict and creates nothing", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const res = await accept("c1", "0".repeat(64));
    expect(res.outcome).toBe("conflict");
    expect(fs.existsSync(path.join(baseDir, "projects/alpha/memory/patches"))).toBe(false);
    expect(events.map((e) => e.type)).toEqual(["memory.candidate_recorded"]);
  });

  it("two concurrent accepts for different candidates on the same digest: one patch_created, the other conflict", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    await recordMemoryCandidate(candidate("c2"), deps);
    const d = await digest();
    const results = await Promise.all([accept("c1", d), accept("c2", d)]);
    expect(results.map((r) => r.outcome).sort()).toEqual(["conflict", "patch_created"]);
  });

  it("quarantined candidate cannot be accepted and the response contains no raw lesson", async () => {
    await recordMemoryCandidate(candidate("c1", { lesson: "secret SENTINEL_LESSON text" }), deps, {
      quarantineReasons: ["secret"],
    });
    const res = await accept("c1", await digest());
    expect(res).toEqual({ outcome: "quarantined" });
    const overview = await getMemoryOverview("prj-1", deps);
    expect(JSON.stringify(overview)).not.toContain("SENTINEL_LESSON");
    expect(overview.candidates[0].quarantineReasons).toEqual(["secret"]);
  });

  it("actorId comes only from the argument; a note or body field named reviewer or status is ignored", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const res = await accept("c1", await digest(), { reviewer: "evil", status: "accepted", note: "ok" });
    expect(res.outcome).toBe("patch_created");
    const patch = fs.readFileSync(path.join(baseDir, "projects/alpha/memory/patches/patch-c1.json"), "utf8");
    expect(patch).toContain("user-1");
    expect(patch).not.toContain("evil");
    const decided = events.find((e) => e.type === "memory.review_decided");
    expect(decided?.payload.actorId).toBe("user-1");
  });

  it("getMemoryOverview excludes reviewed-patch candidates from accepted", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    await accept("c1", await digest());
    const overview = await getMemoryOverview("prj-1", deps);
    expect(overview.accepted).toEqual([]);
    expect(overview.candidates).toEqual([
      expect.objectContaining({ candidateId: "c1", state: "reviewed-patch" }),
    ]);
  });

  it("reject records a decision, creates no patch, and replay is duplicate", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const r = await reviewCandidate(
      { projectId: "prj-1", candidateId: "c1", decision: "reject", expectedIndexDigest: "x", actorId: "u" },
      deps,
    );
    expect(r.outcome).toBe("rejected");
    expect((await accept("c1", await digest())).outcome).toBe("conflict");
    expect((await getMemoryOverview("prj-1", deps)).candidates[0].state).toBe("rejected");
  });

  it("a candidate of another project is not found, and unsafe ids are rejected before touching paths", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const res = await reviewCandidate(
      { projectId: "prj-2", candidateId: "c1", decision: "accept", expectedIndexDigest: await digest(), actorId: "u" },
      deps,
    );
    expect(res.outcome).toBe("not_found");
    expect((await accept("../../etc/passwd", await digest())).outcome).toBe("not_found");
    expect((await accept("a/b", await digest())).outcome).toBe("not_found");
  });

  it("supersede with an unknown entryId is a conflict; a known one produces a supersede op", async () => {
    await recordMemoryCandidate(candidate("c1", { proposal: { op: "supersede", entryId: "nope" } }), deps);
    expect((await accept("c1", await digest())).outcome).toBe("conflict");

    const topic = "# old\n";
    fs.mkdirSync(path.join(repo, "ai-office/memory"), { recursive: true });
    fs.writeFileSync(path.join(repo, "ai-office/memory/old.md"), topic);
    fs.writeFileSync(
      path.join(repo, "ai-office/memory/index.yaml"),
      `- id: old-1\n  projectId: prj-1\n  version: 1\n  kind: lesson\n  summary: old\n  sourcePath: ai-office/memory/old.md\n  sectionId: s\n  contentHash: ${sha256Lf(topic)}\n  sourceTaskId: T0\n  status: accepted\n`,
    );
    await recordMemoryCandidate(candidate("c2", { proposal: { op: "supersede", entryId: "old-1" } }), deps);
    const res = await accept("c2", await digest());
    expect(res.outcome).toBe("patch_created");
    const patch = JSON.parse(fs.readFileSync(path.join(baseDir, "projects/alpha/memory/patches/patch-c2.json"), "utf8"));
    expect(patch.ops.some((o: { op: string }) => o.op === "supersede-entry")).toBe(true);
    expect((await getMemoryOverview("prj-1", deps)).accepted.map((a) => a.id)).toEqual(["old-1"]);
  });

  it("readPatch returns the patch for a real 64-hex candidateId", async () => {
    const id = sha256Lf("real candidate");
    await recordMemoryCandidate(candidate(id), deps);
    const res = await accept(id, await digest());
    expect(res.patchArtifactId).toBe(`patch-${id}`);
    const patch = await readPatch({ ...PROJECT, repoRoot: repo }, res.patchArtifactId!, deps);
    expect(patch?.candidateId).toBe(id);
    expect(await readPatch({ ...PROJECT, repoRoot: repo }, "patch-../x", deps)).toBeNull();
  });

  it("events lost to a failed emit are re-emitted once on retry", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const d = await digest();
    failEmit = 1;
    await expect(accept("c1", d)).rejects.toThrow();
    expect(events.filter((e) => e.type !== "memory.candidate_recorded")).toHaveLength(0);
    const retry = await accept("c1", d);
    expect(retry).toEqual({ outcome: "duplicate", patchArtifactId: "patch-c1" });
    const types = events.map((e) => e.type).sort();
    expect(types).toEqual(["memory.candidate_recorded", "memory.patch_created", "memory.review_decided"]);
    await accept("c1", d);
    expect(events).toHaveLength(3);
  });

  it("a normal replay does not duplicate events", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const d = await digest();
    await accept("c1", d);
    await accept("c1", d);
    await accept("c1", d);
    expect(events).toHaveLength(3);
  });
});
