import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sha256Lf } from "./project-memory-contract";
import { loadProjectMemory, nodeMemoryFs } from "./project-memory";
import type { MemoryCandidate } from "./project-memory-candidate";
import { freezeMemorySnapshot } from "./project-memory-runtime";
import { readPatch, recordMemoryCandidate, reviewCandidate, type ReviewDeps } from "./project-memory-review";

// M7 acceptance: two tasks in a row. Task A yields a candidate, a reviewer accepts it, the patch is applied to the
// fixture repo by hand (the MVP never applies it), and only then does task B receive the entry.

const roots: string[] = [];
function tmp(): string {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), "pma-"));
  roots.push(r);
  return r;
}
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

let baseDir: string;
let repo: string;
let otherRepo: string;
let deps: ReviewDeps;

const PROJECT = { id: "prj-1", key: "alpha" };
const OTHER = { id: "prj-2", key: "beta" };

beforeEach(() => {
  baseDir = tmp();
  repo = tmp();
  otherRepo = tmp();
  for (const r of [repo, otherRepo]) fs.writeFileSync(path.join(r, "memory.md"), "# Memory\n");
  deps = {
    baseDir,
    now: () => new Date("2026-11-30T00:00:00Z"),
    resolveProject: async (id) =>
      id === PROJECT.id ? { ...PROJECT, repoRoot: repo } : id === OTHER.id ? { ...OTHER, repoRoot: otherRepo } : null,
    loadMemory: (project) => loadProjectMemory({ project, sourceCommit: "x", fs: nodeMemoryFs }),
    emitEvent: async () => undefined,
    hasEvent: async () => false,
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
});

const SCENARIOS = [
  { id: "form", tags: ["react", "frontend"], lesson: "Keep form draft on error and move focus to the first invalid field." },
  { id: "api", tags: ["api", "prisma"], lesson: "Wrap multi-table writes in one transaction and roll back on a duplicate." },
  { id: "job", tags: ["worker", "integration"], lesson: "Use an idempotency key so a retry after a lost response never repeats the side effect." },
];

function candidate(s: (typeof SCENARIOS)[number]): MemoryCandidate {
  return {
    candidateId: `c-${s.id}`,
    projectId: PROJECT.id,
    lesson: s.lesson,
    kind: "lesson",
    applicability: { tags: s.tags, files: [], stackVersions: {} },
    source: { taskId: "TASK-A", runId: "run-a", revision: "abc" },
    evidence: ["check output"],
    confidence: "medium",
    proposal: { op: "add" },
  };
}

const query = (tags: string[]) => ({ taskId: "TASK-B", stage: "implementation", tags, allowedFiles: [], stackVersions: {} });
const freeze = (root: string, projectId: string, tags: string[]) =>
  freezeMemorySnapshot({ project: { id: projectId, repoRoot: root }, sourceCommit: "x", query: query(tags), fs: nodeMemoryFs });

/** What a human does with the patch: write the topic file and the index entry, filling the contentHash placeholder. */
async function applyPatchByHand(patchArtifactId: string): Promise<void> {
  const patch = await readPatch({ ...PROJECT, repoRoot: repo }, patchArtifactId, deps);
  expect(patch).not.toBeNull();
  for (const op of patch!.ops) {
    const target = path.join(repo, op.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (op.op === "create") fs.writeFileSync(target, op.text);
    if (op.op === "append-entry") {
      const topic = patch!.ops.find((o) => o.op === "create")!;
      const entry = op.text.replace(/"<sha256-lf of topic file[^"]*>"/, `"${sha256Lf(topic.text)}"`);
      fs.writeFileSync(target, (fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "") + entry + "\n");
    }
  }
}

describe.each(SCENARIOS)("two-task memory acceptance: $id", (s) => {
  it("task B gets the lesson only after review and integration, never before, never in another project", async () => {
    await recordMemoryCandidate(candidate(s), deps);

    // Candidate recorded but not integrated: task B has nothing.
    const early = await freeze(repo, PROJECT.id, s.tags);
    expect(early.manifest.entries).toEqual([]);
    expect(early.promptBlock).not.toContain(s.lesson);

    // Accept: still nothing in the repo, so still nothing for task B.
    const indexDigest = (await deps.loadMemory({ ...PROJECT, repoRoot: repo })).indexDigest;
    const res = await reviewCandidate(
      { projectId: PROJECT.id, candidateId: `c-${s.id}`, decision: "accept", expectedIndexDigest: indexDigest, actorId: "user-1" },
      deps,
    );
    expect(res.outcome).toBe("patch_created");
    expect((await freeze(repo, PROJECT.id, s.tags)).manifest.entries).toEqual([]);

    // Integrated by hand: task B selects exactly this entry, with matching tags.
    await applyPatchByHand(res.patchArtifactId!);
    const late = await freeze(repo, PROJECT.id, s.tags);
    expect(late.manifest.entries.map((e) => e.id)).toEqual([`mem-c-${s.id}`]);
    expect(late.promptBlock).toContain(s.lesson);

    // Unrelated tags do not select it; another project never sees it.
    expect((await freeze(repo, PROJECT.id, ["unrelated"])).manifest.entries).toEqual([]);
    expect((await freeze(otherRepo, OTHER.id, s.tags)).manifest.entries).toEqual([]);
  });

  it("rejecting the candidate leaves task B without the lesson", async () => {
    await recordMemoryCandidate(candidate(s), deps);
    const indexDigest = (await deps.loadMemory({ ...PROJECT, repoRoot: repo })).indexDigest;
    const res = await reviewCandidate(
      { projectId: PROJECT.id, candidateId: `c-${s.id}`, decision: "reject", expectedIndexDigest: indexDigest, actorId: "user-1" },
      deps,
    );
    expect(res.outcome).toBe("rejected");
    expect((await freeze(repo, PROJECT.id, s.tags)).manifest.entries).toEqual([]);
  });
});
