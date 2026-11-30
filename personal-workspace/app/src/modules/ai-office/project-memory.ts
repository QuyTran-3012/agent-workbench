import fsp from "node:fs/promises";
import path from "node:path";
import {
  MemoryIndexError,
  estimateTokens,
  parseMemoryIndex,
  sha256Lf,
  type MemoryFs,
  type MemoryIndexEntry,
  type MemoryManifest,
  type MemoryQuery,
  type MemorySelection,
} from "./project-memory-contract";

export interface ProjectMemory {
  projectId: string;
  sourceCommit: string;
  required: { text: string; sha256: string } | null;
  entries: Array<{ entry: MemoryIndexEntry; text: string | null; skipReason?: string }>;
  indexDigest: string;
  diagnostics: string[];
}

export const DEFAULT_REQUIRED_TOKENS = 4000;
const MEMORY_FILE = "memory.md";
const INDEX_FILE = "ai-office/memory/index.yaml";

export const nodeMemoryFs: MemoryFs = {
  async readFile(absPath) {
    try {
      return await fsp.readFile(absPath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  },
  realpath: (absPath) => fsp.realpath(absPath),
};

function isInside(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** Reads a file only when its real path stays under root; null when absent. */
async function readInside(
  fs: MemoryFs,
  root: string,
  rel: string,
): Promise<{ text: string | null; reason?: string }> {
  const abs = path.resolve(root, rel);
  if (path.isAbsolute(rel) || !isInside(root, abs)) return { text: null, reason: "outside_root" };
  let real: string;
  try {
    real = await fs.realpath(abs);
  } catch {
    return { text: null, reason: "missing" };
  }
  if (!isInside(root, real)) return { text: null, reason: "outside_root" };
  const text = await fs.readFile(real);
  return text === null ? { text: null, reason: "missing" } : { text };
}

export async function loadProjectMemory(input: {
  project: { id: string; repoRoot: string };
  sourceCommit: string;
  fs: MemoryFs;
}): Promise<ProjectMemory> {
  const { project, sourceCommit, fs } = input;
  const diagnostics: string[] = [];
  let root: string;
  try {
    root = await fs.realpath(project.repoRoot);
  } catch {
    return {
      projectId: project.id, sourceCommit, required: null, entries: [],
      indexDigest: sha256Lf(""), diagnostics: ["repo_root_missing"],
    };
  }

  const req = await readInside(fs, root, MEMORY_FILE);
  if (req.reason === "outside_root") diagnostics.push("memory_md_outside_root");
  const required = req.text === null ? null : { text: req.text, sha256: sha256Lf(req.text) };

  const idx = await readInside(fs, root, INDEX_FILE);
  if (idx.reason === "outside_root") diagnostics.push("index_outside_root");
  const entries: ProjectMemory["entries"] = [];
  if (idx.text !== null) {
    let parsed: MemoryIndexEntry[] = [];
    try {
      parsed = parseMemoryIndex(idx.text.replace(/^\uFEFF/, ""), project.id);
    } catch (error) {
      const code = error instanceof MemoryIndexError ? error.code : "schema";
      diagnostics.push(`index_invalid: ${code}`);
    }
    for (const entry of parsed) {
      const read = await readInside(fs, root, entry.sourcePath);
      if (read.text === null) {
        entries.push({ entry, text: null, skipReason: read.reason ?? "missing" });
      } else if (sha256Lf(read.text) !== entry.contentHash) {
        entries.push({ entry, text: null, skipReason: "hash_mismatch" });
      } else {
        entries.push({ entry, text: read.text });
      }
    }
  }
  return {
    projectId: project.id,
    sourceCommit,
    required,
    entries,
    indexDigest: sha256Lf(idx.text ?? ""),
    diagnostics,
  };
}

function overlap(a: string[], b: string[]): string[] {
  const set = new Set(b);
  return a.filter((x) => set.has(x));
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function selectMemory(
  memory: ProjectMemory,
  query: MemoryQuery,
  budget: { topicTokens: number; requiredTokens?: number },
): MemorySelection {
  const skipped: MemorySelection["skipped"] = [];
  const replacements = new Set(
    memory.entries.filter((e) => e.entry.status === "superseded" && e.entry.supersededBy).map((e) => e.entry.supersededBy as string),
  );

  interface Candidate {
    entry: MemoryIndexEntry;
    text: string;
    score: number;
    reason: string;
  }
  const candidates: Candidate[] = [];

  for (const { entry, text, skipReason } of memory.entries) {
    if (skipReason || text === null) {
      skipped.push({ id: entry.id, reason: skipReason ?? "missing" });
      continue;
    }
    if (entry.status === "superseded") {
      skipped.push({ id: entry.id, reason: "superseded" });
      continue;
    }
    const tagHits = overlap(entry.tags, query.tags);
    const fileHits = overlap(entry.files, query.allowedFiles);
    const stageHit = entry.tags.includes(query.stage);
    const replaces = replacements.has(entry.id);
    const score = tagHits.length * 2 + fileHits.length * 3 + (stageHit ? 1 : 0) + (replaces ? 1 : 0);

    if (entry.status === "legacy-unverified" && fileHits.length === 0) {
      skipped.push({ id: entry.id, reason: "legacy_not_required" });
      continue;
    }
    if (score === 0) {
      skipped.push({ id: entry.id, reason: "not_relevant" });
      continue;
    }

    const parts: string[] = [];
    if (tagHits.length) parts.push(`tags: ${tagHits.sort().join(",")}`);
    if (fileHits.length) parts.push(`files: ${fileHits.sort().join(",")}`);
    if (stageHit) parts.push(`stage: ${query.stage}`);
    if (replaces) parts.push("replaces superseded entry");

    let effective = entry;
    if (entry.status === "accepted") {
      const mismatch = Object.keys(entry.stackVersions).filter(
        (k) => query.stackVersions[k] !== undefined && query.stackVersions[k] !== entry.stackVersions[k],
      );
      if (mismatch.length > 0) {
        effective = { ...entry, status: "stale" };
        parts.push(`stale: stack ${mismatch.sort().join(",")} differs`);
      }
    }
    if (entry.status === "stale") parts.push("stale");
    if (entry.status === "legacy-unverified") parts.push("legacy-unverified");
    candidates.push({ entry: effective, text, score, reason: parts.join("; ") });
  }

  const rank = (s: string) => (s === "accepted" ? 0 : 1);
  candidates.sort(
    (a, b) => rank(a.entry.status) - rank(b.entry.status) || b.score - a.score || a.entry.id.localeCompare(b.entry.id),
  );

  const topics: MemorySelection["topics"] = [];
  let used = 0;
  let exhausted = false;
  for (const c of candidates) {
    const cost = estimateTokens(c.text);
    if (exhausted || used + cost > budget.topicTokens) {
      exhausted = true; // strict priority: nothing below a dropped entry gets in
      skipped.push({ id: c.entry.id, reason: "over_budget" });
      continue;
    }
    used += cost;
    topics.push({ entry: c.entry, text: c.text, selectionReason: c.reason });
  }

  const required = memory.required
    ? {
        text: memory.required.text,
        sha256: memory.required.sha256,
        overBudget: estimateTokens(memory.required.text) > (budget.requiredTokens ?? DEFAULT_REQUIRED_TOKENS),
      }
    : null;

  const manifest: MemoryManifest = {
    projectId: memory.projectId,
    sourceCommit: memory.sourceCommit,
    indexDigest: memory.indexDigest,
    entries: topics
      .map((t) => ({
        id: t.entry.id,
        version: t.entry.version,
        sha256: sha256Lf(t.text),
        status: t.entry.status,
        selectionReason: t.selectionReason,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
  skipped.sort((a, b) => a.id.localeCompare(b.id));

  return {
    required,
    topics,
    skipped,
    diagnostics: [...memory.diagnostics],
    manifest,
    digest: sha256Lf(stableStringify(manifest)),
  };
}
