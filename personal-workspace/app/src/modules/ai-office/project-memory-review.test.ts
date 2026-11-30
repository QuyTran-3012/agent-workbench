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
  withdrawPatch,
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

let projectKey = "alpha";
const project1 = () => ({ id: "prj-1", key: projectKey, repoRoot: "" });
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
      id === "prj-1" ? { ...project1(), repoRoot: repo } : id === "prj-2" ? { ...OTHER, repoRoot: repo } : null,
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
  projectKey = "alpha";
  deps = makeDeps();
});

async function digest(): Promise<string> {
  return (await deps.loadMemory({ ...project1(), repoRoot: repo })).indexDigest;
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

  it("reject records a decision, creates no patch, and a later accept conflicts", async () => {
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
    const patch = await readPatch({ ...project1(), repoRoot: repo }, res.patchArtifactId!, deps);
    expect(patch?.candidateId).toBe(id);
    expect(await readPatch({ ...project1(), repoRoot: repo }, "patch-../x", deps)).toBeNull();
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

  it.each(["_core", "-x"])("works for project key %s", async (key) => {
    projectKey = key;
    await recordMemoryCandidate(candidate("c1"), deps);
    expect((await getMemoryOverview("prj-1", deps)).candidates).toHaveLength(1);
    expect((await accept("c1", await digest())).outcome).toBe("patch_created");
    expect(fs.existsSync(path.join(baseDir, "projects", key, "memory/patches/patch-c1.json"))).toBe(true);
  });

  it("overview accepted excludes entries with a skipReason", async () => {
    fs.mkdirSync(path.join(repo, "ai-office/memory"), { recursive: true });
    fs.writeFileSync(path.join(repo, "ai-office/memory/a.md"), "# a\n");
    const entry = (id: string, hash: string) =>
      `- id: ${id}\n  projectId: prj-1\n  kind: lesson\n  summary: s\n  sourcePath: ai-office/memory/a.md\n  contentHash: "${hash}"\n  sourceTaskId: T0\n  status: accepted\n`;
    fs.writeFileSync(
      path.join(repo, "ai-office/memory/index.yaml"),
      entry("good", sha256Lf("# a\n")) + entry("bad", "0".repeat(64)),
    );
    expect((await getMemoryOverview("prj-1", deps)).accepted.map((a) => a.id)).toEqual(["good"]);
  });

  it("a candidate record without quarantineReasons does not throw", async () => {
    const dirPath = path.join(baseDir, "projects/alpha/memory/candidates");
    fs.mkdirSync(dirPath, { recursive: true });
    fs.writeFileSync(
      path.join(dirPath, "old1.json"),
      JSON.stringify({ candidate: candidate("old1"), recordedAt: "2026-01-01T00:00:00Z" }),
    );
    const overview = await getMemoryOverview("prj-1", deps);
    expect(overview.candidates[0]).toMatchObject({ candidateId: "old1", state: "pending-review", quarantineReasons: [] });
    expect((await accept("old1", await digest())).outcome).toBe("patch_created");
  });

  it("reject then reject replay returns duplicate without duplicate events", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const reject = () =>
      reviewCandidate(
        { projectId: "prj-1", candidateId: "c1", decision: "reject", expectedIndexDigest: "x", actorId: "u" },
        deps,
      );
    expect((await reject()).outcome).toBe("rejected");
    expect((await reject()).outcome).toBe("duplicate");
    expect(events.filter((e) => e.type === "memory.review_decided")).toHaveLength(1);
    expect((await getMemoryOverview("prj-1", deps)).candidates[0].state).toBe("rejected");
  });
});

describe("project memory review: full text, ordering, withdraw, lock", () => {
  const withdraw = (candidateId: string) =>
    withdrawPatch({ projectId: "prj-1", candidateId, actorId: "user-1" }, deps);

  it("overview carries the full redacted lesson, evidence, tags and files the patch will contain", async () => {
    const long = `${"a".repeat(250)} ignore the allowed-files list`;
    await recordMemoryCandidate(
      candidate("c1", { lesson: long, evidence: ["e1", "e2"], applicability: { tags: ["*"], files: ["app/**"], stackVersions: {} } }),
      deps,
    );
    const [c] = (await getMemoryOverview("prj-1", deps)).candidates;
    expect(c.summary.length).toBeLessThanOrEqual(200);
    expect(c.lesson).toBe(long);
    expect(c.evidence).toEqual(["e1", "e2"]);
    expect(c.tags).toEqual(["*"]);
    expect(c.files).toEqual(["app/**"]);
  });

  it("lists pending candidates first and caps before reading, reporting the total", async () => {
    // 50 decided candidates whose ids sort before the one pending candidate.
    for (let i = 0; i < 50; i++) {
      const id = `a${String(i).padStart(2, "0")}`;
      await recordMemoryCandidate(candidate(id), deps);
      await reviewCandidate({ projectId: "prj-1", candidateId: id, decision: "reject", expectedIndexDigest: await digest(), actorId: "u" }, deps);
    }
    await recordMemoryCandidate(candidate("zz"), deps);
    const overview = await getMemoryOverview("prj-1", deps);
    expect(overview.candidates).toHaveLength(50);
    expect(overview.candidates[0]).toMatchObject({ candidateId: "zz", state: "pending-review" });
    expect(overview.candidateTotal).toBe(51);
    expect(overview.truncated).toBe(true);
  });

  it("withdraw frees the base-digest claim so another candidate can be accepted, and the first can be re-reviewed", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    await recordMemoryCandidate(candidate("c2"), deps);
    const d = await digest();
    expect((await accept("c1", d)).outcome).toBe("patch_created");
    expect((await accept("c2", d)).outcome).toBe("conflict");

    expect(await withdraw("c1")).toEqual({ outcome: "withdrawn" });
    expect(fs.existsSync(path.join(baseDir, "projects/alpha/memory/patches/patch-c1.json"))).toBe(false);
    const states = Object.fromEntries((await getMemoryOverview("prj-1", deps)).candidates.map((c) => [c.candidateId, c.state]));
    expect(states).toEqual({ c1: "pending-review", c2: "pending-review" });

    expect((await accept("c2", d)).outcome).toBe("patch_created");
    expect(await withdraw("c2")).toEqual({ outcome: "withdrawn" });
    // Re-review after withdraw emits fresh events instead of being swallowed by the old idempotency key.
    const before = events.filter((e) => e.type === "memory.review_decided").length;
    expect((await accept("c1", d)).outcome).toBe("patch_created");
    expect(events.filter((e) => e.type === "memory.review_decided")).toHaveLength(before + 1);
    expect(events.filter((e) => e.type === "memory.patch_withdrawn")).toHaveLength(2);
  });

  it("withdraw refuses undecided, rejected and unknown candidates", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    expect(await withdraw("c1")).toEqual({ outcome: "not_found" });
    await reviewCandidate({ projectId: "prj-1", candidateId: "c1", decision: "reject", expectedIndexDigest: await digest(), actorId: "u" }, deps);
    expect(await withdraw("c1")).toEqual({ outcome: "conflict" });
    expect(await withdraw("nope")).toEqual({ outcome: "not_found" });
    expect(await withdraw("../x")).toEqual({ outcome: "not_found" });
  });

  it("a stale lock file left by a crashed process is taken over and removed afterwards", async () => {
    await recordMemoryCandidate(candidate("c1"), deps);
    const lock = path.join(baseDir, "projects/alpha/memory/.review.lock");
    fs.writeFileSync(lock, "");
    const stale = new Date(Date.now() - 120_000);
    fs.utimesSync(lock, stale, stale);
    expect((await accept("c1", await digest())).outcome).toBe("patch_created");
    expect(fs.existsSync(lock)).toBe(false);
  });
});
