// HTML templates for lesson pages and all 6 overview/bank pages.
// Ensures Vietnamese UI, no external asset URLs, unique IDs, and offline file:// compatibility.

import { escapeHtml } from "./highlight.mjs";
import { createIdRegistry, renderMarkdown } from "./markdown.mjs";
import { CASE_FIELDS, EN_FIELDS, lessonHref, splitHeadings } from "./parse.mjs";

export const PROJECT_LABELS = {
  "-": "Chung (không gắn dự án)",
  "smart-hub": "Smart Hub",
  pim: "PIM",
  "smart-exchange": "Smart Exchange",
  "dna-explorer": "DNA Explorer",
  attainia: "Attainia",
  kardsys: "Kardsys",
  "engineering-productivity": "Engineering Productivity"
};

export const QUESTION_TYPE_LABELS = {
  fundamental: "Cơ bản",
  mechanism: "Cơ chế",
  practical: "Thực hành",
  production: "Production",
  "follow-up": "Follow-up"
};

export const DIFFICULTY_LABELS = {
  junior: "Junior",
  middle: "Middle",
  senior: "Senior"
};

function formatDuration(totalMinutes) {
  const mins = Number(totalMinutes) || 0;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h} giờ ${m} phút`;
}

function priorityBadge(priority) {
  const p = String(priority || "P2").toUpperCase();
  const cls = p === "P0" ? "badge-p0" : p === "P1" ? "badge-p1" : "badge-p2";
  return `<span class="badge ${cls}">${escapeHtml(p)}</span>`;
}

function buildSidebarHtml({ curriculum, availableSet, relRoot, activeLessonId, activePage }) {
  const currentLesson = curriculum.lessons.find((l) => l.id === activeLessonId);
  const openPartId = currentLesson ? currentLesson.part : 1;

  const quickNav = [
    { href: "index.html", key: "home", label: "Tổng quan lộ trình" },
    { href: "quick-review.html", key: "quick-review", label: "Ôn nhanh cấp tốc" },
    { href: "interview-questions.html", key: "questions", label: "Ngân hàng câu hỏi" },
    { href: "production-cases.html", key: "cases", label: "Production Cases" },
    { href: "cv-skill-mapping.html", key: "cv-mapping", label: "Đối chiếu kỹ năng CV" },
    { href: "project-interview.html", key: "project-interview", label: "Phỏng vấn dự án" },
    { href: "agent-skills.html", key: "agent-skills", label: "Agent Skills" }
  ];

  const quickHtml = quickNav
    .map((item) => {
      const cur = activePage === item.key ? ' aria-current="page"' : "";
      const cls = activePage === item.key ? "nav-page is-current" : "nav-page";
      return `<a href="${relRoot}${item.href}" class="${cls}"${cur}>${escapeHtml(item.label)}</a>`;
    })
    .join("");

  const partsHtml = curriculum.parts
    .map((part) => {
      const partLessons = curriculum.lessons.filter((l) => l.part === part.id);
      const isOpen = part.id === openPartId ? " open" : "";
      const itemsHtml = partLessons
        .map((lesson) => {
          const isCurrent = lesson.id === activeLessonId;
          const avail = availableSet.has(lesson.id);
          const status = `<span class="nav-status" data-lesson-status="${escapeHtml(lesson.id)}" aria-hidden="true"></span>`;
          if (avail) {
            return (
              `<a href="${relRoot}${lessonHref(lesson)}" class="nav-lesson${isCurrent ? " is-current" : ""}"` +
              ` data-lesson-link="${escapeHtml(lesson.id)}"${isCurrent ? ' aria-current="page"' : ""}>` +
              status +
              `<span class="nav-lesson-id">${escapeHtml(lesson.id)}</span>` +
              `<span class="nav-lesson-title">${escapeHtml(lesson.title)}</span>` +
              priorityBadge(lesson.priority) +
              `</a>`
            );
          }
          return (
            `<span class="nav-lesson is-missing" title="Bài học chưa có nội dung">` +
            `<span class="nav-status" aria-hidden="true"></span>` +
            `<span class="nav-lesson-id">${escapeHtml(lesson.id)}</span>` +
            `<span class="nav-lesson-title">${escapeHtml(lesson.title)}</span>` +
            priorityBadge(lesson.priority) +
            `</span>`
          );
        })
        .join("");

      return (
        `<details class="nav-part" data-part-id="${part.id}"${isOpen}>` +
        `<summary class="nav-part-summary">` +
        `<span class="nav-part-num">Phần ${part.id}</span>` +
        `<span class="nav-part-title">${escapeHtml(part.title)}</span>` +
        `<span class="nav-part-count" data-part-count="${part.id}">0/${partLessons.length}</span>` +
        `</summary>` +
        `<div class="nav-part-list">${itemsHtml}</div>` +
        `</details>`
      );
    })
    .join("");

  return (
    `<aside class="sidebar" id="sidebar" aria-label="Mục lục giáo trình">` +
    `<div class="sidebar-mobile-head">` +
    `<span class="sidebar-mobile-title">Mục lục giáo trình</span>` +
    `<button type="button" class="btn-icon" id="sidebar-close" aria-label="Đóng mục lục">✕</button>` +
    `</div>` +
    `<nav class="sidebar-quick" aria-label="Trang chính">${quickHtml}</nav>` +
    `<div class="sidebar-parts">${partsHtml}</div>` +
    `</aside>`
  );
}

function buildTocHtml(tocItems, title = "Trong trang này") {
  if (!tocItems || !tocItems.length) return { aside: "", mobile: "" };
  const list = tocItems
    .map((item) => {
      const cls = item.level && item.level > 2 ? "toc-link toc-sub" : "toc-link";
      return `<li><a href="#${escapeHtml(item.id)}" class="${cls}" data-toc-link="${escapeHtml(item.id)}">${escapeHtml(item.label)}</a></li>`;
    })
    .join("");

  const aside =
    `<aside class="toc" aria-label="${escapeHtml(title)}">` +
    `<div class="toc-inner">` +
    `<div class="toc-title">${escapeHtml(title)}</div>` +
    `<ul class="toc-list">${list}</ul>` +
    `</div>` +
    `</aside>`;

  const mobile =
    `<details class="toc-mobile">` +
    `<summary>${escapeHtml(title)}</summary>` +
    `<ul class="toc-list">${list}</ul>` +
    `</details>`;

  return { aside, mobile };
}

export function renderLayout({
  title,
  pageType,
  lessonId = "",
  relRoot = "",
  curriculum,
  availableSet,
  tocItems = [],
  tocTitle = "Mục lục bài học",
  extraDataScripts = [],
  extraBodyScripts = [],
  contentHtml
}) {
  const sidebarHtml = buildSidebarHtml({
    curriculum,
    availableSet,
    relRoot,
    activeLessonId: lessonId,
    activePage: pageType
  });

  const { aside: tocAsideHtml, mobile: tocMobileHtml } = buildTocHtml(tocItems, tocTitle);
  const hasToc = tocItems.length > 0;

  const headerLinks = [
    { href: "index.html", key: "home", label: "Tổng quan" },
    { href: "quick-review.html", key: "quick-review", label: "Ôn nhanh" },
    { href: "interview-questions.html", key: "questions", label: "Câu hỏi" },
    { href: "production-cases.html", key: "cases", label: "Cases" },
    { href: "cv-skill-mapping.html", key: "cv-mapping", label: "CV Mapping" },
    { href: "project-interview.html", key: "project-interview", label: "Dự án" },
    { href: "agent-skills.html", key: "agent-skills", label: "Skills" }
  ]
    .map((l) => {
      const isCur = pageType === l.key;
      return `<a href="${relRoot}${l.href}" class="header-link${isCur ? " is-current" : ""}"${isCur ? ' aria-current="page"' : ""}>${escapeHtml(l.label)}</a>`;
    })
    .join("");

  const dataScripts = [
    `${relRoot}assets/data/curriculum.js`,
    `${relRoot}assets/data/search-index.js`,
    ...extraDataScripts.map((s) => `${relRoot}${s}`)
  ]
    .map((src) => `<script defer src="${escapeHtml(src)}"></script>`)
    .join("\n  ");

  const jsScripts = [
    `${relRoot}assets/js/theme.js`,
    `${relRoot}assets/js/progress.js`,
    `${relRoot}assets/js/navigation.js`,
    `${relRoot}assets/js/search.js`,
    `${relRoot}assets/js/app.js`,
    ...extraBodyScripts.map((s) => `${relRoot}${s}`)
  ]
    .map((src) => `<script defer src="${escapeHtml(src)}"></script>`)
    .join("\n  ");

  // Pre-paint theme initializer to avoid FOUC; works offline and when storage is restricted.
  const inlineThemeScript = `<script>(function(){try{var raw=localStorage.getItem("fil.v1");var pref="auto";if(raw){var parsed=JSON.parse(raw);if(parsed&&(parsed.theme==="light"||parsed.theme==="dark"||parsed.theme==="auto"))pref=parsed.theme;}var dark=pref==="dark"||(pref==="auto"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",dark?"dark":"light");document.documentElement.setAttribute("data-theme-pref",pref);}catch(e){var d=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.setAttribute("data-theme",d?"dark":"light");document.documentElement.setAttribute("data-theme-pref","auto");}})();</script>`;

  const bodyAttrs = `data-page="${escapeHtml(pageType)}"${lessonId ? ` data-lesson="${escapeHtml(lessonId)}"` : ""} class="${hasToc ? "has-toc" : "no-toc"}"`;

  return `<!DOCTYPE html>
<html lang="vi" data-root="${escapeHtml(relRoot)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} — Full Stack Interview Learning</title>
  ${inlineThemeScript}
  <link rel="stylesheet" href="${relRoot}assets/css/tokens.css">
  <link rel="stylesheet" href="${relRoot}assets/css/layout.css">
  <link rel="stylesheet" href="${relRoot}assets/css/components.css">
  <link rel="stylesheet" href="${relRoot}assets/css/syntax.css">
  <link rel="stylesheet" href="${relRoot}assets/css/responsive.css">
</head>
<body ${bodyAttrs}>
  <a class="skip-link" href="#main-content">Chuyển tới nội dung chính</a>

  <header class="site-header">
    <div class="header-left">
      <button type="button" class="btn-icon sidebar-toggle" id="sidebar-open" aria-label="Mở mục lục" aria-expanded="false" aria-controls="sidebar">☰</button>
      <a href="${relRoot}index.html" class="brand">
        <span class="brand-mark" aria-hidden="true">FS</span>
        <span class="brand-name">Full Stack Interview</span>
      </a>
    </div>
    <nav class="header-nav" aria-label="Điều hướng chính">
      ${headerLinks}
    </nav>
    <div class="header-actions">
      <button type="button" class="search-trigger" id="search-open" aria-label="Tìm kiếm toàn trang (Ctrl+K hoặc /)">
        <span class="search-trigger-text">Tìm kiếm</span>
        <kbd class="kbd">Ctrl+K</kbd>
      </button>
      <span class="header-progress" id="header-progress" title="Tiến độ hoàn thành">0/${curriculum.lessons.length}</span>
      <button type="button" class="btn-icon theme-toggle" id="theme-toggle" aria-label="Đổi giao diện sáng/tối" title="Đổi giao diện (Tự động / Sáng / Tối)">◐</button>
    </div>
  </header>

  <div class="storage-notice" id="storage-notice" role="status" hidden></div>

  <div class="app-shell">
    ${sidebarHtml}
    <div class="sidebar-backdrop" id="sidebar-backdrop" hidden></div>

    <div class="content-wrap">
      <main id="main-content" class="main-content" tabindex="-1">
        ${tocMobileHtml}
        ${contentHtml}
      </main>
      ${tocAsideHtml}
    </div>
  </div>

  <footer class="site-footer">
    <div class="footer-inner">
      <span>Tài liệu ôn phỏng vấn Middle Full Stack — hoạt động hoàn toàn offline.</span>
      <span>Phím tắt: <kbd class="kbd">Ctrl+K</kbd> hoặc <kbd class="kbd">/</kbd> để tìm kiếm.</span>
    </div>
  </footer>

  <div class="search-modal" id="search-modal" role="dialog" aria-modal="true" aria-labelledby="search-modal-title" hidden>
    <div class="search-dialog">
      <div class="search-head">
        <label for="search-input" id="search-modal-title" class="sr-only">Tìm kiếm bài học, câu hỏi, case, kỹ năng, dự án, thuật ngữ</label>
        <input type="search" id="search-input" class="search-input" placeholder="Tìm bài học, câu hỏi, case, skill, dự án, thuật ngữ (hỗ trợ không dấu)..." autocomplete="off">
        <button type="button" class="btn btn-sm btn-ghost" id="search-close" aria-label="Đóng tìm kiếm">Esc</button>
      </div>
      <div class="search-meta" id="search-meta">Nhập từ khóa để tìm kiếm...</div>
      <div class="search-results" id="search-results" role="listbox" aria-label="Kết quả tìm kiếm"></div>
      <div class="search-foot">
        <span><kbd class="kbd">↑</kbd> <kbd class="kbd">↓</kbd> chọn</span>
        <span><kbd class="kbd">Enter</kbd> mở</span>
        <span><kbd class="kbd">Esc</kbd> đóng</span>
      </div>
    </div>
  </div>

  <div class="toast-region" id="toast-region" aria-live="polite"></div>

  ${dataScripts}
  ${jsScripts}
</body>
</html>
`;
}

export function renderLessonPage({
  lesson,
  parsed,
  part,
  prevLesson,
  nextLesson,
  availableSet,
  curriculum,
  skillsMap
}) {
  const relRoot = "../../";
  const reservedIds = [
    "overview",
    "vocabulary",
    "fundamentals",
    "internals",
    "workflow",
    "code",
    "comparison",
    "questions",
    "cases",
    "cv-mapping",
    "english",
    "quick-review",
    "progress",
    ...parsed.questions.map((q) => q.id),
    ...parsed.cases.map((c) => c.id),
    ...parsed.english.map((e) => e.id)
  ];
  const reg = createIdRegistry(reservedIds);

  const skillChips = lesson.skills
    .map((id) => {
      const sk = skillsMap.get(id);
      const label = sk ? sk.name : id;
      return `<a href="${relRoot}cv-skill-mapping.html?skill=${encodeURIComponent(id)}" class="chip chip-link">${escapeHtml(label)}</a>`;
    })
    .join("");

  const prereqHtml = lesson.prereq.length
    ? lesson.prereq
        .map((pid) => {
          const pl = curriculum.lessons.find((l) => l.id === pid);
          if (!pl) return `<span class="chip">${escapeHtml(pid)}</span>`;
          if (availableSet.has(pid)) {
            return `<a href="${relRoot}${lessonHref(pl)}" class="chip chip-link">${escapeHtml(pl.id)} ${escapeHtml(pl.title)}</a>`;
          }
          return `<span class="chip is-muted">${escapeHtml(pl.id)} ${escapeHtml(pl.title)}</span>`;
        })
        .join("")
    : `<span class="muted">Không có bài tiên quyết</span>`;

  const objectivesHtml = renderMarkdown(parsed.sections.objectives ?? "", { idRegistry: reg });
  const summaryHtml = renderMarkdown(parsed.summary ?? "", { idRegistry: reg });

  const overviewSection = `
    <section id="overview" class="lesson-section lesson-overview">
      <nav class="breadcrumb" aria-label="Đường dẫn">
        <a href="${relRoot}index.html">Trang chủ</a>
        <span aria-hidden="true">/</span>
        <span>Phần ${part.id}: ${escapeHtml(part.title)}</span>
        <span aria-hidden="true">/</span>
        <span>Bài ${escapeHtml(lesson.id)}</span>
      </nav>
      <div class="lesson-meta-row">
        <span class="badge badge-code">Bài ${escapeHtml(lesson.id)}</span>
        ${priorityBadge(lesson.priority)}
        <span class="badge badge-neutral">${escapeHtml(DIFFICULTY_LABELS[lesson.difficulty] || lesson.difficulty)}</span>
        <span class="badge badge-neutral">${lesson.minutes} phút</span>
        <button type="button" class="btn btn-sm btn-outline lesson-done-btn" data-toggle-done="${escapeHtml(lesson.id)}" aria-pressed="false">Đánh dấu hoàn thành</button>
      </div>
      <h1>${escapeHtml(lesson.title)}</h1>
      <div class="lesson-summary">${summaryHtml}</div>
      <div class="overview-grid">
        <div class="card">
          <h2>Mục tiêu bài học</h2>
          ${objectivesHtml || '<p class="muted">Chưa có mục tiêu.</p>'}
        </div>
        <div class="card">
          <h2>Thông tin CV &amp; Tiên quyết</h2>
          <div class="meta-block">
            <div class="meta-label">Skill liên quan trong CV</div>
            <div class="chip-list">${skillChips}</div>
          </div>
          <div class="meta-block">
            <div class="meta-label">Kiến thức tiên quyết</div>
            <div class="chip-list">${prereqHtml}</div>
          </div>
        </div>
      </div>
    </section>`;

  const vocabSection = `
    <section id="vocabulary" class="lesson-section">
      <h2>1. Thuật ngữ chuyên ngành</h2>
      ${renderMarkdown(parsed.sections.vocabulary ?? "", { idRegistry: reg, rowIdPrefix: "term" })}
    </section>`;

  const fundamentalsSection = `
    <section id="fundamentals" class="lesson-section">
      <h2>2. Kiến thức nền tảng</h2>
      ${renderMarkdown(parsed.sections.fundamentals ?? "", { idRegistry: reg })}
    </section>`;

  const internalsSection = `
    <section id="internals" class="lesson-section">
      <h2>3. Cơ chế bên trong</h2>
      ${renderMarkdown(parsed.sections.internals ?? "", { idRegistry: reg })}
    </section>`;

  const simsHtml = (lesson.sims || [])
    .map((simId) => `<div class="sim" data-sim="${escapeHtml(simId)}"></div>`)
    .join("\n");

  const workflowSection = `
    <section id="workflow" class="lesson-section">
      <h2>4. Sơ đồ luồng &amp; Mô phỏng tương tác</h2>
      ${renderMarkdown(parsed.sections.workflow ?? "", { idRegistry: reg })}
      ${simsHtml ? `<div class="sim-stack">${simsHtml}</div>` : ""}
    </section>`;

  const codeSection = `
    <section id="code" class="lesson-section">
      <h2>5. Ví dụ code</h2>
      ${renderMarkdown(parsed.sections.code ?? "", { idRegistry: reg })}
    </section>`;

  const comparisonSection = `
    <section id="comparison" class="lesson-section">
      <h2>6. Bảng so sánh</h2>
      ${renderMarkdown(parsed.sections.comparison ?? "", { idRegistry: reg })}
    </section>`;

  const questionsHtml = parsed.questions
    .map((q, idx) => {
      const skillTags = (q.skills || [])
        .map((s) => `<span class="chip chip-sm">${escapeHtml(s)}</span>`)
        .join("");
      const projTag = q.project && q.project !== "-" ? `<span class="badge badge-project">${escapeHtml(PROJECT_LABELS[q.project] || q.project)}</span>` : "";
      const shortHtml = renderMarkdown(q["Ngắn"] ?? "", { idRegistry: reg });
      const deepHtml = renderMarkdown(q["Sâu"] ?? "", { idRegistry: reg });
      return `
        <details id="${escapeHtml(q.id)}" class="qa">
          <summary class="qa-summary">
            <span class="qa-num">Q${idx + 1}</span>
            <span class="qa-title">${escapeHtml(q.title)}</span>
            <span class="qa-badges">
              ${q.priority ? priorityBadge(q.priority) : ""}
              ${q.type ? `<span class="badge badge-neutral">${escapeHtml(QUESTION_TYPE_LABELS[q.type] || q.type)}</span>` : ""}
              ${q.difficulty ? `<span class="badge badge-neutral">${escapeHtml(DIFFICULTY_LABELS[q.difficulty] || q.difficulty)}</span>` : ""}
              ${projTag}
            </span>
          </summary>
          <div class="qa-body">
            ${skillTags ? `<div class="chip-list qa-skills">${skillTags}</div>` : ""}
            <div class="qa-answer-short">
              <div class="qa-label">Trả lời ngắn (20–30 giây)</div>
              ${shortHtml}
            </div>
            <div class="qa-answer-deep">
              <div class="qa-label">Giải thích sâu &amp; Follow-up</div>
              ${deepHtml}
            </div>
          </div>
        </details>`;
    })
    .join("\n");

  const questionsSection = `
    <section id="questions" class="lesson-section">
      <div class="section-head">
        <h2>7. Câu hỏi phỏng vấn (${parsed.questions.length})</h2>
        <button type="button" class="btn btn-sm btn-ghost" data-toggle-all-qa="#questions">Mở tất cả đáp án</button>
      </div>
      <div class="qa-list">${questionsHtml}</div>
    </section>`;

  const casesHtml = parsed.cases
    .map((c, idx) => {
      const techTags = (c.tech || []).map((t) => `<span class="chip chip-sm">${escapeHtml(t)}</span>`).join("");
      const projTag = c.project && c.project !== "-" ? `<span class="badge badge-project">${escapeHtml(PROJECT_LABELS[c.project] || c.project)}</span>` : "";
      const fieldBlocks = [];
      let i = 0;
      while (i < CASE_FIELDS.length) {
        const f = CASE_FIELDS[i];
        if (f === "Code Before" && CASE_FIELDS[i + 1] === "Code After") {
          const beforeHtml = renderMarkdown(c.fields["Code Before"] ?? "", { idRegistry: reg });
          const afterHtml = renderMarkdown(c.fields["Code After"] ?? "", { idRegistry: reg });
          fieldBlocks.push(
            `<div class="case-code-diff">` +
            `<div class="case-field case-before"><h4>Code Before (Lỗi)</h4>${beforeHtml}</div>` +
            `<div class="case-field case-after"><h4>Code After (Sửa)</h4>${afterHtml}</div>` +
            `</div>`
          );
          i += 2;
          continue;
        }
        const val = c.fields[f] ?? "";
        fieldBlocks.push(
          `<div class="case-field${f === "Interview Answer" ? " case-interview-answer" : ""}">` +
          `<h4>${escapeHtml(f)}</h4>` +
          `${renderMarkdown(val, { idRegistry: reg })}` +
          `</div>`
        );
        i += 1;
      }

      return `
        <article id="${escapeHtml(c.id)}" class="case card">
          <div class="case-head">
            <h3>Case ${idx + 1}: ${escapeHtml(c.title)}</h3>
            <div class="case-badges">
              ${c.priority ? priorityBadge(c.priority) : ""}
              ${c.group ? `<span class="badge badge-neutral">${escapeHtml(c.group)}</span>` : ""}
              ${projTag}
              ${techTags}
            </div>
          </div>
          <div class="case-body">${fieldBlocks.join("\n")}</div>
        </article>`;
    })
    .join("\n");

  const casesSection = `
    <section id="cases" class="lesson-section">
      <h2>8. Production Cases (${parsed.cases.length})</h2>
      <div class="case-list">${casesHtml}</div>
    </section>`;

  const cvMappingSection = `
    <section id="cv-mapping" class="lesson-section">
      <h2>9. Liên hệ CV</h2>
      ${renderMarkdown(parsed.sections["cv-mapping"] ?? "", { idRegistry: reg })}
    </section>`;

  const englishHtml = parsed.english
    .map((en, idx) => {
      const blocks = EN_FIELDS.map((field) => {
        const val = en[field] ?? "";
        if (!val) return "";
        return `<div class="en-field"><strong>${escapeHtml(field)}:</strong> ${renderMarkdown(val, { idRegistry: reg })}</div>`;
      }).join("");
      return `
        <details id="${escapeHtml(en.id)}" class="en-item">
          <summary class="en-summary">
            <span class="en-num">EN ${idx + 1}</span>
            <span class="en-title">${escapeHtml(en.title)}</span>
          </summary>
          <div class="en-body">${blocks}</div>
        </details>`;
    })
    .join("\n");

  const englishSection = `
    <section id="english" class="lesson-section">
      <div class="section-head">
        <h2>10. Phỏng vấn tiếng Anh (${parsed.english.length})</h2>
        <button type="button" class="btn btn-sm btn-ghost" data-toggle-all-qa="#english">Mở tất cả</button>
      </div>
      <div class="en-list">${englishHtml}</div>
    </section>`;

  const quickReviewSection = `
    <section id="quick-review" class="lesson-section">
      <h2>11. Ôn nhanh (Quick Review)</h2>
      ${renderMarkdown(parsed.sections["quick-review"] ?? "", { idRegistry: reg })}
    </section>`;

  const navLink = (target, dirLabel) => {
    if (!target) return `<span class="pager-card is-disabled"><span class="pager-dir">${dirLabel}</span><span class="pager-title">Không có</span></span>`;
    if (availableSet.has(target.id)) {
      return (
        `<a href="${relRoot}${lessonHref(target)}" class="pager-card">` +
        `<span class="pager-dir">${dirLabel}</span>` +
        `<span class="pager-title">${escapeHtml(target.id)} — ${escapeHtml(target.title)}</span>` +
        `</a>`
      );
    }
    return (
      `<span class="pager-card is-disabled" title="Bài học chưa có nội dung">` +
      `<span class="pager-dir">${dirLabel} (chưa sẵn sàng)</span>` +
      `<span class="pager-title">${escapeHtml(target.id)} — ${escapeHtml(target.title)}</span>` +
      `</span>`
    );
  };

  const progressSection = `
    <section id="progress" class="lesson-section lesson-progress-section">
      <h2>12. Tiến độ &amp; Điều hướng</h2>
      <div class="card progress-card">
        <div class="progress-card-top">
          <div>
            <strong>Trạng thái bài ${escapeHtml(lesson.id)}:</strong>
            <span id="lesson-status-text">Chưa hoàn thành</span>
          </div>
          <button type="button" class="btn btn-primary lesson-done-btn" data-toggle-done="${escapeHtml(lesson.id)}" aria-pressed="false">Đánh dấu hoàn thành</button>
        </div>
        <div class="progress-bars">
          <div class="progress-row">
            <div class="progress-label">
              <span>Tiến độ Phần ${part.id}: ${escapeHtml(part.title)}</span>
              <span data-part-progress-text="${part.id}">0/0</span>
            </div>
            <div class="progress-track"><div class="progress-fill" data-part-progress-bar="${part.id}" style="width:0%"></div></div>
          </div>
          <div class="progress-row">
            <div class="progress-label">
              <span>Tổng tiến độ toàn khóa</span>
              <span data-total-progress-text>0/${curriculum.lessons.length}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" data-total-progress-bar style="width:0%"></div></div>
          </div>
        </div>
      </div>
      <div class="pager-grid">
        ${navLink(prevLesson, "← Bài trước")}
        <a href="${relRoot}index.html" class="pager-card pager-home">
          <span class="pager-dir">Mục lục</span>
          <span class="pager-title">Về trang chủ</span>
        </a>
        ${navLink(nextLesson, "Bài tiếp theo →")}
      </div>
    </section>`;

  const tocItems = [
    { id: "overview", label: "0. Tổng quan & Mục tiêu" },
    { id: "vocabulary", label: "1. Thuật ngữ" },
    { id: "fundamentals", label: "2. Nền tảng" },
    { id: "internals", label: "3. Cơ chế bên trong" },
    { id: "workflow", label: "4. Sơ đồ & Simulator" },
    { id: "code", label: "5. Ví dụ code" },
    { id: "comparison", label: "6. So sánh" },
    { id: "questions", label: `7. Câu hỏi (${parsed.questions.length})` },
    { id: "cases", label: `8. Production Cases (${parsed.cases.length})` },
    { id: "cv-mapping", label: "9. Liên hệ CV" },
    { id: "english", label: `10. Tiếng Anh (${parsed.english.length})` },
    { id: "quick-review", label: "11. Ôn nhanh" },
    { id: "progress", label: "12. Tiến độ & Điều hướng" }
  ];

  const extraBodyScripts = lesson.sims.length
    ? ["assets/js/simulators.js", ...lesson.sims.map((id) => `assets/js/simulators/${id}.js`)]
    : [];

  return renderLayout({
    title: `${lesson.id} ${lesson.title}`,
    pageType: "lesson",
    lessonId: lesson.id,
    relRoot,
    curriculum,
    availableSet,
    tocItems,
    tocTitle: "Nội dung bài học",
    extraBodyScripts,
    contentHtml: [
      overviewSection,
      vocabSection,
      fundamentalsSection,
      internalsSection,
      workflowSection,
      codeSection,
      comparisonSection,
      questionsSection,
      casesSection,
      cvMappingSection,
      englishSection,
      quickReviewSection,
      progressSection
    ].join("\n")
  });
}

export function renderIndexPage({ curriculum, availableSet, stats }) {
  const totalLessons = curriculum.lessons.length;
  const totalMinutes = curriculum.lessons.reduce((s, l) => s + (l.minutes || 0), 0);
  const p0Lessons = curriculum.lessons.filter((l) => l.priority === "P0");

  const p0Html = p0Lessons
    .map((l) => {
      const avail = availableSet.has(l.id);
      const inner =
        `<span class="lesson-row-id">${escapeHtml(l.id)}</span>` +
        `<span class="lesson-row-title">${escapeHtml(l.title)}</span>` +
        `<span class="lesson-row-meta">${l.minutes} phút</span>` +
        `<span class="lesson-row-status" data-lesson-badge="${escapeHtml(l.id)}">Chưa học</span>`;
      if (avail) {
        return `<a href="${lessonHref(l)}" class="lesson-row" data-lesson-link="${escapeHtml(l.id)}">${inner}</a>`;
      }
      return `<span class="lesson-row is-missing" title="Bài học đang được biên soạn">${inner}</span>`;
    })
    .join("");

  const partsHtml = curriculum.parts
    .map((part) => {
      const list = curriculum.lessons.filter((l) => l.part === part.id);
      const partMinutes = list.reduce((s, l) => s + (l.minutes || 0), 0);
      const rows = list
        .map((l) => {
          const avail = availableSet.has(l.id);
          const inner =
            `<span class="lesson-row-check" data-lesson-status="${escapeHtml(l.id)}" aria-hidden="true"></span>` +
            `<span class="lesson-row-id">${escapeHtml(l.id)}</span>` +
            `<span class="lesson-row-title">${escapeHtml(l.title)}</span>` +
            `<span class="lesson-row-badges">${priorityBadge(l.priority)} <span class="badge badge-neutral">${escapeHtml(DIFFICULTY_LABELS[l.difficulty] || l.difficulty)}</span> <span class="muted">${l.minutes}p</span></span>`;
          if (avail) {
            return `<a href="${lessonHref(l)}" class="lesson-row" data-lesson-link="${escapeHtml(l.id)}">${inner}</a>`;
          }
          return `<span class="lesson-row is-missing" title="Bài học đang được biên soạn">${inner}</span>`;
        })
        .join("");

      return `
        <section id="part-${part.id}" class="card part-card">
          <div class="part-head">
            <div>
              <h3>Phần ${part.id}: ${escapeHtml(part.title)}</h3>
              <div class="muted">${list.length} bài • ${formatDuration(partMinutes)}</div>
            </div>
            <div class="part-progress-box">
              <span data-part-progress-text="${part.id}">0/${list.length}</span>
              <div class="progress-track"><div class="progress-fill" data-part-progress-bar="${part.id}" style="width:0%"></div></div>
            </div>
          </div>
          <div class="lesson-list">${rows}</div>
        </section>`;
    })
    .join("\n");

  const contentHtml = `
    <section class="hero card">
      <div class="hero-top">
        <div>
          <h1>Giáo trình Ôn Phỏng Vấn Middle Full Stack</h1>
          <p class="hero-sub">Hệ thống học offline 11 phần, ${totalLessons} bài chuyên sâu theo sát kinh nghiệm CV và tình huống production thực tế.</p>
        </div>
        <div class="hero-cta">
          <a href="#" id="continue-btn" class="btn btn-primary">Tiếp tục học</a>
          <a href="quick-review.html" class="btn btn-outline">Ôn nhanh cấp tốc</a>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-box">
          <div class="stat-val">${stats.availableLessons}/${totalLessons}</div>
          <div class="stat-label">Bài học sẵn sàng</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${curriculum.parts.length}</div>
          <div class="stat-label">Chuyên đề (Phần)</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${formatDuration(totalMinutes)}</div>
          <div class="stat-label">Tổng thời lượng ước tính</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${stats.totalQuestions}</div>
          <div class="stat-label">Câu hỏi phỏng vấn</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${stats.totalCases}</div>
          <div class="stat-label">Production Cases</div>
        </div>
      </div>

      <div class="progress-overall">
        <div class="progress-label">
          <strong>Tiến độ hoàn thành tổng thể</strong>
          <span data-total-progress-text>0/${totalLessons} bài (0%)</span>
        </div>
        <div class="progress-track progress-track-lg"><div class="progress-fill" data-total-progress-bar style="width:0%"></div></div>
        <div class="progress-actions">
          <button type="button" class="btn btn-sm btn-ghost" id="btn-export-progress">Xuất JSON</button>
          <label class="btn btn-sm btn-ghost file-btn">
            Nhập JSON
            <input type="file" id="input-import-progress" accept="application/json,.json" hidden>
          </label>
          <button type="button" class="btn btn-sm btn-danger-ghost" id="btn-reset-progress">Đặt lại tiến độ</button>
        </div>
      </div>
    </section>

    <section class="home-section">
      <h2>Lối tắt ôn tập</h2>
      <div class="hub-grid">
        <a href="quick-review.html" class="card hub-card"><strong>Ôn nhanh cấp tốc</strong><span>Lộ trình 30p/2h/4h/8h và tổng hợp kiến thức P0.</span></a>
        <a href="interview-questions.html" class="card hub-card"><strong>Ngân hàng câu hỏi</strong><span>Lọc theo kỹ năng, loại câu, độ khó, độ ưu tiên, dự án.</span></a>
        <a href="production-cases.html" class="card hub-card"><strong>Production Cases</strong><span>Sự cố minh họa kèm root cause, code sửa và cách trả lời.</span></a>
        <a href="cv-skill-mapping.html" class="card hub-card"><strong>Đối chiếu CV (${stats.totalSkills} kỹ năng)</strong><span>Mức độ phủ bài học và minh chứng dự án trong CV.</span></a>
        <a href="project-interview.html" class="card hub-card"><strong>Phỏng vấn dự án</strong><span>Tóm tắt dự án, quyết định kiến trúc, STAR và câu hỏi sâu.</span></a>
        <a href="agent-skills.html" class="card hub-card"><strong>Agent Skills</strong><span>Từng skill của AI agent trong repo dùng để làm gì.</span></a>
      </div>
    </section>

    <section class="home-section" id="p0-list">
      <h2>Danh sách ưu tiên P0 (${p0Lessons.length} bài trọng tâm)</h2>
      <div class="card lesson-list">${p0Html}</div>
    </section>

    <section class="home-section" id="curriculum-parts">
      <h2>Toàn bộ 11 phần giáo trình</h2>
      <div class="parts-stack">${partsHtml}</div>
    </section>`;

  return renderLayout({
    title: "Trang chủ",
    pageType: "home",
    relRoot: "",
    curriculum,
    availableSet,
    contentHtml
  });
}

export function renderCvMappingPage({ curriculum, availableSet, skills }) {
  const categories = [...new Set(skills.map((s) => s.category))];
  const levels = [...new Set(skills.map((s) => s.level))];
  const projects = [...new Set(skills.flatMap((s) => s.projects || []))];

  let fullCount = 0;
  let partialCount = 0;
  let noneCount = 0;

  const rowsHtml = skills
    .map((sk) => {
      const totalL = (sk.lessons || []).length;
      const availL = (sk.lessons || []).filter((id) => availableSet.has(id)).length;
      let covStatus = "none";
      let covText = `0/${totalL}`;
      let covClass = "badge-muted";
      if (totalL > 0 && availL === totalL) {
        covStatus = "full";
        covText = `Đủ ${availL}/${totalL}`;
        covClass = "badge-ok";
        fullCount++;
      } else if (availL > 0) {
        covStatus = "partial";
        covText = `${availL}/${totalL}`;
        covClass = "badge-warn";
        partialCount++;
      } else {
        noneCount++;
      }

      const lessonLinks = (sk.lessons || [])
        .map((id) => {
          const l = curriculum.lessons.find((x) => x.id === id);
          if (!l) return `<span class="chip chip-sm">${escapeHtml(id)}</span>`;
          if (availableSet.has(id)) {
            return `<a href="${lessonHref(l)}" class="chip chip-sm chip-link" title="${escapeHtml(l.title)}">${escapeHtml(id)}</a>`;
          }
          return `<span class="chip chip-sm is-muted" title="${escapeHtml(l.title)} (chưa có nội dung)">${escapeHtml(id)}</span>`;
        })
        .join("");

      const projStr = (sk.projects || []).length
        ? sk.projects.map((p) => `<span class="chip chip-sm">${escapeHtml(PROJECT_LABELS[p] || p)}</span>`).join("")
        : `<span class="muted">—</span>`;

      const searchBlob = `${sk.id} ${sk.name} ${sk.category} ${sk.evidence} ${(sk.projects || []).join(" ")}`.toLowerCase();

      return `
        <tr data-skill-row
            data-skill="${escapeHtml(sk.id)}"
            data-category="${escapeHtml(sk.category)}"
            data-level="${escapeHtml(sk.level)}"
            data-priority="${escapeHtml(sk.priority)}"
            data-projects="${escapeHtml((sk.projects || []).join(","))}"
            data-coverage="${covStatus}"
            data-search="${escapeHtml(searchBlob)}">
          <td>
            <div class="skill-name">${escapeHtml(sk.name)}</div>
            <div class="skill-id muted">${escapeHtml(sk.id)}</div>
          </td>
          <td>${escapeHtml(sk.category)}</td>
          <td>
            <div class="badge-row"><span class="badge ${sk.level === "Có minh chứng dự án" ? "badge-ok" : "badge-neutral"}">${escapeHtml(sk.level)}</span></div>
            <div class="evidence-text">${escapeHtml(sk.evidence)}</div>
            <div class="muted">${escapeHtml(sk.cvSection)}</div>
          </td>
          <td><div class="chip-list">${projStr}</div></td>
          <td><div class="chip-list">${lessonLinks}</div></td>
          <td><span class="badge ${covClass}">${covText}</span></td>
          <td>${priorityBadge(sk.priority)}</td>
        </tr>`;
    })
    .join("\n");

  const contentHtml = `
    <section class="page-head">
      <h1>Đối chiếu kỹ năng CV (CV Skill Mapping)</h1>
      <p class="muted">Tổng ${skills.length} mục từ <code>skills.json</code>. Độ phủ (Coverage) được tính từ các bài học đã có nội dung thực tế.</p>
      <div class="stats-grid">
        <div class="stat-box"><div class="stat-val">${skills.length}</div><div class="stat-label">Tổng kỹ năng</div></div>
        <div class="stat-box"><div class="stat-val">${fullCount}</div><div class="stat-label">Phủ đầy đủ</div></div>
        <div class="stat-box"><div class="stat-val">${partialCount}</div><div class="stat-label">Phủ một phần</div></div>
        <div class="stat-box"><div class="stat-val">${noneCount}</div><div class="stat-label">Chưa có bài</div></div>
      </div>
    </section>

    <section class="filter-bar card" id="cv-filters">
      <div class="filter-grid">
        <label class="filter-field">
          <span>Tìm kiếm</span>
          <input type="search" id="cv-q" placeholder="Tên skill, minh chứng...">
        </label>
        <label class="filter-field">
          <span>Nhóm (Category)</span>
          <select id="cv-category">
            <option value="">Tất cả</option>
            ${categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Ưu tiên</span>
          <select id="cv-priority">
            <option value="">Tất cả</option>
            <option value="P0">P0</option>
            <option value="P1">P1</option>
            <option value="P2">P2</option>
          </select>
        </label>
        <label class="filter-field">
          <span>Minh chứng CV</span>
          <select id="cv-level">
            <option value="">Tất cả</option>
            ${levels.map((lv) => `<option value="${escapeHtml(lv)}">${escapeHtml(lv)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Dự án</span>
          <select id="cv-project">
            <option value="">Tất cả</option>
            ${projects.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(PROJECT_LABELS[p] || p)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Độ phủ</span>
          <select id="cv-coverage">
            <option value="">Tất cả</option>
            <option value="full">Đầy đủ</option>
            <option value="partial">Một phần</option>
            <option value="none">Chưa có bài</option>
          </select>
        </label>
      </div>
      <div class="filter-foot">
        <span id="cv-count">Hiển thị ${skills.length} / ${skills.length} kỹ năng</span>
        <button type="button" class="btn btn-sm btn-ghost" id="cv-reset">Xóa bộ lọc</button>
      </div>
    </section>

    <section class="card">
      <div class="table-wrap">
        <table class="skills-table" id="skills-table">
          <thead>
            <tr>
              <th>Kỹ năng</th>
              <th>Nhóm</th>
              <th>Minh chứng CV</th>
              <th>Dự án</th>
              <th>Bài học</th>
              <th>Độ phủ</th>
              <th>Ưu tiên</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </section>`;

  return renderLayout({
    title: "Đối chiếu kỹ năng CV",
    pageType: "cv-mapping",
    relRoot: "",
    curriculum,
    availableSet,
    extraDataScripts: ["assets/data/skill-mapping.js"],
    contentHtml
  });
}

export function renderQuestionsBankPage({ curriculum, availableSet, skills, totalQuestions }) {
  const projectOpts = ["-", "smart-hub", "pim", "smart-exchange", "dna-explorer", "attainia", "kardsys"];
  const contentHtml = `
    <section class="page-head">
      <h1>Ngân hàng câu hỏi phỏng vấn</h1>
      <p class="muted">Tổng hợp ${totalQuestions} câu hỏi từ các bài học hiện có. Dùng bộ lọc hoặc tìm kiếm không dấu; bấm từng câu để xem đáp án ngắn và sâu.</p>
    </section>

    <section class="filter-bar card" id="q-filters">
      <div class="filter-grid">
        <label class="filter-field">
          <span>Tìm kiếm</span>
          <input type="search" id="qf-q" placeholder="Từ khóa câu hỏi hoặc bài học...">
        </label>
        <label class="filter-field">
          <span>Kỹ năng (Skill)</span>
          <select id="qf-skill">
            <option value="">Tất cả</option>
            ${skills.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Loại câu hỏi</span>
          <select id="qf-type">
            <option value="">Tất cả</option>
            ${Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Độ khó</span>
          <select id="qf-difficulty">
            <option value="">Tất cả</option>
            <option value="junior">Junior</option>
            <option value="middle">Middle</option>
            <option value="senior">Senior</option>
          </select>
        </label>
        <label class="filter-field">
          <span>Ưu tiên</span>
          <select id="qf-priority">
            <option value="">Tất cả</option>
            <option value="P0">P0</option>
            <option value="P1">P1</option>
            <option value="P2">P2</option>
          </select>
        </label>
        <label class="filter-field">
          <span>Dự án</span>
          <select id="qf-project">
            <option value="">Tất cả</option>
            ${projectOpts.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(PROJECT_LABELS[p] || p)}</option>`).join("")}
          </select>
        </label>
      </div>
      <div class="filter-foot">
        <span id="qf-count">Đang tải...</span>
        <div class="filter-actions">
          <button type="button" class="btn btn-sm btn-outline" id="qf-toggle-all">Mở tất cả đáp án</button>
          <button type="button" class="btn btn-sm btn-ghost" id="qf-reset">Xóa bộ lọc</button>
        </div>
      </div>
    </section>

    <section id="qf-list" class="qa-list" aria-live="polite"></section>
    <div id="qf-more-wrap" class="load-more-wrap" hidden>
      <button type="button" class="btn btn-outline" id="qf-more">Hiện thêm 50 câu</button>
      <button type="button" class="btn btn-ghost" id="qf-all">Hiện tất cả</button>
    </div>`;

  return renderLayout({
    title: "Ngân hàng câu hỏi",
    pageType: "questions",
    relRoot: "",
    curriculum,
    availableSet,
    extraDataScripts: ["assets/data/interview-questions.js"],
    contentHtml
  });
}

export function renderCasesBankPage({ curriculum, availableSet, skills, totalCases }) {
  const groups = [
    "race-condition", "memory", "state", "performance", "rendering",
    "data-consistency", "database", "search", "security", "auth",
    "reliability", "testing", "deployment", "ai-code", "architecture", "process"
  ];
  const projectOpts = ["-", "smart-hub", "pim", "smart-exchange", "dna-explorer", "attainia", "kardsys"];

  const contentHtml = `
    <section class="page-head">
      <h1>Ngân hàng Production Cases</h1>
      <p class="muted">Tổng hợp ${totalCases} case minh họa từ các bài học hiện có. Mỗi case gắn link trực tiếp tới phân tích 12 trường trong bài học.</p>
    </section>

    <section class="filter-bar card" id="c-filters">
      <div class="filter-grid">
        <label class="filter-field">
          <span>Tìm kiếm</span>
          <input type="search" id="cf-q" placeholder="Tên case, nguyên nhân gốc...">
        </label>
        <label class="filter-field">
          <span>Công nghệ (Tech)</span>
          <select id="cf-tech">
            <option value="">Tất cả</option>
            ${skills.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Nhóm lỗi (Group)</span>
          <select id="cf-group">
            <option value="">Tất cả</option>
            ${groups.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Dự án</span>
          <select id="cf-project">
            <option value="">Tất cả</option>
            ${projectOpts.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(PROJECT_LABELS[p] || p)}</option>`).join("")}
          </select>
        </label>
        <label class="filter-field">
          <span>Ưu tiên</span>
          <select id="cf-priority">
            <option value="">Tất cả</option>
            <option value="P0">P0</option>
            <option value="P1">P1</option>
            <option value="P2">P2</option>
          </select>
        </label>
      </div>
      <div class="filter-foot">
        <span id="cf-count">Đang tải...</span>
        <button type="button" class="btn btn-sm btn-ghost" id="cf-reset">Xóa bộ lọc</button>
      </div>
    </section>

    <section id="cf-list" class="case-bank-list" aria-live="polite"></section>
    <div id="cf-more-wrap" class="load-more-wrap" hidden>
      <button type="button" class="btn btn-outline" id="cf-more">Hiện thêm 30 case</button>
      <button type="button" class="btn btn-ghost" id="cf-all">Hiện tất cả</button>
    </div>`;

  return renderLayout({
    title: "Ngân hàng Production Cases",
    pageType: "cases",
    relRoot: "",
    curriculum,
    availableSet,
    extraDataScripts: ["assets/data/production-cases.js"],
    contentHtml
  });
}

function renderCustomMdSections(rawMd, reg) {
  if (!rawMd) return { introHtml: "", sectionsHtml: "", tocItems: [] };
  const clean = rawMd.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const { intro, items } = splitHeadings(clean, 2);
  const introHtml = intro ? `<div class="page-intro card">${renderMarkdown(intro, { idRegistry: reg })}</div>` : "";
  const tocItems = [];
  const sectionsHtml = items
    .map((item) => {
      const id = reg.slug(item.title);
      tocItems.push({ id, label: item.title });
      return (
        `<section id="${id}" class="page-section">` +
        `<h2>${escapeHtml(item.title)}</h2>` +
        `${renderMarkdown(item.body, { idRegistry: reg })}` +
        `</section>`
      );
    })
    .join("\n");
  return { introHtml, sectionsHtml, tocItems };
}

export function renderQuickReviewPage({ curriculum, availableSet, parsedLessons, pageMd }) {
  const reg = createIdRegistry(["p0-lessons-review", "p0-questions", "p0-cases"]);
  const { introHtml, sectionsHtml, tocItems } = renderCustomMdSections(pageMd, reg);

  const p0Parsed = parsedLessons.filter((d) => d.lesson.priority === "P0");

  const p0ReviewsHtml = p0Parsed.length
    ? p0Parsed
        .map((d) => {
          const qrBody = d.sections["quick-review"] ?? "";
          return `
            <details class="qr-lesson-block">
              <summary class="qr-lesson-summary">
                <span class="badge badge-p0">P0</span>
                <span class="qr-lesson-id">${escapeHtml(d.lesson.id)}</span>
                <span class="qr-lesson-title">${escapeHtml(d.lesson.title)}</span>
              </summary>
              <div class="qr-lesson-body">
                <div class="qr-lesson-actions">
                  <a href="${lessonHref(d.lesson)}#quick-review" class="btn btn-sm btn-outline">Mở bài đầy đủ →</a>
                </div>
                ${renderMarkdown(qrBody, { idRegistry: reg })}
              </div>
            </details>`;
        })
        .join("\n")
    : `<p class="muted">Chưa có bài P0 nào được biên soạn.</p>`;

  const p0Questions = [];
  const p0Cases = [];
  for (const d of parsedLessons) {
    for (const q of d.questions) {
      if (q.priority === "P0") p0Questions.push({ lesson: d.lesson, q });
    }
    for (const c of d.cases) {
      if (c.priority === "P0") p0Cases.push({ lesson: d.lesson, c });
    }
  }

  const p0QHtml = p0Questions.length
    ? `<ul class="p0-link-list">${p0Questions
        .map(
          ({ lesson, q }) =>
            `<li><a href="${lessonHref(lesson)}#${escapeHtml(q.id)}"><span class="badge badge-code">${escapeHtml(lesson.id)}</span> ${escapeHtml(q.title)}</a></li>`
        )
        .join("")}</ul>`
    : `<p class="muted">Chưa có câu hỏi P0 nào.</p>`;

  const p0CHtml = p0Cases.length
    ? `<ul class="p0-link-list">${p0Cases
        .map(
          ({ lesson, c }) =>
            `<li><a href="${lessonHref(lesson)}#${escapeHtml(c.id)}"><span class="badge badge-code">${escapeHtml(lesson.id)}</span> ${escapeHtml(c.title)} <span class="badge badge-neutral">${escapeHtml(c.group || "")}</span></a></li>`
        )
        .join("")}</ul>`
    : `<p class="muted">Chưa có Production Case P0 nào.</p>`;

  const fullToc = [
    ...tocItems,
    { id: "p0-lessons-review", label: `Quick Review các bài P0 (${p0Parsed.length})` },
    { id: "p0-questions", label: `Câu hỏi P0 (${p0Questions.length})` },
    { id: "p0-cases", label: `Production Cases P0 (${p0Cases.length})` }
  ];

  const fallbackIntro = !pageMd
    ? `<div class="page-intro card"><h1>Ôn nhanh cấp tốc (Quick Review)</h1><p class="muted">Tổng hợp các mục Quick Review của bài P0, kèm danh sách câu hỏi và Production Cases ưu tiên P0 để ôn trước buổi phỏng vấn.</p></div>`
    : "";

  const contentHtml = `
    ${fallbackIntro || introHtml}
    ${sectionsHtml}
    <section id="p0-lessons-review" class="page-section">
      <h2>Tổng hợp Quick Review các bài P0 (${p0Parsed.length})</h2>
      <div class="qr-blocks">${p0ReviewsHtml}</div>
    </section>
    <section id="p0-questions" class="page-section">
      <h2>Câu hỏi phỏng vấn P0 (${p0Questions.length})</h2>
      ${p0QHtml}
    </section>
    <section id="p0-cases" class="page-section">
      <h2>Production Cases P0 (${p0Cases.length})</h2>
      ${p0CHtml}
    </section>`;

  return renderLayout({
    title: "Ôn nhanh cấp tốc",
    pageType: "quick-review",
    relRoot: "",
    curriculum,
    availableSet,
    tocItems: fullToc,
    tocTitle: "Mục lục ôn nhanh",
    contentHtml
  });
}

export function renderProjectInterviewPage({ curriculum, availableSet, pageMd }) {
  const reg = createIdRegistry(["project-lessons"]);
  const { introHtml, sectionsHtml, tocItems } = renderCustomMdSections(pageMd, reg);

  const part11 = curriculum.lessons.filter((l) => l.part === 11);
  const part11Html = part11
    .map((l) => {
      if (availableSet.has(l.id)) {
        return `<a href="${lessonHref(l)}" class="lesson-row"><span class="lesson-row-id">${escapeHtml(l.id)}</span><span class="lesson-row-title">${escapeHtml(l.title)}</span>${priorityBadge(l.priority)}</a>`;
      }
      return `<span class="lesson-row is-missing"><span class="lesson-row-id">${escapeHtml(l.id)}</span><span class="lesson-row-title">${escapeHtml(l.title)}</span>${priorityBadge(l.priority)}</span>`;
    })
    .join("");

  const fallbackIntro = !pageMd
    ? `<div class="page-intro card"><h1>Phỏng vấn Dự án &amp; System Design</h1><p class="muted">Tổng hợp câu chuyện dự án từ CV, kiến trúc, quyết định kỹ thuật, trade-offs và mẫu trả lời STAR.</p></div>`
    : "";

  const fullToc = [...tocItems, { id: "project-lessons", label: "Bài học Phần 11" }];

  const contentHtml = `
    ${fallbackIntro || introHtml}
    ${sectionsHtml}
    <section id="project-lessons" class="page-section">
      <h2>Các bài học chi tiết theo dự án (Phần 11)</h2>
      <div class="card lesson-list">${part11Html}</div>
    </section>`;

  return renderLayout({
    title: "Phỏng vấn dự án",
    pageType: "project-interview",
    relRoot: "",
    curriculum,
    availableSet,
    tocItems: fullToc,
    tocTitle: "Mục lục dự án",
    contentHtml
  });
}

export function renderAgentSkillsPage({ curriculum, availableSet, pageMd }) {
  const { introHtml, sectionsHtml, tocItems } = renderCustomMdSections(pageMd, createIdRegistry());
  return renderLayout({
    title: "Agent Skills",
    pageType: "agent-skills",
    relRoot: "",
    curriculum,
    availableSet,
    tocItems,
    tocTitle: "Mục lục skills",
    contentHtml: introHtml + sectionsHtml
  });
}
