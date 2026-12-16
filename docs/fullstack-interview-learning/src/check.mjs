// Kiểm tra nội dung bài học. Dùng: node src/check.mjs [1.1 1.2 | part:3]   (không tham số = tất cả)
// Chạy thật các block "js run"/"ts run" và so với block "output" ngay sau nó.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { curriculum, skills, SRC, SECTIONS, CASE_FIELDS, EN_FIELDS, QR_PARTS, parseLesson, codeBlocks } from "./lib/parse.mjs";

const tsPath = [join(SRC, "../../../personal-workspace/app/node_modules/typescript"), join(SRC, "../../../youtube-channel/remotion/node_modules/typescript")].find(existsSync);
const ts = tsPath ? createRequire(import.meta.url)(tsPath) : null;

const TYPES = ["fundamental", "mechanism", "practical", "production", "follow-up"];
const DIFF = ["junior", "middle", "senior"];
const PRIO = ["P0", "P1", "P2"];
const GROUPS = ["race-condition", "memory", "state", "performance", "rendering", "data-consistency", "database", "search", "security", "auth", "reliability", "testing", "deployment", "ai-code", "architecture", "process"];
const PROJECTS = ["-", "smart-hub", "pim", "smart-exchange", "dna-explorer", "attainia", "kardsys"];
const DIAGRAMS = ["flow", "seq", "graph"];
const skillIds = new Set(skills.map((s) => s.id));
const PLACEHOLDER = /\b(TODO|TBD|FIXME|lorem ipsum)\b|đang cập nhật|sẽ bổ sung sau/i;

const args = process.argv.slice(2);
const wanted = curriculum.lessons.filter((l) => !args.length || args.includes(l.id) || args.includes("part:" + l.part));
let errors = 0;
const seenQ = new Map(), seenC = new Map(), seenA = new Map(), total = { q: 0, c: 0, en: 0, run: 0, code: 0 };
const tmp = mkdtempSync(join(tmpdir(), "lesson-check-"));
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tidy = (s) => s.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trim();

const LOADER = { js: "JS", javascript: "JS", jsx: "JSX", ts: "TS", typescript: "TS", tsx: "TSX" };
function transpile(code, lang) {
  const r = ts.transpileModule(code, { reportDiagnostics: true, fileName: "x." + (lang.endsWith("x") ? "tsx" : "ts"), compilerOptions: { target: 99, module: 99, jsx: 2, experimentalDecorators: true } });
  const bad = (r.diagnostics ?? []).filter((d) => d.category === 1);
  return { out: r.outputText, err: bad.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " ")).join("; ") };
}
function checkCode(md, fail) {
  const blocks = codeBlocks(md);
  blocks.forEach((b, i) => {
    if (DIAGRAMS.includes(b.lang)) return checkDiagram(b, fail);
    if (b.lang === "output") return;
    total.code++;
    if (!b.lang) fail("code fence thiếu ngôn ngữ");
    const label = `${b.lang}: "${b.code.trim().split("\n")[0].slice(0, 50)}"`;
    if (b.lang === "json") { try { JSON.parse(b.code); } catch (e) { fail(`JSON sai ${label}: ${e.message}`); } }
    let code = b.code, lang = b.lang;
    if (lang === "vue") { code = [...b.code.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n"); lang = "ts"; }
    if (ts && LOADER[lang]) {
      const r = transpile(code, lang);
      if (r.err) fail(`syntax ${label}: ${r.err}`);
      code = r.out;
    }
    if (b.run) {
      total.run++;
      const next = blocks[i + 1];
      if (!next || next.lang !== "output") return fail(`block run thiếu block output ngay sau ${label}`);
      const cjs = /\brequire\(|module\.exports|\bsloppy\b/.test(b.info + b.code);
      const file = join(tmp, cjs ? "r.cjs" : "r.mjs");
      writeFileSync(file, code);
      const r = spawnSync(process.execPath, [/\bgc\b/.test(b.info) ? "--expose-gc" : "--no-warnings", file], { encoding: "utf8", timeout: 15000, cwd: tmp });
      const got = tidy(r.stdout ?? ""), want = tidy(next.code);
      if (got !== want) fail(`output lệch ${label}\n     mong đợi: ${JSON.stringify(want)}\n     thực tế:  ${JSON.stringify(got)} ${tidy(r.stderr ?? "").slice(0, 300)}`);
    }
  });
}
function checkDiagram(b, fail) {
  const lines = b.code.split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines[0]?.startsWith("title:")) fail(`${b.lang}: dòng đầu phải là "title: ..."`);
  const body = lines.slice(1);
  if (b.lang === "flow" && (body.length < 3 || body.length > 10)) fail("flow cần 3-10 bước");
  if (b.lang === "seq") {
    const actors = body.find((l) => l.startsWith("actors:"))?.slice(7).split("|").map((s) => s.trim()) ?? [];
    if (actors.length < 2 || actors.length > 5) fail("seq cần 2-5 actors");
    for (const l of body.filter((l) => !l.startsWith("actors:") && !l.startsWith("note:"))) {
      const m = l.match(/^(.+?)\s*(-->|->)\s*(.+?):\s*(.+)$/);
      if (!m || !actors.includes(m[1]) || !actors.includes(m[3])) fail(`seq sai dòng: ${l}`);
    }
  }
  if (b.lang === "graph") {
    const ids = new Set();
    for (const l of body.filter((l) => l.startsWith("row:"))) for (const n of l.slice(4).split("|")) {
      const m = n.trim().match(/^([a-z0-9_]+)\[(.+)\]$/i);
      m ? ids.add(m[1]) : fail(`graph sai node: ${n}`);
    }
    for (const l of body.filter((l) => !l.startsWith("row:"))) {
      const m = l.match(/^(\w+)\s*->\s*(\w+)(?::\s*(.+))?$/);
      if (!m || !ids.has(m[1]) || !ids.has(m[2])) fail(`graph sai cạnh: ${l}`);
    }
  }
}
const rows = (md) => (md ?? "").split("\n").filter((l) => /^\s*\|/.test(l)).length - 2;

for (const l of wanted) {
  const fail = (m) => { errors++; console.log(`✗ ${l.id} ${m}`); };
  const d = parseLesson(l);
  if (!d) { fail("chưa có file nội dung"); continue; }
  const before = errors;
  if (d.sectionNames.join() !== SECTIONS.join()) fail(`sai danh sách/thứ tự section: ${d.sectionNames.join(", ")}`);
  if (d.summary.length < 80) fail("thiếu đoạn tóm tắt đầu bài");
  const min = { objectives: 150, fundamentals: 2000, internals: 2000, workflow: 500, code: 2500, comparison: 700, "cv-mapping": 250, "quick-review": 1200 };
  for (const [s, n] of Object.entries(min)) if ((d.sections[s] ?? "").length < n) fail(`section ${s} quá ngắn (${(d.sections[s] ?? "").length}/${n})`);
  if (PLACEHOLDER.test(d.raw)) fail(`có placeholder: ${d.raw.match(PLACEHOLDER)[0]}`);
  if (rows(d.sections.vocabulary) < 8) fail("vocabulary cần ≥ 8 thuật ngữ");
  for (const w of ["WHAT", "WHY", "HOW"]) if (!new RegExp(`^### .*${w}`, "m").test(d.sections.fundamentals ?? "")) fail(`fundamentals thiếu heading ${w}`);
  if (!codeBlocks(d.sections.workflow ?? "").some((b) => DIAGRAMS.includes(b.lang))) fail("workflow thiếu sơ đồ flow/seq/graph");
  if (rows(d.sections.comparison) < 3) fail("comparison thiếu bảng");
  if ((d.sections.code ?? "").split(/^### Ví dụ/m).length - 1 < 3) fail("code cần ≥ 3 ví dụ");
  for (const p of QR_PARTS) if (!d.quickReview[p]) fail(`quick-review thiếu "${p}"`);

  if (d.questions.length < 8 || d.questions.length > 15) fail(`có ${d.questions.length} câu hỏi (cần 8-15)`);
  for (const t of TYPES) if (!d.questions.some((q) => q.type === t)) fail(`thiếu câu hỏi loại ${t}`);
  for (const q of d.questions) {
    const at = `Q "${q.title.slice(0, 40)}"`;
    if (!TYPES.includes(q.type) || !DIFF.includes(q.difficulty) || !PRIO.includes(q.priority) || !PROJECTS.includes(q.project)) fail(`${at}: meta sai`);
    if (!q.skills?.length || q.skills.some((s) => !skillIds.has(s))) fail(`${at}: skills sai ${q.skills}`);
    if ((q["Ngắn"] ?? "").length < 60 || (q["Sâu"] ?? "").length < 150) fail(`${at}: câu trả lời quá ngắn`);
    for (const [map, key, what] of [[seenQ, norm(q.title), "câu hỏi"], [seenA, norm(q["Ngắn"] ?? ""), "câu trả lời"]]) {
      if (map.has(key)) fail(`${at}: trùng ${what} với ${map.get(key)}`); else map.set(key, l.id);
    }
  }
  if (d.cases.length < 3 || d.cases.length > 5) fail(`có ${d.cases.length} case (cần 3-5)`);
  for (const c of d.cases) {
    const at = `Case "${c.title.slice(0, 40)}"`;
    if (!GROUPS.includes(c.group) || !PRIO.includes(c.priority) || !PROJECTS.includes(c.project)) fail(`${at}: meta sai`);
    if (!c.tech?.length || c.tech.some((s) => !skillIds.has(s))) fail(`${at}: tech sai ${c.tech}`);
    for (const f of CASE_FIELDS) if ((c.fields[f] ?? "").length < 10) fail(`${at}: thiếu ${f}`);
    for (const f of ["Code Before", "Code After"]) if (!codeBlocks(c.fields[f] ?? "").length) fail(`${at}: ${f} không có code`);
    if (seenC.has(norm(c.title))) fail(`${at}: trùng case với ${seenC.get(norm(c.title))}`); else seenC.set(norm(c.title), l.id);
  }
  if (d.english.length < 5 || d.english.length > 10) fail(`có ${d.english.length} câu tiếng Anh (cần 5-10)`);
  for (const e of d.english) for (const f of EN_FIELDS) if (!e[f]) fail(`EN "${e.title.slice(0, 40)}": thiếu ${f}`);
  for (const id of l.skills) {
    const s = skills.find((x) => x.id === id);
    if (!(d.sections["cv-mapping"] ?? "").includes(s.name)) fail(`cv-mapping thiếu skill "${s.name}"`);
    if (!(d.sections["cv-mapping"] ?? "").includes(s.level)) fail(`cv-mapping thiếu evidence level "${s.level}" (${s.name})`);
  }
  checkCode(d.raw, fail);
  total.q += d.questions.length; total.c += d.cases.length; total.en += d.english.length;
  if (errors === before) console.log(`✓ ${l.id} Q${d.questions.length} C${d.cases.length} EN${d.english.length}`);
}
rmSync(tmp, { recursive: true, force: true });
console.log(`\n${wanted.length} bài | ${total.q} Q&A | ${total.c} cases | ${total.en} câu EN | ${total.code} code block | ${total.run} block chạy thật | ${errors} lỗi${ts ? "" : " | KHÔNG có typescript: bỏ qua syntax check"}`);
process.exit(errors ? 1 : 0);
