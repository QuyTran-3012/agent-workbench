import { describe, expect, it } from "vitest";
import { MemoryIndexError, parseMemoryIndex, sha256Lf } from "./project-memory-contract";

const base = `
- id: a
  kind: lesson
  summary: s
  sourcePath: ai-office/memory/topics/a.md
  sectionId: a
  contentHash: abc
  sourceTaskId: T1
  evidence: [e1]
`;

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return (e as MemoryIndexError).code;
  }
  return undefined;
}

describe("project memory contract", () => {
  it("parseMemoryIndex rejects unknown keys with code unknown_key", () => {
    expect(codeOf(() => parseMemoryIndex(base + "  bogus: 1\n", "p"))).toBe("unknown_key");
  });
  it("rejects duplicate ids with duplicate_id", () => {
    expect(codeOf(() => parseMemoryIndex(base + base, "p"))).toBe("duplicate_id");
  });
  it("rejects an entry whose projectId differs from the argument with project_mismatch", () => {
    expect(codeOf(() => parseMemoryIndex(base + "  projectId: other\n", "p"))).toBe("project_mismatch");
  });
  it("sha256Lf gives the same hash for CRLF, BOM and LF input", () => {
    expect(sha256Lf("a\r\nb\n")).toBe(sha256Lf("a\nb\n"));
    expect(sha256Lf("﻿a\nb\n")).toBe(sha256Lf("a\nb\n"));
  });
  it("entry without sourceTaskId and evidence parses as legacy-unverified, never accepted", () => {
    const text = "- id: x\n  kind: lesson\n  summary: s\n  sourcePath: p.md\n  contentHash: h\n  status: accepted\n";
    expect(parseMemoryIndex(text, "p")[0].status).toBe("legacy-unverified");
    expect(parseMemoryIndex(base, "p")[0].status).toBe("accepted");
  });
});
