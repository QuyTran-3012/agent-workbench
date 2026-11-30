import { createHash } from "node:crypto";
import { parse } from "yaml";

export type MemoryStatus = "accepted" | "stale" | "superseded" | "legacy-unverified";
export type MemoryKind = "decision" | "lesson" | "env-limit" | "convention";

export interface MemoryIndexEntry {
  id: string;
  projectId: string;
  version: number;
  kind: MemoryKind;
  summary: string;
  sourcePath: string;
  sectionId: string;
  contentHash: string;
  sourceTaskId?: string;
  sourceRunId?: string;
  evidence: string[];
  tags: string[];
  files: string[];
  stackVersions: Record<string, string>;
  reviewer?: string;
  reviewedAt?: string;
  status: MemoryStatus;
  supersededBy?: string;
}

export type MemoryIndexErrorCode = "unknown_key" | "duplicate_id" | "project_mismatch" | "schema";

export class MemoryIndexError extends Error {
  code: MemoryIndexErrorCode;
  constructor(code: MemoryIndexErrorCode, message: string) {
    super(message);
    this.name = "MemoryIndexError";
    this.code = code;
  }
}

export interface MemoryFs {
  /** Returns file text, or null when the file does not exist. */
  readFile(absPath: string): Promise<string | null>;
  /** Resolves symlinks; rejects when the path does not exist. */
  realpath(absPath: string): Promise<string>;
}

export interface MemoryQuery {
  taskId: string;
  stage: string;
  tags: string[];
  allowedFiles: string[];
  stackVersions: Record<string, string>;
}

export interface MemoryManifestEntry {
  id: string;
  version: number;
  sha256: string;
  status: MemoryStatus;
  selectionReason: string;
}

export interface MemoryManifest {
  projectId: string;
  sourceCommit: string;
  indexDigest: string;
  entries: MemoryManifestEntry[];
}

export interface MemorySelection {
  required: { text: string; sha256: string; overBudget: boolean } | null;
  topics: Array<{ entry: MemoryIndexEntry; text: string; selectionReason: string }>;
  skipped: Array<{ id: string; reason: string }>;
  diagnostics: string[];
  manifest: MemoryManifest;
  digest: string;
}

export function sha256Lf(text: string): string {
  const normalized = text.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

/** Rough estimate only (length / 4), always described as an estimate. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

const ALLOWED_KEYS = new Set([
  "id", "projectId", "version", "kind", "summary", "sourcePath", "sectionId", "contentHash",
  "sourceTaskId", "sourceRunId", "evidence", "tags", "files", "stackVersions", "reviewer",
  "reviewedAt", "status", "supersededBy",
]);
const KINDS = new Set(["decision", "lesson", "env-limit", "convention"]);
const STATUSES = new Set(["accepted", "stale", "superseded", "legacy-unverified"]);

function schema(message: string): never {
  throw new MemoryIndexError("schema", message);
}

function str(raw: Record<string, unknown>, key: string, required: boolean): string | undefined {
  const v = raw[key];
  if (v === undefined || v === null) {
    if (required) schema(`missing ${key}`);
    return undefined;
  }
  if (typeof v !== "string" || (required && v === "")) schema(`${key} must be a string`);
  return v as string;
}

function strList(raw: Record<string, unknown>, key: string): string[] {
  const v = raw[key];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) schema(`${key} must be a string list`);
  return v as string[];
}

export function parseMemoryIndex(yamlText: string, projectId: string): MemoryIndexEntry[] {
  let doc: unknown;
  try {
    doc = parse(yamlText);
  } catch (error) {
    throw new MemoryIndexError("schema", `invalid yaml: ${(error as Error).message}`);
  }
  if (doc === null || doc === undefined) return [];
  const list = Array.isArray(doc) ? doc : (doc as { entries?: unknown }).entries;
  if (!Array.isArray(list)) schema("index must be a list or { entries: [...] }");
  if (!Array.isArray(doc) && Object.keys(doc as object).some((k) => k !== "entries")) {
    throw new MemoryIndexError("unknown_key", "unknown top-level key");
  }

  const seen = new Set<string>();
  const out: MemoryIndexEntry[] = [];
  for (const item of list as unknown[]) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) schema("entry must be an object");
    const raw = item as Record<string, unknown>;
    for (const key of Object.keys(raw)) {
      if (!ALLOWED_KEYS.has(key)) throw new MemoryIndexError("unknown_key", `unknown key ${key}`);
    }
    const id = str(raw, "id", true) as string;
    if (seen.has(id)) throw new MemoryIndexError("duplicate_id", `duplicate id ${id}`);
    seen.add(id);
    const entryProject = str(raw, "projectId", false) ?? projectId;
    if (entryProject !== projectId) {
      throw new MemoryIndexError("project_mismatch", `entry ${id} belongs to ${entryProject}`);
    }
    const kind = str(raw, "kind", true) as string;
    if (!KINDS.has(kind)) schema(`bad kind ${kind}`);
    const version = raw.version === undefined ? 1 : raw.version;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 1) schema("bad version");
    const declared = str(raw, "status", false) ?? "accepted";
    if (!STATUSES.has(declared)) schema(`bad status ${declared}`);
    const sv = raw.stackVersions ?? {};
    if (typeof sv !== "object" || Array.isArray(sv) || Object.values(sv as object).some((x) => typeof x !== "string")) {
      schema("stackVersions must map strings to strings");
    }
    const sourceTaskId = str(raw, "sourceTaskId", false);
    const evidence = strList(raw, "evidence");
    let status = declared as MemoryStatus;
    // Unverified provenance can never be accepted.
    if (status === "accepted" && !sourceTaskId && evidence.length === 0) status = "legacy-unverified";
    out.push({
      id,
      projectId,
      version,
      kind: kind as MemoryKind,
      summary: str(raw, "summary", true) as string,
      sourcePath: str(raw, "sourcePath", true) as string,
      sectionId: str(raw, "sectionId", false) ?? "",
      contentHash: str(raw, "contentHash", true) as string,
      ...(sourceTaskId ? { sourceTaskId } : {}),
      ...(str(raw, "sourceRunId", false) ? { sourceRunId: str(raw, "sourceRunId", false) } : {}),
      evidence,
      tags: strList(raw, "tags"),
      files: strList(raw, "files"),
      stackVersions: { ...(sv as Record<string, string>) },
      ...(str(raw, "reviewer", false) ? { reviewer: str(raw, "reviewer", false) } : {}),
      ...(str(raw, "reviewedAt", false) ? { reviewedAt: str(raw, "reviewedAt", false) } : {}),
      status,
      ...(str(raw, "supersededBy", false) ? { supersededBy: str(raw, "supersededBy", false) } : {}),
    });
  }
  return out;
}
