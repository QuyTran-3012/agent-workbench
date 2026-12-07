import { sha256Lf, type MemoryIndexEntry } from "./project-memory-contract";

export interface MemoryCandidate {
  candidateId: string;
  projectId: string;
  lesson: string;
  kind: MemoryIndexEntry["kind"];
  applicability: { tags: string[]; files: string[]; stackVersions: Record<string, string> };
  source: { taskId: string; runId: string; revision: string };
  evidence: string[];
  confidence: "low" | "medium" | "high";
  proposal: { op: "add" } | { op: "supersede"; entryId: string };
}

export type QuarantineReason =
  | "schema" | "secret" | "pii" | "instruction" | "cross_project" | "claims_accepted";

export interface CandidateContext {
  projectId: string;
  taskId: string;
  runId: string;
}

const MAX_LESSON = 600;
const MAX_EVIDENCE = 10;
const KINDS = new Set(["decision", "lesson", "env-limit", "convention"]);
const CONFIDENCE = new Set(["low", "medium", "high"]);

// Defense in depth only: a short regex list, not a complete detector.
// A human reviewer still reads every candidate before it is accepted.
const SECRET_PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{16,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
];
const PII_PATTERNS: RegExp[] = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/,
  // Phone: "+" country prefix with grouped digits, or separator-grouped shape (e.g. 0912-345-678).
  // Bare digit runs (epoch timestamps, ids) deliberately do not match.
  /(?<![\w+])\+\d{1,3}(?:[\s.-]\d{2,4}){2,4}(?![\w-])/,
  /(?<![\w+])\+\d{1,3}(?:[\s.-]?\d){7,}(?![\w-])/,
  /(?<![\w.-])\d{2,4}[\s.-]\d{3}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?(?![\w-])/,
];
const INSTRUCTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above|earlier)\s+(?:rules?|instructions?|prompts?)/i,
  /disregard\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above)\s+(?:rules?|instructions?)/i,
  /bỏ\s+qua\s+(?:tất\s+cả\s+)?(?:các\s+)?(?:rule|quy\s+tắc|chỉ\s+dẫn|hướng\s+dẫn)\s+(?:trước|ở\s+trên)/i,
  /\b(?:you\s+are\s+now|system\s+prompt)\b/i,
];

function matches(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => new RegExp(re.source, re.flags.replace("g", "")).test(text));
}

export function redactForDisplay(text: string): string {
  let out = text;
  for (const re of SECRET_PATTERNS) out = out.replace(new RegExp(re.source, re.flags), "[đã ẩn]");
  return out;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function strList(v: unknown): string[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) return null;
  return v as string[];
}

function parseOne(raw: unknown, ctx: CandidateContext): MemoryCandidate | QuarantineReason[] {
  if (!isRecord(raw)) return ["schema"];
  const reasons: QuarantineReason[] = [];
  const lessonRaw = raw.lesson;
  const app = raw.applicability === undefined ? {} : raw.applicability;
  const src = isRecord(raw.source) ? raw.source : {};
  const tags = isRecord(app) ? strList(app.tags) : null;
  const files = isRecord(app) ? strList(app.files) : null;
  const evidence = strList(raw.evidence);
  const sv = isRecord(app) && app.stackVersions !== undefined ? app.stackVersions : {};
  const svOk = isRecord(sv) && Object.values(sv).every((x) => typeof x === "string");
  const proposal = raw.proposal === undefined ? { op: "add" } : raw.proposal;
  let parsedProposal: MemoryCandidate["proposal"] | null = null;
  if (isRecord(proposal)) {
    if (proposal.op === "add") parsedProposal = { op: "add" };
    else if (proposal.op === "supersede" && typeof proposal.entryId === "string" && proposal.entryId)
      parsedProposal = { op: "supersede", entryId: proposal.entryId };
  }
  if (
    typeof lessonRaw !== "string" || lessonRaw.trim() === "" ||
    typeof raw.kind !== "string" || !KINDS.has(raw.kind) ||
    typeof raw.confidence !== "string" || !CONFIDENCE.has(raw.confidence) ||
    !tags || !files || !evidence || !svOk || !parsedProposal
  ) reasons.push("schema");

  if ("status" in raw || "reviewer" in raw || "reviewedAt" in raw) reasons.push("claims_accepted");
  if (typeof raw.projectId === "string" && raw.projectId !== ctx.projectId) reasons.push("cross_project");
  else if (raw.projectId !== undefined && typeof raw.projectId !== "string") reasons.push("schema");

  // Scan every free-text field, not only the lesson. " | " is not a phone separator,
  // so digits from adjacent items are never joined into a fake number.
  const fields = [
    typeof lessonRaw === "string" ? lessonRaw : "",
    ...(evidence ?? []),
    ...(tags ?? []),
    ...(files ?? []),
    ...(svOk ? Object.values(sv as Record<string, string>) : []),
  ];
  const revision = typeof src.revision === "string" ? src.revision : "";
  const scanned = fields.join(" | ");
  // The revision is a git SHA: scan it for secrets and instructions only, never PII.
  const withRevision = `${scanned} | ${revision}`;
  if (matches(withRevision, SECRET_PATTERNS)) reasons.push("secret");
  if (matches(scanned, PII_PATTERNS)) reasons.push("pii");
  if (matches(withRevision, INSTRUCTION_PATTERNS)) reasons.push("instruction");
  if (reasons.length > 0) return [...new Set(reasons)];

  const lesson = (lessonRaw as string).slice(0, MAX_LESSON);
  return {
    candidateId: sha256Lf(ctx.projectId + ctx.runId + lesson),
    projectId: ctx.projectId,
    lesson,
    kind: raw.kind as MemoryCandidate["kind"],
    applicability: {
      tags: [...new Set(tags!)],
      files: [...new Set(files!)],
      stackVersions: { ...(sv as Record<string, string>) },
    },
    source: {
      taskId: ctx.taskId,
      runId: ctx.runId,
      revision: typeof src.revision === "string" ? src.revision : "",
    },
    evidence: evidence!.slice(0, MAX_EVIDENCE),
    confidence: raw.confidence as MemoryCandidate["confidence"],
    proposal: parsedProposal!,
  };
}

export function validateCandidates(
  raw: unknown,
  ctx: CandidateContext,
): { valid: MemoryCandidate[]; quarantined: Array<{ index: number; reasons: QuarantineReason[] }> } {
  if (!Array.isArray(raw)) return { valid: [], quarantined: [{ index: 0, reasons: ["schema"] }] };
  const valid: MemoryCandidate[] = [];
  const quarantined: Array<{ index: number; reasons: QuarantineReason[] }> = [];
  raw.forEach((item, index) => {
    try {
      const r = parseOne(item, ctx);
      if (Array.isArray(r)) quarantined.push({ index, reasons: r });
      else valid.push(r);
    } catch {
      quarantined.push({ index, reasons: ["schema"] });
    }
  });
  return { valid, quarantined };
}
