// Static-site generator for Full Stack Interview Learning.
// Supports optional --pages <dir> and --out <dir> overrides.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  curriculum,
  skills,
  SRC,
  ROOT,
  lessonHref,
  parseLesson
} from "./lib/parse.mjs";
import { createIdRegistry, renderMarkdown, splitTableRow } from "./lib/markdown.mjs";
import {
  PROJECT_LABELS,
  renderLessonPage,
  renderIndexPage,
  renderCvMappingPage,
  renderQuestionsBankPage,
  renderCasesBankPage,
  renderQuickReviewPage,
  renderProjectInterviewPage,
  renderAgentSkillsPage
} from "./lib/templates.mjs";

function parseArgs(argv) {
  const opts = {
    pagesDir: join(SRC, "pages"),
    outDir: ROOT
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--pages" && argv[i + 1]) {
      opts.pagesDir = resolve(argv[++i]);
    } else if (arg === "--out" && argv[i + 1]) {
      opts.outDir = resolve(argv[++i]);
    }
  }
  return opts;
}

const partOf = (lesson) => curriculum.parts.find((p) => p.id === lesson.part);

function writeOut(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function serializeDataJs(propName, data) {
  const json = JSON.stringify(data)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `window.FIL_DATA = window.FIL_DATA || {};\nwindow.FIL_DATA.${propName} = ${json};\n`;
}

function snippet(text, max = 140) {
  const clean = String(text ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
}

function extractVocabRows(md) {
  const lines = String(md ?? "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("|"));
  if (lines.length < 3) return [];
  return lines.slice(2).map((line) => {
    const cells = splitTableRow(line);
    return {
      term: cells[0] ?? "",
      ipa: cells[1] ?? "",
      vi: cells[2] ?? "",
      meaning: cells[3] ?? ""
    };
  }).filter((r) => r.term);
}

function readOptionalPage(pagesDir, filename) {
  const p = join(pagesDir, filename);
  if (!existsSync(p)) return null;
  return readFileSync(p, "utf8");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const skillsMap = new Map(skills.map((s) => [s.id, s]));

  const parsedLessons = [];
  const missingLessons = [];

  for (const lesson of curriculum.lessons) {
    const parsed = parseLesson(lesson);
    if (!parsed) {
      missingLessons.push(lesson);
      console.warn(`⚠ Bỏ qua bài ${lesson.id} (${lesson.file}.md chưa tồn tại)`);
    } else {
      parsedLessons.push(parsed);
    }
  }

  const availableSet = new Set(parsedLessons.map((d) => d.lesson.id));

  // Build data structures
  const curriculumData = {
    parts: curriculum.parts,
    lessons: curriculum.lessons.map((l) => ({
      ...l,
      href: lessonHref(l),
      partTitle: partOf(l)?.title ?? "",
      available: availableSet.has(l.id)
    }))
  };

  const skillMappingData = skills.map((sk) => {
    const total = (sk.lessons || []).length;
    const avail = (sk.lessons || []).filter((id) => availableSet.has(id)).length;
    return {
      ...sk,
      availableLessons: avail,
      totalLessons: total,
      coverage: total > 0 && avail === total ? "full" : avail > 0 ? "partial" : "none"
    };
  });

  const interviewQuestionsData = [];
  const productionCasesData = [];
  const searchItems = [];

  // 1. Lessons + Vocab + Questions + Cases
  for (const d of parsedLessons) {
    const { lesson } = d;
    const href = lessonHref(lesson);
    const part = partOf(lesson);

    searchItems.push({
      k: "lesson",
      t: `${lesson.id} ${lesson.title}`,
      s: `${part.title} • ${lesson.topics}`,
      u: href,
      b: lesson.priority,
      kw: lesson.skills.join(" ")
    });

    const termReg = createIdRegistry();
    for (const v of extractVocabRows(d.sections.vocabulary)) {
      const termId = termReg.slug(`term-${v.term}`);
      searchItems.push({
        k: "term",
        t: v.term,
        s: `${v.vi}${v.meaning ? ` — ${snippet(v.meaning, 80)}` : ""}`,
        u: `${href}#${termId}`,
        b: lesson.id,
        kw: lesson.title
      });
    }

    for (const q of d.questions) {
      const shortSnippet = snippet(q["Ngắn"] ?? "", 110);
      interviewQuestionsData.push({
        id: q.id,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        href: `${href}#${q.id}`,
        title: q.title,
        type: q.type || "fundamental",
        difficulty: q.difficulty || lesson.difficulty,
        priority: q.priority || lesson.priority,
        skills: q.skills || lesson.skills,
        project: q.project || "-",
        shortHtml: renderMarkdown(q["Ngắn"] ?? ""),
        deepHtml: renderMarkdown(q["Sâu"] ?? "")
      });

      searchItems.push({
        k: "question",
        t: q.title,
        s: `${lesson.id} • ${shortSnippet}`,
        u: `${href}#${q.id}`,
        b: q.priority || lesson.priority,
        kw: `${(q.skills || []).join(" ")} ${q.project || ""}`
      });
    }

    for (const c of d.cases) {
      const f = c.fields || {};
      productionCasesData.push({
        id: c.id,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        href: `${href}#${c.id}`,
        title: c.title,
        group: c.group || "architecture",
        tech: c.tech || lesson.skills,
        priority: c.priority || lesson.priority,
        project: c.project || "-",
        scenario: snippet(f.Scenario, 240),
        symptom: snippet(f.Symptom, 200),
        rootCause: snippet(f["Root Cause"], 220),
        solution: snippet(f.Solution, 220),
        interviewAnswer: snippet(f["Interview Answer"], 260)
      });

      searchItems.push({
        k: "case",
        t: c.title,
        s: `${lesson.id} • ${snippet(f["Root Cause"] || f.Scenario, 100)}`,
        u: `${href}#${c.id}`,
        b: c.group || c.priority || "case",
        kw: `${(c.tech || []).join(" ")} ${c.project || ""}`
      });
    }
  }

  // 2. Skills into search index
  for (const sk of skills) {
    searchItems.push({
      k: "skill",
      t: sk.name,
      s: `${sk.category} • ${snippet(sk.evidence, 90)}`,
      u: `cv-skill-mapping.html?skill=${encodeURIComponent(sk.id)}`,
      b: sk.priority,
      kw: `${sk.id} ${(sk.projects || []).join(" ")}`
    });
  }

  // 3. Projects into search index
  const projectLinks = {
    "smart-hub": "11.1",
    pim: "11.2",
    "smart-exchange": "11.3",
    "dna-explorer": "11.4",
    attainia: "11.5",
    kardsys: "11.5",
    "engineering-productivity": "10.2"
  };
  for (const [pid, lid] of Object.entries(projectLinks)) {
    const lesson = curriculum.lessons.find((l) => l.id === lid);
    const url = lesson && availableSet.has(lid)
      ? lessonHref(lesson)
      : `cv-skill-mapping.html?project=${encodeURIComponent(pid)}`;
    searchItems.push({
      k: "project",
      t: PROJECT_LABELS[pid] || pid,
      s: `Dự án CV${lesson ? ` • Bài ${lesson.id}: ${lesson.title}` : ""}`,
      u: url,
      b: "Dự án",
      kw: pid
    });
  }

  // Write assets/data/*.js
  const dataDir = join(opts.outDir, "assets", "data");
  writeOut(join(dataDir, "curriculum.js"), serializeDataJs("curriculum", curriculumData));
  writeOut(join(dataDir, "skill-mapping.js"), serializeDataJs("skillMapping", skillMappingData));
  writeOut(join(dataDir, "search-index.js"), serializeDataJs("searchIndex", searchItems));
  writeOut(join(dataDir, "interview-questions.js"), serializeDataJs("interviewQuestions", interviewQuestionsData));
  writeOut(join(dataDir, "production-cases.js"), serializeDataJs("productionCases", productionCasesData));

  // Render lesson HTML files
  for (let idx = 0; idx < parsedLessons.length; idx++) {
    const d = parsedLessons[idx];
    const lessonIdx = curriculum.lessons.findIndex((l) => l.id === d.lesson.id);
    const prevLesson = lessonIdx > 0 ? curriculum.lessons[lessonIdx - 1] : null;
    const nextLesson = lessonIdx < curriculum.lessons.length - 1 ? curriculum.lessons[lessonIdx + 1] : null;
    const html = renderLessonPage({
      lesson: d.lesson,
      parsed: d,
      part: partOf(d.lesson),
      prevLesson,
      nextLesson,
      availableSet,
      curriculum,
      skillsMap
    });
    writeOut(join(opts.outDir, lessonHref(d.lesson)), html);
  }

  // Render 7 overview/bank HTML pages
  const stats = {
    availableLessons: parsedLessons.length,
    totalLessons: curriculum.lessons.length,
    totalQuestions: interviewQuestionsData.length,
    totalCases: productionCasesData.length,
    totalSkills: skills.length
  };

  writeOut(join(opts.outDir, "index.html"), renderIndexPage({ curriculum, availableSet, stats }));
  writeOut(join(opts.outDir, "cv-skill-mapping.html"), renderCvMappingPage({ curriculum, availableSet, skills }));
  writeOut(
    join(opts.outDir, "interview-questions.html"),
    renderQuestionsBankPage({ curriculum, availableSet, skills, totalQuestions: interviewQuestionsData.length })
  );
  writeOut(
    join(opts.outDir, "production-cases.html"),
    renderCasesBankPage({ curriculum, availableSet, skills, totalCases: productionCasesData.length })
  );

  const quickReviewMd = readOptionalPage(opts.pagesDir, "quick-review.md");
  const projectInterviewMd = readOptionalPage(opts.pagesDir, "project-interview.md");
  writeOut(
    join(opts.outDir, "quick-review.html"),
    renderQuickReviewPage({ curriculum, availableSet, parsedLessons, pageMd: quickReviewMd })
  );
  writeOut(
    join(opts.outDir, "project-interview.html"),
    renderProjectInterviewPage({ curriculum, availableSet, pageMd: projectInterviewMd })
  );

  writeOut(
    join(opts.outDir, "agent-skills.html"),
    renderAgentSkillsPage({ curriculum, availableSet, pageMd: readOptionalPage(opts.pagesDir, "agent-skills.md") })
  );

  console.log(
    `✓ Build xong: ${parsedLessons.length}/${curriculum.lessons.length} bài | ` +
    `${interviewQuestionsData.length} câu hỏi | ${productionCasesData.length} cases | ` +
    `${searchItems.length} mục search | bỏ qua ${missingLessons.length} bài chưa viết`
  );
}

main();
