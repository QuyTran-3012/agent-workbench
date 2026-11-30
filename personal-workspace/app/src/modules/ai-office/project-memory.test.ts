import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Lf, type MemoryQuery } from "./project-memory-contract";
import { loadProjectMemory, nodeMemoryFs, selectMemory } from "./project-memory";

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

function tmp(): string {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), "pm-"));
  roots.push(r);
  return r;
}

interface TopicSpec {
  id: string;
  text: string;
  tags?: string[];
  files?: string[];
  status?: string;
  stackVersions?: Record<string, string>;
  supersededBy?: string;
  sourceTaskId?: string | null;
  sourcePath?: string;
  hash?: string;
}

function makeProject(root: string, memoryMd: string | null, topics: TopicSpec[] | "invalid" | null) {
  if (memoryMd !== null) fs.writeFileSync(path.join(root, "memory.md"), memoryMd);
  if (topics === null) return;
  const dir = path.join(root, "ai-office/memory");
  fs.mkdirSync(path.join(dir, "topics"), { recursive: true });
  if (topics === "invalid") {
    fs.writeFileSync(path.join(dir, "index.yaml"), "- id: a\n  bogus: 1\n");
    return;
  }
  const lines: string[] = [];
  for (const t of topics) {
    const rel = t.sourcePath ?? `ai-office/memory/topics/${t.id}.md`;
    if (!t.sourcePath) fs.writeFileSync(path.join(dir, "topics", `${t.id}.md`), t.text);
    lines.push(`- id: ${t.id}`, "  kind: lesson", "  summary: s", `  sourcePath: ${rel}`, `  sectionId: ${t.id}`);
    lines.push(`  contentHash: ${t.hash ?? sha256Lf(t.text)}`);
    if (t.sourceTaskId !== null) lines.push(`  sourceTaskId: ${t.sourceTaskId ?? "T1"}`);
    lines.push(`  status: ${t.status ?? "accepted"}`);
    lines.push(`  tags: ${JSON.stringify(t.tags ?? [])}`, `  files: ${JSON.stringify(t.files ?? [])}`);
    lines.push(`  stackVersions: ${JSON.stringify(t.stackVersions ?? {})}`);
    if (t.supersededBy) lines.push(`  supersededBy: ${t.supersededBy}`);
  }
  fs.writeFileSync(path.join(dir, "index.yaml"), lines.join("\n") + "\n");
}

const query: MemoryQuery = { taskId: "T1", stage: "implementation", tags: ["db"], allowedFiles: [], stackVersions: {} };
const budget = { topicTokens: 1000 };

async function load(id: string, root: string) {
  return loadProjectMemory({ project: { id, repoRoot: root }, sourceCommit: "c0ffee", fs: nodeMemoryFs });
}

describe("project memory reader", () => {
  it("two projects with the same entry id never share bytes", async () => {
    const a = tmp();
    const b = tmp();
    makeProject(a, "RULES A", [{ id: "same", text: "topic of A", tags: ["db"] }]);
    makeProject(b, "RULES B", [{ id: "same", text: "topic of B", tags: ["db"] }]);
    const sa = selectMemory(await load("pa", a), query, budget);
    const sb = selectMemory(await load("pb", b), query, budget);
    expect(sa.topics[0].text).toBe("topic of A");
    expect(sb.topics[0].text).toBe("topic of B");
    expect(sa.required?.text).not.toBe(sb.required?.text);
    expect(sa.manifest.projectId).toBe("pa");
    expect(sb.manifest.projectId).toBe("pb");
    expect(JSON.stringify(sa.manifest)).not.toContain("pb");
  });

  it("missing memory.md and index.yaml gives required null, topics empty, no throw", async () => {
    const r = tmp();
    const sel = selectMemory(await load("p", r), query, budget);
    expect(sel.required).toBeNull();
    expect(sel.topics).toEqual([]);
  });

  it("invalid index.yaml still provides memory.md and reports diagnostic index_invalid", async () => {
    const r = tmp();
    makeProject(r, "RULES", "invalid");
    const sel = selectMemory(await load("p", r), query, budget);
    expect(sel.required?.text).toBe("RULES");
    expect(sel.topics).toEqual([]);
    expect(sel.diagnostics.some((d) => d.startsWith("index_invalid"))).toBe(true);
  });

  it("topic path with .. or a symlink resolving outside repoRoot is skipped with reason outside_root", async () => {
    const r = tmp();
    const outside = tmp();
    fs.writeFileSync(path.join(outside, "secret.md"), "SECRET");
    makeProject(r, "R", [
      { id: "dots", text: "SECRET", tags: ["db"], sourcePath: `../${path.basename(outside)}/secret.md` },
      { id: "link", text: "SECRET", tags: ["db"], sourcePath: "ai-office/memory/topics/link.md" },
    ]);
    fs.symlinkSync(path.join(outside, "secret.md"), path.join(r, "ai-office/memory/topics/link.md"));
    const sel = selectMemory(await load("p", r), query, budget);
    expect(sel.topics).toEqual([]);
    expect(sel.skipped).toEqual(
      expect.arrayContaining([
        { id: "dots", reason: "outside_root" },
        { id: "link", reason: "outside_root" },
      ]),
    );
  });

  it("topic whose bytes no longer match contentHash is skipped with reason hash_mismatch", async () => {
    const r = tmp();
    makeProject(r, "R", [{ id: "t", text: "changed", tags: ["db"], hash: sha256Lf("original") }]);
    const sel = selectMemory(await load("p", r), query, budget);
    expect(sel.topics).toEqual([]);
    expect(sel.skipped).toEqual([{ id: "t", reason: "hash_mismatch" }]);
  });

  it("entry with stackVersions mismatching the query is returned as stale, not accepted", async () => {
    const r = tmp();
    makeProject(r, "R", [{ id: "t", text: "x", tags: ["db"], stackVersions: { next: "15" } }]);
    const sel = selectMemory(await load("p", r), { ...query, stackVersions: { next: "16" } }, budget);
    expect(sel.topics[0].entry.status).toBe("stale");
    expect(sel.manifest.entries[0].status).toBe("stale");
  });

  it("superseded entries are never selected and the replacement is", async () => {
    const r = tmp();
    makeProject(r, "R", [
      { id: "old", text: "old", tags: ["db"], status: "superseded", supersededBy: "new" },
      { id: "new", text: "new", tags: [] },
    ]);
    const sel = selectMemory(await load("p", r), query, budget);
    expect(sel.topics.map((t) => t.entry.id)).toEqual(["new"]);
    expect(sel.skipped).toEqual(expect.arrayContaining([{ id: "old", reason: "superseded" }]));
  });

  it("legacy-unverified entry is provided only when allowedFiles require it, labelled legacy-unverified", async () => {
    const r = tmp();
    makeProject(r, "R", [{ id: "leg", text: "legacy", tags: ["db"], files: ["src/a.ts"], sourceTaskId: null }]);
    const mem = await load("p", r);
    expect(selectMemory(mem, query, budget).topics).toEqual([]);
    const sel = selectMemory(mem, { ...query, allowedFiles: ["src/a.ts"] }, budget);
    expect(sel.topics[0].entry.status).toBe("legacy-unverified");
    expect(sel.topics[0].selectionReason).toContain("legacy-unverified");
  });

  it("topics beyond the 1000 token budget are dropped lowest priority first, required memory.md over budget sets overBudget true and keeps full text", async () => {
    const r = tmp();
    const big = "x".repeat(2400); // 600 tokens estimated
    const required = "y".repeat(20000); // 5000 tokens, over the 4000 required budget
    makeProject(r, required, [
      { id: "hi", text: big, tags: ["db", "other"], files: ["a"] },
      { id: "mid", text: big, tags: ["db", "other"] },
      { id: "lo", text: "z", tags: ["db"] },
    ]);
    const sel = selectMemory(await load("p", r), { ...query, tags: ["db", "other"], allowedFiles: ["a"] }, budget);
    expect(sel.topics.map((t) => t.entry.id)).toEqual(["hi"]);
    expect(sel.skipped).toEqual(
      expect.arrayContaining([
        { id: "mid", reason: "over_budget" },
        { id: "lo", reason: "over_budget" },
      ]),
    );
    expect(sel.required?.overBudget).toBe(true);
    expect(sel.required?.text).toBe(required);
  });

  it("selection is deterministic: same input gives identical manifest and digest", async () => {
    const r = tmp();
    makeProject(r, "R", [
      { id: "b", text: "b", tags: ["db"] },
      { id: "a", text: "a", tags: ["db"] },
    ]);
    const mem = await load("p", r);
    const s1 = selectMemory(mem, query, budget);
    const s2 = selectMemory(await load("p", r), query, budget);
    expect(s1.manifest).toEqual(s2.manifest);
    expect(s1.digest).toBe(s2.digest);
    expect(s1.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("required memory.md is judged against requiredTokens, separate from the topic budget", async () => {
    const r = tmp();
    makeProject(r, "y".repeat(8000), []); // 2000 tokens
    const mem = await load("p", r);
    expect(selectMemory(mem, query, { topicTokens: 1000 }).required?.overBudget).toBe(false);
    expect(selectMemory(mem, query, { topicTokens: 1000, requiredTokens: 1500 }).required?.overBudget).toBe(true);
    expect(selectMemory(mem, query, { topicTokens: 0 }).required?.text).toBe("y".repeat(8000));
  });

  it("memory.md or index.yaml that is a symlink escaping the repo root is reported and not read", async () => {
    const r = tmp();
    const outside = tmp();
    fs.writeFileSync(path.join(outside, "m.md"), "SECRET");
    fs.writeFileSync(path.join(outside, "i.yaml"), "- id: a\n");
    fs.symlinkSync(path.join(outside, "m.md"), path.join(r, "memory.md"));
    fs.mkdirSync(path.join(r, "ai-office/memory"), { recursive: true });
    fs.symlinkSync(path.join(outside, "i.yaml"), path.join(r, "ai-office/memory/index.yaml"));
    const sel = selectMemory(await load("p", r), query, budget);
    expect(sel.required).toBeNull();
    expect(sel.topics).toEqual([]);
    expect(sel.diagnostics).toEqual(expect.arrayContaining(["memory_md_outside_root", "index_outside_root"]));
  });

  it("a UTF-8 BOM in memory.md or a topic does not change hashes or accept/reject outcome", async () => {
    const plain = tmp();
    const bom = tmp();
    makeProject(plain, "RULES", [{ id: "t", text: "topic", tags: ["db"] }]);
    makeProject(bom, "\uFEFFRULES", [{ id: "t", text: "topic", tags: ["db"] }]);
    // BOM + CRLF on the topic bytes and the index file: hash is over normalized LF content.
    fs.writeFileSync(path.join(bom, "ai-office/memory/topics/t.md"), "\uFEFFtopic");
    const idxPath = path.join(bom, "ai-office/memory/index.yaml");
    fs.writeFileSync(idxPath, "\uFEFF" + fs.readFileSync(idxPath, "utf8").replace(/\n/g, "\r\n"));
    const a = selectMemory(await load("p", plain), query, budget);
    const b = selectMemory(await load("p", bom), query, budget);
    expect(b.required?.sha256).toBe(a.required?.sha256);
    expect(b.topics.map((t) => t.entry.id)).toEqual(["t"]);
    expect(b.manifest.entries[0].sha256).toBe(a.manifest.entries[0].sha256);
    expect(b.manifest.indexDigest).toBe(a.manifest.indexDigest);
    expect(b.diagnostics).toEqual([]);
  });
});
