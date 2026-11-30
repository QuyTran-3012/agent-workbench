import { loadProjectMemory, selectMemory, DEFAULT_REQUIRED_TOKENS } from "./project-memory";
import {
  estimateTokens,
  sha256Lf,
  type MemoryFs,
  type MemoryManifest,
  type MemoryQuery,
} from "./project-memory-contract";
import { validateCandidates, type MemoryCandidate } from "./project-memory-candidate";

export interface FrozenMemory {
  manifest: MemoryManifest;
  digest: string;
  promptBlock: string;
  /** Separate budget report: required memory.md and topics never share a budget. */
  report: {
    requiredTokens: number;
    requiredBudget: number;
    requiredOverBudget: boolean;
    topicTokens: number;
    topicBudget: number;
  };
}

const TOPIC_BUDGET = 1000;

/** Selects once and returns an immutable snapshot; later file edits cannot change it. */
export async function freezeMemorySnapshot(input: {
  project: { id: string; repoRoot: string };
  sourceCommit: string;
  query: MemoryQuery;
  fs: MemoryFs;
  budget?: { topicTokens?: number; requiredTokens?: number };
}): Promise<FrozenMemory> {
  const topicBudget = input.budget?.topicTokens ?? TOPIC_BUDGET;
  const requiredBudget = input.budget?.requiredTokens ?? DEFAULT_REQUIRED_TOKENS;
  const memory = await loadProjectMemory({
    project: input.project,
    sourceCommit: input.sourceCommit,
    fs: input.fs,
  });
  const sel = selectMemory(memory, input.query, { topicTokens: topicBudget, requiredTokens: requiredBudget });
  const parts: string[] = [];
  if (sel.required) parts.push(`## Project memory (memory.md)\n${sel.required.text}`);
  for (const t of sel.topics) {
    parts.push(`## Memory ${t.entry.id} [${t.entry.status}] (${t.selectionReason})\n${t.text}`);
  }
  const frozen: FrozenMemory = {
    manifest: sel.manifest,
    digest: sha256Lf(`${sel.digest}:${sel.required?.sha256 ?? ""}`),
    promptBlock: parts.join("\n\n"),
    report: {
      requiredTokens: sel.required ? estimateTokens(sel.required.text) : 0,
      requiredBudget,
      requiredOverBudget: sel.required?.overBudget ?? false,
      topicTokens: sel.topics.reduce((n, t) => n + estimateTokens(t.text), 0),
      topicBudget,
    },
  };
  return Object.freeze(frozen);
}

export function memoryDelta(
  prev: MemoryManifest | undefined,
  next: MemoryManifest,
): { added: string[]; removed: string[]; changed: string[] } {
  const before = new Map((prev?.entries ?? []).map((e) => [e.id, e]));
  const after = new Map(next.entries.map((e) => [e.id, e]));
  const added = [...after.keys()].filter((id) => !before.has(id)).sort();
  const removed = [...before.keys()].filter((id) => !after.has(id)).sort();
  const changed = [...after.keys()]
    .filter((id) => {
      const a = before.get(id);
      const b = after.get(id)!;
      return a !== undefined && (a.sha256 !== b.sha256 || a.version !== b.version || a.status !== b.status);
    })
    .sort();
  return { added, removed, changed };
}

const MAX_ARTIFACT_CHARS = 200_000;

/**
 * Parses a memory-candidates artifact and hands valid candidates to recordCandidate.
 * Never throws, never logs or returns lesson text, never writes memory.md.
 * Quarantined items yield only reasons (no MemoryCandidate), so they are counted, not recorded.
 */
export async function captureCandidates(
  artifactText: string | null,
  ctx: { projectId: string; taskId: string; runId: string },
  deps: { recordCandidate(c: MemoryCandidate): Promise<void> },
): Promise<{ recorded: number; quarantined: number; failed: number }> {
  if (artifactText === null || artifactText.trim() === "") return { recorded: 0, quarantined: 0, failed: 0 };
  if (artifactText.length > MAX_ARTIFACT_CHARS) return { recorded: 0, quarantined: 1, failed: 0 };
  let raw: unknown;
  try {
    raw = JSON.parse(artifactText);
  } catch {
    return { recorded: 0, quarantined: 1, failed: 0 };
  }
  let result: ReturnType<typeof validateCandidates>;
  try {
    result = validateCandidates(raw, ctx);
  } catch {
    return { recorded: 0, quarantined: 1, failed: 0 };
  }
  let recorded = 0;
  let failed = 0;
  for (const c of result.valid) {
    try {
      await deps.recordCandidate(c);
      recorded += 1;
    } catch {
      failed += 1;
    }
  }
  return { recorded, quarantined: result.quarantined.length, failed };
}
