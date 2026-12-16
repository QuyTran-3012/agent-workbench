// Đọc curriculum + bài học Markdown thành object. Dùng chung cho check.mjs và build.mjs.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT = join(SRC, "..");
const json = (f) => JSON.parse(readFileSync(join(SRC, f), "utf8"));
export const curriculum = json("curriculum.json");
export const skills = json("skills.json");

export const SECTIONS = ["objectives", "vocabulary", "fundamentals", "internals", "workflow", "code", "comparison", "questions", "cases", "cv-mapping", "english", "quick-review"];
export const CASE_FIELDS = ["Scenario", "Symptom", "Root Cause", "Reproduction", "Debugging", "Tools", "Solution", "Code Before", "Code After", "Trade-off", "Prevention", "Interview Answer"];
export const EN_FIELDS = ["VI", "Answer", "Answer VI", "Vocabulary", "Grammar"];
export const QR_PARTS = ["Key concepts", "Mechanisms", "Common mistakes", "Production solutions", "Interview keywords", "Câu hỏi đào sâu"];

const partOf = (lesson) => curriculum.parts.find((p) => p.id === lesson.part);
export const contentPath = (lesson) => join(SRC, "content", partOf(lesson).slug, lesson.file + ".md");
export const lessonHref = (lesson) => `lessons/${partOf(lesson).slug}/${lesson.file}.html`;

/** Tách theo heading đúng cấp, bỏ qua heading nằm trong code fence. Trả về {intro, items:[{title, body}]}. */
export function splitHeadings(md, level) {
  const mark = "#".repeat(level) + " ";
  const intro = [], items = [];
  let fence = null;
  for (const line of md.split("\n")) {
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (f) {
      if (!fence) fence = f[1];
      else if (f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
    }
    if (!fence && !f && line.startsWith(mark)) items.push({ title: line.slice(mark.length).trim(), body: [] });
    else (items.length ? items.at(-1).body : intro).push(line);
  }
  return { intro: intro.join("\n").trim(), items: items.map((i) => ({ title: i.title, body: i.body.join("\n").trim() })) };
}

/** Dòng "> key: value | key: value" ngay đầu body. */
function takeMeta(body) {
  const [first, ...rest] = body.split("\n");
  if (!first.startsWith("> ")) return { meta: {}, body };
  const meta = {};
  for (const pair of first.slice(2).split("|")) {
    const i = pair.indexOf(":");
    if (i > 0) meta[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
  for (const k of ["skills", "tech"]) if (meta[k] !== undefined) meta[k] = meta[k].split(",").map((s) => s.trim()).filter(Boolean);
  return { meta, body: rest.join("\n").trim() };
}

/** Các khối bắt đầu bằng "**Label:**" ở đầu dòng. */
function labelled(body, labels) {
  const out = {};
  let cur = null;
  for (const line of body.split("\n")) {
    const label = labels.find((l) => line.startsWith(`**${l}:**`));
    if (label) { cur = label; out[cur] = [line.slice(label.length + 5).trim()]; }
    else if (cur) out[cur].push(line);
  }
  for (const k in out) out[k] = out[k].join("\n").trim();
  return out;
}

export function codeBlocks(md) {
  const out = [];
  const re = /^(`{3,})([^\n]*)\n([\s\S]*?)^\1[ \t]*$/gm;
  for (const m of md.matchAll(re)) out.push({ info: m[2].trim(), lang: m[2].trim().split(/\s+/)[0], run: /\brun\b/.test(m[2]), code: m[3], end: m.index + m[0].length, index: m.index });
  return out;
}

export function parseLesson(lesson) {
  const path = contentPath(lesson);
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const { intro, items } = splitHeadings(raw, 2);
  const sections = Object.fromEntries(items.map((i) => [i.title, i.body]));
  const sub = (name, prefix) => splitHeadings(sections[name] ?? "", 3).items
    .filter((i) => i.title.startsWith(prefix))
    .map((i) => ({ title: i.title.slice(prefix.length).trim(), ...takeMeta(i.body) }));
  return {
    lesson, raw, summary: intro, sectionNames: items.map((i) => i.title), sections,
    questions: sub("questions", "Q:").map((q, n) => ({ id: `q${n + 1}`, title: q.title, ...q.meta, ...labelled(q.body, ["Ngắn", "Sâu"]) })),
    cases: sub("cases", "Case:").map((c, n) => ({ id: `case${n + 1}`, title: c.title, ...c.meta, fields: Object.fromEntries(splitHeadings(c.body, 4).items.map((i) => [i.title, i.body])) })),
    english: sub("english", "EN:").map((e, n) => ({ id: `en${n + 1}`, title: e.title, ...labelled(e.body, EN_FIELDS) })),
    quickReview: Object.fromEntries(splitHeadings(sections["quick-review"] ?? "", 3).items.map((i) => [i.title, i.body])),
  };
}
