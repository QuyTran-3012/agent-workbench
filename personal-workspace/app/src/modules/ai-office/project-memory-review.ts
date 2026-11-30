import { assertSafeArtifactPath, writeArtifactAtomic } from "./artifacts";
import { redactForDisplay, type MemoryCandidate, type QuarantineReason } from "./project-memory-candidate";
import type { MemoryIndexEntry, MemoryStatus } from "./project-memory-contract";
import type { ProjectMemory } from "./project-memory";

export type MemoryEventType =
  | "memory.candidate_recorded"
  | "memory.review_decided"
  | "memory.patch_created";

export interface ReviewProject {
  id: string;
  key: string;
  repoRoot: string;
}

/** Everything the service needs from the outside world; the actor is passed per call, never read here. */
export interface ReviewDeps {
  baseDir: string;
  now: () => Date;
  resolveProject: (projectId: string) => Promise<ReviewProject | null>;
  loadMemory: (project: ReviewProject) => Promise<ProjectMemory>;
  emitEvent: (projectId: string, type: MemoryEventType, payload: Record<string, unknown>) => Promise<void>;
  /** True when an event of this type with this payload idempotencyKey already exists. */
  hasEvent: (projectId: string, type: MemoryEventType, idempotencyKey: string) => Promise<boolean>;
  fs: {
    readFile: (baseDir: string, relPath: string) => Promise<string | null>;
    /** File names directly inside a directory under baseDir; [] when the directory is absent. */
    list: (baseDir: string, relDir: string) => Promise<string[]>;
  };
}

export type CandidateState = "candidate" | "pending-review" | "rejected" | "reviewed-patch" | "integrated";

export interface MemoryOverview {
  indexDigest: string;
  accepted: Array<{ id: string; version: number; kind: string; summary: string; status: MemoryStatus }>;
  candidates: Array<{
    candidateId: string;
    summary: string;
    state: CandidateState;
    quarantineReasons: QuarantineReason[];
  }>;
  truncated: boolean;
}

export type ReviewOutcome = "patch_created" | "rejected" | "duplicate" | "conflict" | "quarantined" | "not_found";

const PROJECT_KEY = /^[A-Za-z0-9_-]{1,64}$/;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const PATCH_ID = /^patch-[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MAX_ITEMS = 50;
const MAX_SUMMARY = 200;
const CANDIDATE_VERSION = 1;
const INDEX_FILE = "ai-office/memory/index.yaml";

export function isSafeSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG.test(value);
}

interface CandidateRecord {
  candidate: MemoryCandidate;
  quarantineReasons: QuarantineReason[];
  recordedAt: string;
}
interface DecisionRecord {
  decision: "accept" | "reject";
  actorId: string;
  decidedAt: string;
  note?: string;
  patchArtifactId?: string;
}
interface PatchRecord {
  patchArtifactId: string;
  candidateId: string;
  baseDigest: string;
  ops: Array<{ file: string; op: string; text: string }>;
}

function dir(project: ReviewProject, kind: "candidates" | "patches"): string {
  if (!PROJECT_KEY.test(project.key)) throw new Error("invalid project key");
  return `projects/${project.key}/memory/${kind}`;
}
function candidatePath(project: ReviewProject, id: string): string {
  if (!isSafeSlug(id)) throw new Error("invalid candidate id");
  return `${dir(project, "candidates")}/${id}.json`;
}
function decisionPath(project: ReviewProject, id: string): string {
  if (!isSafeSlug(id)) throw new Error("invalid candidate id");
  return `${dir(project, "candidates")}/${id}.decision.json`;
}
function patchPath(project: ReviewProject, patchId: string): string {
  return `${dir(project, "patches")}/${patchId}.json`;
}
function safe(deps: ReviewDeps, rel: string): string {
  return assertSafeArtifactPath(deps.baseDir, rel);
}

async function readJson<T>(deps: ReviewDeps, rel: string): Promise<T | null> {
  safe(deps, rel);
  const text = await deps.fs.readFile(deps.baseDir, rel);
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function writeJson(deps: ReviewDeps, rel: string, value: unknown): Promise<void> {
  safe(deps, rel);
  await writeArtifactAtomic(deps.baseDir, rel, JSON.stringify(value, null, 2));
}

// Serialises review work per project inside this process (CAS + patch claim must not interleave).
const locks = new Map<string, Promise<unknown>>();
async function withProjectLock<T>(projectId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(projectId) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => undefined);
  locks.set(projectId, tail);
  try {
    return await run;
  } finally {
    if (locks.get(projectId) === tail) locks.delete(projectId);
  }
}

export async function recordMemoryCandidate(
  candidate: MemoryCandidate,
  deps: ReviewDeps,
  opts: { quarantineReasons?: QuarantineReason[] } = {},
): Promise<{ recorded: boolean }> {
  const project = await deps.resolveProject(candidate.projectId);
  if (!project) throw new Error("project not found");
  if (!isSafeSlug(candidate.candidateId)) throw new Error("invalid candidate id");
  const rel = candidatePath(project, candidate.candidateId);
  if ((await readJson(deps, rel)) !== null) return { recorded: false };
  const record: CandidateRecord = {
    candidate,
    quarantineReasons: opts.quarantineReasons ?? [],
    recordedAt: deps.now().toISOString(),
  };
  await writeJson(deps, rel, record);
  await deps.emitEvent(project.id, "memory.candidate_recorded", {
    candidateId: candidate.candidateId,
    idempotencyKey: `${project.id}:${candidate.candidateId}:${CANDIDATE_VERSION}`,
    quarantined: record.quarantineReasons.length > 0,
  });
  return { recorded: true };
}

/** Emits unless an event with the same idempotencyKey already exists, so retries never double up. */
async function emitOnce(
  deps: ReviewDeps,
  projectId: string,
  type: MemoryEventType,
  payload: Record<string, unknown> & { idempotencyKey: string },
): Promise<void> {
  if (await deps.hasEvent(projectId, type, payload.idempotencyKey)) return;
  await deps.emitEvent(projectId, type, payload);
}

function clip(text: string): string {
  const t = redactForDisplay(text).replace(/\s+/g, " ").trim();
  return t.length > MAX_SUMMARY ? `${t.slice(0, MAX_SUMMARY - 1)}…` : t;
}

function entryIdFor(candidateId: string): string {
  return `mem-${candidateId}`;
}

export async function getMemoryOverview(projectId: string, deps: ReviewDeps): Promise<MemoryOverview> {
  const project = await deps.resolveProject(projectId);
  if (!project) throw new Error("project not found");
  const memory = await deps.loadMemory(project);
  const indexIds = new Set(memory.entries.map((e) => e.entry.id));
  const accepted = memory.entries
    .filter((e) => e.entry.status === "accepted" && !e.skipReason)
    .map(({ entry }) => ({
      id: entry.id,
      version: entry.version,
      kind: entry.kind,
      summary: clip(entry.summary),
      status: entry.status,
    }));

  const files = (await deps.fs.list(deps.baseDir, dir(project, "candidates")))
    .filter((f) => f.endsWith(".json") && !f.endsWith(".decision.json"))
    .map((f) => f.slice(0, -".json".length))
    .filter(isSafeSlug)
    .sort();
  const candidates: MemoryOverview["candidates"] = [];
  for (const id of files) {
    const rec = await readJson<CandidateRecord>(deps, candidatePath(project, id));
    if (!rec || rec.candidate?.projectId !== project.id) continue;
    rec.quarantineReasons ??= [];
    const decision = await readJson<DecisionRecord>(deps, decisionPath(project, id));
    const quarantined = rec.quarantineReasons.length > 0;
    let state: CandidateState = quarantined ? "candidate" : "pending-review";
    if (decision?.decision === "reject") state = "rejected";
    else if (decision?.decision === "accept") {
      state = indexIds.has(entryIdFor(id)) ? "integrated" : "reviewed-patch";
    }
    candidates.push({
      candidateId: id,
      summary: quarantined
        ? `Bị cách ly: ${rec.quarantineReasons.join(", ")}`
        : clip(rec.candidate.lesson),
      state,
      quarantineReasons: [...rec.quarantineReasons],
    });
  }
  return {
    indexDigest: memory.indexDigest,
    accepted: accepted.slice(0, MAX_ITEMS),
    candidates: candidates.slice(0, MAX_ITEMS),
    truncated: accepted.length > MAX_ITEMS || candidates.length > MAX_ITEMS,
  };
}

function yamlQuote(value: string): string {
  return JSON.stringify(value);
}

function buildPatch(
  candidate: MemoryCandidate,
  project: ReviewProject,
  baseDigest: string,
  patchArtifactId: string,
  actorId: string,
  decidedAt: string,
): PatchRecord {
  const id = entryIdFor(candidate.candidateId);
  const topicFile = `ai-office/memory/topics/${id}.md`;
  const lesson = redactForDisplay(candidate.lesson);
  const summary = clip(candidate.lesson);
  const entryYaml = [
    `- id: ${yamlQuote(id)}`,
    `  projectId: ${yamlQuote(project.id)}`,
    `  version: 1`,
    `  kind: ${candidate.kind}`,
    `  summary: ${yamlQuote(summary)}`,
    `  sourcePath: ${yamlQuote(topicFile)}`,
    `  sectionId: ${yamlQuote(id)}`,
    `  contentHash: "<sha256-lf of topic file, filled on integration>"`,
    `  sourceTaskId: ${yamlQuote(candidate.source.taskId)}`,
    `  sourceRunId: ${yamlQuote(candidate.source.runId)}`,
    `  evidence: ${JSON.stringify(candidate.evidence.map(redactForDisplay))}`,
    `  tags: ${JSON.stringify(candidate.applicability.tags)}`,
    `  files: ${JSON.stringify(candidate.applicability.files)}`,
    `  stackVersions: ${JSON.stringify(candidate.applicability.stackVersions)}`,
    `  reviewer: ${yamlQuote(actorId)}`,
    `  reviewedAt: ${yamlQuote(decidedAt)}`,
    `  status: accepted`,
  ].join("\n");
  const ops: PatchRecord["ops"] = [
    { file: topicFile, op: "create", text: lesson },
    { file: INDEX_FILE, op: "append-entry", text: entryYaml },
  ];
  if (candidate.proposal.op === "supersede") {
    ops.push({ file: INDEX_FILE, op: "supersede-entry", text: `${candidate.proposal.entryId} -> ${id}` });
  }
  return { patchArtifactId, candidateId: candidate.candidateId, baseDigest, ops };
}

export async function reviewCandidate(
  input: {
    projectId: string;
    candidateId: string;
    decision: "accept" | "reject";
    expectedIndexDigest: string;
    actorId: string;
    note?: string;
  },
  deps: ReviewDeps,
): Promise<{ outcome: ReviewOutcome; patchArtifactId?: string }> {
  // Only these named fields are read; any extra property (reviewer, status, ...) is ignored.
  const { projectId, candidateId, decision, expectedIndexDigest, actorId } = input;
  const note = typeof input.note === "string" ? redactForDisplay(input.note).slice(0, 500) : undefined;
  if (!isSafeSlug(candidateId)) return { outcome: "not_found" };
  const project = await deps.resolveProject(projectId);
  if (!project) return { outcome: "not_found" };

  return withProjectLock(project.id, async () => {
    const rec = await readJson<CandidateRecord>(deps, candidatePath(project, candidateId));
    if (!rec || rec.candidate?.projectId !== project.id) return { outcome: "not_found" as const };
    rec.quarantineReasons ??= [];
    if (rec.quarantineReasons.length > 0) return { outcome: "quarantined" as const };

    const existing = await readJson<DecisionRecord>(deps, decisionPath(project, candidateId));
    const key = `${project.id}:${candidateId}:${CANDIDATE_VERSION}`;
    if (existing) {
      if (existing.decision === decision) {
        // Heal events lost to an earlier failed emit; emitOnce keeps this idempotent.
        await emitOnce(deps, project.id, "memory.review_decided", {
          candidateId, decision, actorId: existing.actorId, idempotencyKey: key,
        });
        if (existing.patchArtifactId) {
          const patch = await readPatch(project, existing.patchArtifactId, deps);
          await emitOnce(deps, project.id, "memory.patch_created", {
            candidateId, patchArtifactId: existing.patchArtifactId,
            baseDigest: patch?.baseDigest ?? null, idempotencyKey: key,
          });
        }
        return existing.patchArtifactId
          ? { outcome: "duplicate" as const, patchArtifactId: existing.patchArtifactId }
          : { outcome: "duplicate" as const };
      }
      return { outcome: "conflict" as const };
    }

    const decidedAt = deps.now().toISOString();

    if (decision === "reject") {
      await writeJson(deps, decisionPath(project, candidateId), {
        decision, actorId, decidedAt, ...(note ? { note } : {}),
      } satisfies DecisionRecord);
      await emitOnce(deps, project.id, "memory.review_decided", {
        candidateId, decision, actorId, idempotencyKey: key,
      });
      return { outcome: "rejected" as const };
    }

    const memory = await deps.loadMemory(project);
    if (memory.indexDigest !== expectedIndexDigest) return { outcome: "conflict" as const };

    const proposal = rec.candidate.proposal;
    if (proposal.op === "supersede" && !memory.entries.some((e: { entry: MemoryIndexEntry }) => e.entry.id === proposal.entryId)) {
      return { outcome: "conflict" as const };
    }

    // The index file does not change until a patch is integrated, so the base digest is
    // "claimed" by the first patch built on it; later accepts must re-read after integration.
    const patchNames = await deps.fs.list(deps.baseDir, dir(project, "patches"));
    for (const name of patchNames) {
      if (!name.endsWith(".json")) continue;
      const other = await readJson<PatchRecord>(deps, `${dir(project, "patches")}/${name}`);
      if (other && other.baseDigest === memory.indexDigest && other.candidateId !== candidateId) {
        return { outcome: "conflict" as const };
      }
    }

    const patchArtifactId = `patch-${candidateId}`;
    const patch = buildPatch(rec.candidate, project, memory.indexDigest, patchArtifactId, actorId, decidedAt);
    await writeJson(deps, patchPath(project, patchArtifactId), patch);
    await writeJson(deps, decisionPath(project, candidateId), {
      decision, actorId, decidedAt, patchArtifactId, ...(note ? { note } : {}),
    } satisfies DecisionRecord);
    await emitOnce(deps, project.id, "memory.review_decided", {
      candidateId, decision, actorId, idempotencyKey: key,
    });
    await emitOnce(deps, project.id, "memory.patch_created", {
      candidateId, patchArtifactId, baseDigest: memory.indexDigest, idempotencyKey: key,
    });
    return { outcome: "patch_created" as const, patchArtifactId };
  });
}

/** Reads a stored patch (for the integrator in a later task); path-checked like every other access. */
export async function readPatch(
  project: ReviewProject,
  patchArtifactId: string,
  deps: ReviewDeps,
): Promise<PatchRecord | null> {
  if (!PATCH_ID.test(patchArtifactId)) return null;
  return readJson<PatchRecord>(deps, patchPath(project, patchArtifactId));
}

