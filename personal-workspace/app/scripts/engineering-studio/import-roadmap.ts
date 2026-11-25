import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import yaml from "yaml";
import { CONTENT_DIR, parseCourse } from "@/modules/engineering-studio/catalog";
import { ROADMAP_TRACKS } from "@/modules/roadmap/data/tracks";
import { ROADMAP_TERMS } from "@/modules/roadmap/data/terms";
import type {
  RoadmapSection,
  VisualDiagram,
  TermDefinition,
  RoadmapTrack,
} from "@/modules/roadmap/types";

export interface LessonMapping {
  sectionId: string;
  lessonId: string;
  title: string;
  file: string;
}

export const SYSTEM_DESIGN_LESSON_MAPPINGS: LessonMapping[] = [
  { sectionId: "sd-section-1", lessonId: "47", title: "Web End-to-End", file: "lessons/47-web-end-to-end.md" },
  { sectionId: "sd-section-2", lessonId: "48", title: "Requirements, Estimation & Trade-offs", file: "lessons/48-requirements-estimation-trade-offs.md" },
  { sectionId: "sd-section-3", lessonId: "49", title: "API Design & Frontend-Backend Contracts", file: "lessons/49-api-design-frontend-backend-contracts.md" },
  { sectionId: "sd-section-4", lessonId: "50", title: "Data Architecture & Storage", file: "lessons/50-data-architecture-storage.md" },
  { sectionId: "sd-section-5", lessonId: "51", title: "Caching, Message Queues & Events", file: "lessons/51-caching-message-queues-events.md" },
  { sectionId: "sd-section-6", lessonId: "52", title: "Authentication, Authorization & Security", file: "lessons/52-authentication-authorization-security.md" },
  { sectionId: "sd-section-7", lessonId: "53", title: "Scalability, Reliability & Operations", file: "lessons/53-scalability-reliability-operations.md" },
  { sectionId: "sd-section-8", lessonId: "54", title: "Full-Stack Performance Engineering", file: "lessons/54-full-stack-performance-engineering.md" },
  { sectionId: "sd-section-9", lessonId: "55", title: "System Design for AI Applications", file: "lessons/55-system-design-ai-applications.md" },
  { sectionId: "sd-section-10", lessonId: "56", title: "Technical Leadership & Architecture Decisions", file: "lessons/56-technical-leadership-architecture-decisions.md" },
  { sectionId: "sd-section-11", lessonId: "57", title: "System Design Interview Preparation", file: "lessons/57-system-design-interview-preparation.md" },
];

export const DESIGN_SYSTEM_LESSON_MAPPINGS: LessonMapping[] = [
  { sectionId: "ds-section-1", lessonId: "58", title: "Design System UI Foundations", file: "lessons/58-design-system-ui-foundations.md" },
  { sectionId: "ds-section-2", lessonId: "59", title: "Design Tokens & Multi-Theme Architecture", file: "lessons/59-design-tokens-themes.md" },
  { sectionId: "ds-section-3", lessonId: "60", title: "Component Engineering & Composition", file: "lessons/60-component-engineering-composition.md" },
  { sectionId: "ds-section-4", lessonId: "61", title: "Design System Accessibility & Testing", file: "lessons/61-accessibility-testing.md" },
  { sectionId: "ds-section-5", lessonId: "62", title: "Design System Architecture & Performance", file: "lessons/62-architecture-performance.md" },
  { sectionId: "ds-section-6", lessonId: "63", title: "Senior Design System Governance & Adoption", file: "lessons/63-governance-adoption.md" },
];

export function sanitizeContentHeading(title: string): string {
  // Strip prefixes that trigger practice/quiz/code tab routing
  let clean = title
    .replace(/^(Thực hành\s*(&\s*Bàn giao)?|Bài toán thực tế\s*(&\s*Bàn giao)?|Sản phẩm bàn giao):\s*/i, "")
    .trim();

  // Guard against any reserved tab trigger keywords from tabRules.named
  clean = clean.replace(/thực hành/gi, "Thực nghiệm");
  clean = clean.replace(/debugging lab/gi, "Lab điều tra");
  clean = clean.replace(/deliverables?/gi, "Bàn giao");
  clean = clean.replace(/kiểm tra/gi, "Đánh giá");
  clean = clean.replace(/quiz/gi, "Câu hỏi");
  clean = clean.replace(/^(\d+\.\s*)?code/gi, "Mã nguồn");
  clean = clean.replace(/tài liệu tham khảo/gi, "Tài liệu");
  return clean.trim();
}

export function renderMermaid(diagram: VisualDiagram): string {
  const lines = ["```mermaid", "flowchart LR"];
  const sortedSteps = [...diagram.steps].sort((a, b) => a.step - b.step);
  const nodeIds: string[] = [];

  for (let i = 0; i < sortedSteps.length; i++) {
    const s = sortedSteps[i];
    const nodeId = `step${i + 1}`;
    nodeIds.push(nodeId);
    let text = s.badge ? `${s.label} (${s.badge})` : s.label;
    text = text.replace(/"/g, "'").replace(/\[/g, "(").replace(/\]/g, ")");
    lines.push(`  ${nodeId}["${text}"]`);
  }

  if (nodeIds.length > 1) {
    lines.push(`  ${nodeIds.join(" --> ")}`);
  }
  lines.push("```");
  return lines.join("\n");
}

export function renderSection(
  section: RoadmapSection,
  terms: Record<string, TermDefinition>
): string {
  const parts: string[] = [];

  // 1. Heading 1 + description
  parts.push(`# ${section.title}`);
  if (section.description) {
    parts.push(section.description);
  }
  if (section.week) {
    parts.push(`> **Thời gian:** ${section.week}`);
  }

  // 2. Objectives (Mục tiêu)
  const allObjectives: string[] = [];
  for (const lesson of section.lessons) {
    if (lesson.objectives && lesson.objectives.length > 0) {
      allObjectives.push(...lesson.objectives);
    }
  }
  if (allObjectives.length > 0) {
    parts.push("## Mục tiêu\n\n" + allObjectives.map((o) => `- ${o}`).join("\n"));
  }

  // 3. One ## <item title> per RoadmapLesson with content
  for (const lesson of section.lessons) {
    const hasTheory = Boolean(lesson.theoryOverview);
    const hasTakeaways = Boolean(lesson.keyTakeaways && lesson.keyTakeaways.length > 0);
    const hasPitfalls = Boolean(lesson.commonPitfallsOrTradeoffs && lesson.commonPitfallsOrTradeoffs.length > 0);
    const hasWorkspace = Boolean(lesson.personalWorkspaceExample);
    const hasDiagram = Boolean(lesson.diagram);
    const hasChecklist = Boolean(lesson.theoryChecklist && lesson.theoryChecklist.length > 0);

    if (hasTheory || hasTakeaways || hasPitfalls || hasWorkspace || hasDiagram || hasChecklist) {
      const heading = sanitizeContentHeading(lesson.title);
      const sectionBlocks: string[] = [`## ${heading}`];

      if (lesson.estimatedDuration || (lesson.prerequisites && lesson.prerequisites.length > 0)) {
        const metaParts: string[] = [];
        if (lesson.estimatedDuration) {
          metaParts.push(`**Thời lượng:** ${lesson.estimatedDuration}`);
        }
        if (lesson.prerequisites && lesson.prerequisites.length > 0) {
          metaParts.push(`**Yêu cầu:** ${lesson.prerequisites.join(", ")}`);
        }
        sectionBlocks.push(`> ${metaParts.join(" | ")}`);
      }

      if (lesson.theoryOverview) {
        sectionBlocks.push(lesson.theoryOverview);
      }

      if (lesson.diagram) {
        const diagBlocks: string[] = [];
        diagBlocks.push(`### ${lesson.diagram.title}`);
        if (lesson.diagram.subtitle) {
          diagBlocks.push(`*${lesson.diagram.subtitle}*`);
        }
        diagBlocks.push(renderMermaid(lesson.diagram));
        if (lesson.diagram.steps && lesson.diagram.steps.length > 0) {
          diagBlocks.push(
            "**Chi tiết các bước:**\n" +
              lesson.diagram.steps
                .map(
                  (s) =>
                    `- **Bước ${s.step}: ${s.label}**${s.badge ? ` (${s.badge})` : ""}: ${s.detail}`
                )
                .join("\n")
          );
        }
        sectionBlocks.push(diagBlocks.join("\n\n"));
      }

      if (hasChecklist && lesson.theoryChecklist) {
        sectionBlocks.push(
          "### Danh mục trọng tâm\n" +
            lesson.theoryChecklist.map((c) => `- [ ] ${c.label}`).join("\n")
        );
      }

      if (hasWorkspace && lesson.personalWorkspaceExample) {
        const pw = lesson.personalWorkspaceExample;
        const pwBlocks: string[] = [`### Ví dụ thực tế: ${pw.title}`, pw.content];
        if (pw.codeSnippet) {
          const fn = pw.codeSnippet.filename ? `// ${pw.codeSnippet.filename}\n` : "";
          pwBlocks.push(`\`\`\`${pw.codeSnippet.language}\n${fn}${pw.codeSnippet.code}\n\`\`\``);
        }
        sectionBlocks.push(pwBlocks.join("\n\n"));
      }

      if (hasTakeaways && lesson.keyTakeaways) {
        sectionBlocks.push(
          "### Điểm cốt lõi\n" + lesson.keyTakeaways.map((t) => `- ${t}`).join("\n")
        );
      }

      if (hasPitfalls && lesson.commonPitfallsOrTradeoffs) {
        sectionBlocks.push(
          "### Cạm bẫy & Đánh đổi\n" +
            lesson.commonPitfallsOrTradeoffs.map((p) => `- ${p}`).join("\n")
        );
      }

      parts.push(sectionBlocks.join("\n\n"));
    }
  }

  // 4. Từ vựng kỹ thuật table
  const termIdSet = new Set<string>();
  for (const lesson of section.lessons) {
    if (lesson.relatedTerms) {
      for (const t of lesson.relatedTerms) {
        termIdSet.add(t);
      }
    }
  }
  const termEntries = Array.from(termIdSet)
    .map((id) => terms[id])
    .filter(Boolean);

  if (termEntries.length > 0) {
    const tableRows = [
      "## Từ vựng kỹ thuật",
      "",
      "| Thuật ngữ | Tiếng Việt | Định nghĩa |",
      "|---|---|---|",
    ];
    for (const t of termEntries) {
      const cleanMeaning = t.meaning.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
      tableRows.push(`| **${t.term}** | ${t.vietnameseTitle} | ${cleanMeaning} |`);
    }
    parts.push(tableRows.join("\n"));
  }

  // 5. Code mẫu
  const allCodeExamples = section.lessons.flatMap((l) => l.codeExamples || []);
  if (allCodeExamples.length > 0) {
    const codeBlocks: string[] = ["## Code mẫu"];
    for (const ex of allCodeExamples) {
      const itemBlocks: string[] = [`### ${ex.title}`];
      if (ex.caption) {
        itemBlocks.push(`*${ex.caption}*`);
      }
      itemBlocks.push(`\`\`\`${ex.language}\n${ex.code}\n\`\`\``);
      if (ex.explanation) {
        itemBlocks.push(ex.explanation);
      }
      codeBlocks.push(itemBlocks.join("\n\n"));
    }
    parts.push(codeBlocks.join("\n\n"));
  }

  // 6. Thực hành
  const allPractice = section.lessons.flatMap((l) => l.practiceChecklist || []);
  const allProblems = section.lessons.flatMap((l) => l.problemsChecklist || []);
  const allDeliverables = section.lessons.map((l) => l.deliverable).filter(Boolean) as Array<{
    title: string;
    description: string;
  }>;

  if (allPractice.length > 0 || allProblems.length > 0 || allDeliverables.length > 0) {
    const practiceBlocks: string[] = ["## Thực hành"];
    if (allPractice.length > 0) {
      practiceBlocks.push(
        "### Bài tập thực hành\n" + allPractice.map((p) => `- [ ] ${p.label}`).join("\n")
      );
    }
    if (allProblems.length > 0) {
      practiceBlocks.push(
        "### Bài toán thực tế\n" + allProblems.map((p) => `- [ ] ${p.label}`).join("\n")
      );
    }
    if (allDeliverables.length > 0) {
      for (const d of allDeliverables) {
        practiceBlocks.push(`### Sản phẩm bàn giao: ${d.title}\n${d.description}`);
      }
    }
    parts.push(practiceBlocks.join("\n\n"));
  }

  // 7. Kiểm tra tự đánh giá
  const allExercises = section.lessons.flatMap((l) => l.exercisesOrSelfCheck || []);
  if (allExercises.length > 0) {
    parts.push(
      "## Kiểm tra tự đánh giá\n\n" +
        allExercises.map((e, idx) => `${idx + 1}. ${e}`).join("\n")
    );
  }

  // 8. Tài liệu tham khảo
  const sourceRefs = section.lessons.map((l) => l.sourceReference).filter(Boolean);
  const uniqueRefs = Array.from(new Set(sourceRefs.map((r) => `${r.file} (${r.heading})`)));
  const allDocs = section.lessons.flatMap((l) => l.relatedDocs || []);

  if (uniqueRefs.length > 0 || allDocs.length > 0) {
    const refLines: string[] = ["## Tài liệu tham khảo"];
    for (const ref of uniqueRefs) {
      refLines.push(`- Nguồn: ${ref}`);
    }
    for (const doc of allDocs) {
      const url = doc.url ? `(${doc.url})` : "(#)";
      const note = doc.note ? ` — ${doc.note}` : "";
      refLines.push(`- [${doc.title}]${url}${note}`);
    }
    parts.push(refLines.join("\n"));
  }

  return parts.join("\n\n") + "\n";
}

export function renderCapstone(
  section: RoadmapSection,
  capstoneNumber: number | string
): string {
  const parts: string[] = [];
  const cleanTitle = section.title.replace(/^Capstone:\s*/i, "");
  parts.push(`# Capstone ${capstoneNumber} — ${cleanTitle}`);

  if (section.description) {
    parts.push(section.description);
  }

  const allObjectives = section.lessons.flatMap((l) => l.objectives || []);
  if (allObjectives.length > 0) {
    parts.push("## Mục tiêu\n\n" + allObjectives.map((o) => `- ${o}`).join("\n"));
  }

  const allChecklists = section.lessons.flatMap((l) => l.theoryChecklist || []);
  if (allChecklists.length > 0) {
    parts.push(
      "## Yêu cầu đề bài (Checklist)\n\n" +
        allChecklists.map((c) => `- [ ] ${c.label}`).join("\n")
    );
  }

  for (const l of section.lessons) {
    if (l.theoryOverview) {
      parts.push("## Tổng quan kiến trúc\n\n" + l.theoryOverview);
    }
    if (l.keyTakeaways && l.keyTakeaways.length > 0) {
      parts.push("## Điểm cốt lõi\n\n" + l.keyTakeaways.map((t) => `- ${t}`).join("\n"));
    }
    if (l.commonPitfallsOrTradeoffs && l.commonPitfallsOrTradeoffs.length > 0) {
      parts.push(
        "## Cạm bẫy & Đánh đổi\n\n" +
          l.commonPitfallsOrTradeoffs.map((p) => `- ${p}`).join("\n")
      );
    }
    if (l.exercisesOrSelfCheck && l.exercisesOrSelfCheck.length > 0) {
      parts.push(
        "## Câu hỏi tự đánh giá\n\n" +
          l.exercisesOrSelfCheck.map((e, idx) => `${idx + 1}. ${e}`).join("\n")
      );
    }
  }

  return parts.join("\n\n") + "\n";
}

export function renderAppendix(section: RoadmapSection): string {
  const parts: string[] = [];
  parts.push(`# ${section.title}`);

  if (section.description) {
    parts.push(section.description);
  }

  for (const lesson of section.lessons) {
    const itemBlocks: string[] = [`## ${lesson.title}`];

    if (lesson.estimatedDuration) {
      itemBlocks.push(`> **Thời lượng:** ${lesson.estimatedDuration}`);
    }
    if (lesson.sourceReference) {
      itemBlocks.push(`> **Nguồn:** ${lesson.sourceReference.file} (${lesson.sourceReference.heading})`);
    }
    if (lesson.objectives && lesson.objectives.length > 0) {
      itemBlocks.push("### Mục tiêu\n" + lesson.objectives.map((o) => `- ${o}`).join("\n"));
    }
    if (lesson.theoryOverview) {
      itemBlocks.push(lesson.theoryOverview);
    }
    if (lesson.keyTakeaways && lesson.keyTakeaways.length > 0) {
      itemBlocks.push("### Điểm cốt lõi\n" + lesson.keyTakeaways.map((t) => `- ${t}`).join("\n"));
    }
    if (lesson.commonPitfallsOrTradeoffs && lesson.commonPitfallsOrTradeoffs.length > 0) {
      itemBlocks.push(
        "### Cạm bẫy & Đánh đổi\n" +
          lesson.commonPitfallsOrTradeoffs.map((p) => `- ${p}`).join("\n")
      );
    }
    if (lesson.exercisesOrSelfCheck && lesson.exercisesOrSelfCheck.length > 0) {
      itemBlocks.push(
        "### Câu hỏi tự đánh giá\n" +
          lesson.exercisesOrSelfCheck.map((e, idx) => `${idx + 1}. ${e}`).join("\n")
      );
    }

    parts.push(itemBlocks.join("\n\n"));
  }

  return parts.join("\n\n---\n\n") + "\n";
}

export function renderGlossary(terms: Record<string, TermDefinition>): string {
  const parts: string[] = [
    "# Thuật ngữ Kỹ thuật (Glossary)",
    "Bảng thuật ngữ chuyên sâu cho System Design và Design System Architecture.",
  ];

  const termList = Object.values(terms);
  const categories: Array<{ id: "system-design" | "design-system"; title: string }> = [
    { id: "system-design", title: "System Design" },
    { id: "design-system", title: "Design System" },
  ];

  for (const cat of categories) {
    const items = termList.filter((t) => t.category === cat.id);
    if (items.length === 0) continue;

    parts.push(`## ${cat.title}`);

    for (const term of items) {
      const termBlocks: string[] = [`### ${term.term}`];
      termBlocks.push(`- **Tiếng Việt:** ${term.vietnameseTitle}`);
      termBlocks.push(`- **Định nghĩa:** ${term.meaning}`);
      if (term.tradeOffs) {
        termBlocks.push(`- **Đánh đổi (Trade-offs):** ${term.tradeOffs}`);
      }
      if (term.codeSnippet) {
        const caption = term.codeSnippet.caption ? `*${term.codeSnippet.caption}*\n\n` : "";
        termBlocks.push(
          `**Code mẫu:**\n\n${caption}\`\`\`${term.codeSnippet.language}\n${term.codeSnippet.code}\n\`\`\``
        );
      }
      parts.push(termBlocks.join("\n\n"));
    }
  }

  return parts.join("\n\n") + "\n";
}

export function renderInterviewQuestionsAppend(
  sdAppendixB: RoadmapSection,
  dsAppendixB: RoadmapSection
): string {
  const parts: string[] = [];

  // 1. Senior Full-stack (System Design)
  parts.push("## Senior Full-stack (System Design)");
  const sdQuestions = sdAppendixB.lessons.flatMap((l) => l.objectives || []);
  let sdIdx = 1;
  const sdLines: string[] = [];
  for (const q of sdQuestions) {
    const cleanQ = q.replace(/^\d+\.\s*/, "");
    sdLines.push(`${sdIdx++}. ${cleanQ}`);
  }
  parts.push(sdLines.join("\n"));

  // 2. Senior Frontend (Design System)
  parts.push("## Senior Frontend (Design System)");
  const dsQuestions = dsAppendixB.lessons.flatMap((l) => l.objectives || []);
  let dsIdx = 1;
  const dsLines: string[] = [];
  for (const q of dsQuestions) {
    const cleanQ = q.replace(/^\d+\.\s*/, "");
    dsLines.push(`${dsIdx++}. ${cleanQ}`);
  }
  parts.push(dsLines.join("\n"));

  return parts.join("\n\n") + "\n";
}

export function updateCourseYamlDoc(doc: yaml.Document): boolean {
  let changed = false;

  // 1. Levels: find or append "system-architecture"
  const levelsSeq = doc.get("levels") as yaml.YAMLSeq;
  const sysArchLevel = levelsSeq.items.find(
    (item) => yaml.isMap(item) && item.get("id") === "system-architecture"
  ) as yaml.YAMLMap | undefined;

  const targetSysDesignLessons = SYSTEM_DESIGN_LESSON_MAPPINGS.map((m) => ({
    id: m.lessonId,
    title: m.title,
    file: m.file,
    format: "named",
  }));

  const targetDesignSystemLessons = DESIGN_SYSTEM_LESSON_MAPPINGS.map((m) => ({
    id: m.lessonId,
    title: m.title,
    file: m.file,
    format: "named",
  }));

  if (!sysArchLevel) {
    const newLevelData = {
      id: "system-architecture",
      title: "System & Design System Architecture",
      groups: [
        {
          id: "system-design",
          numeral: "XIII",
          title: "System Design",
          range: "47-57",
          lessons: targetSysDesignLessons,
        },
        {
          id: "design-system",
          numeral: "XIV",
          title: "Design System",
          range: "58-63",
          lessons: targetDesignSystemLessons,
        },
      ],
    };
    const levelNode = doc.createNode(newLevelData);
    (levelNode as yaml.YAMLMap).flow = false;
    levelsSeq.add(levelNode);
    changed = true;
  } else {
    // Level exists; ensure groups and lessons match
    const groupsSeq = sysArchLevel.get("groups") as yaml.YAMLSeq;
    if (!groupsSeq) {
      sysArchLevel.set(
        "groups",
        doc.createNode([
          {
            id: "system-design",
            numeral: "XIII",
            title: "System Design",
            range: "47-57",
            lessons: targetSysDesignLessons,
          },
          {
            id: "design-system",
            numeral: "XIV",
            title: "Design System",
            range: "58-63",
            lessons: targetDesignSystemLessons,
          },
        ])
      );
      changed = true;
    } else {
      const sdGroup = groupsSeq.items.find(
        (g) => yaml.isMap(g) && g.get("id") === "system-design"
      ) as yaml.YAMLMap | undefined;
      if (!sdGroup) {
        const sdGroupNode = doc.createNode({
          id: "system-design",
          numeral: "XIII",
          title: "System Design",
          range: "47-57",
          lessons: targetSysDesignLessons,
        });
        (sdGroupNode as yaml.YAMLMap).flow = false;
        groupsSeq.add(sdGroupNode);
        changed = true;
      }

      const dsGroup = groupsSeq.items.find(
        (g) => yaml.isMap(g) && g.get("id") === "design-system"
      ) as yaml.YAMLMap | undefined;
      if (!dsGroup) {
        const dsGroupNode = doc.createNode({
          id: "design-system",
          numeral: "XIV",
          title: "Design System",
          range: "58-63",
          lessons: targetDesignSystemLessons,
        });
        (dsGroupNode as yaml.YAMLMap).flow = false;
        groupsSeq.add(dsGroupNode);
        changed = true;
      }
    }
  }

  // 2. Capstones 11 and 12
  let capstonesSeq = doc.get("capstones") as yaml.YAMLSeq;
  if (!capstonesSeq) {
    doc.set("capstones", doc.createNode([]));
    capstonesSeq = doc.get("capstones") as yaml.YAMLSeq;
    changed = true;
  }

  const targetCapstones = [
    {
      id: "11",
      title: "Personal Workspace SaaS Scale",
      file: "capstones/11-personal-workspace-saas-scale.md",
    },
    {
      id: "12",
      title: "Shared Design System",
      file: "capstones/12-shared-design-system.md",
    },
  ];

  for (const cap of targetCapstones) {
    const existing = capstonesSeq.items.find(
      (item) => yaml.isMap(item) && item.get("id") === cap.id
    );
    if (!existing) {
      const capNode = doc.createNode(cap);
      (capNode as yaml.YAMLMap).flow = false;
      capstonesSeq.add(capNode);
      changed = true;
    }
  }

  // 3. Resources
  let resourcesSeq = doc.get("resources") as yaml.YAMLSeq;
  if (!resourcesSeq) {
    doc.set("resources", doc.createNode([]));
    resourcesSeq = doc.get("resources") as yaml.YAMLSeq;
    changed = true;
  }

  const targetResources = [
    {
      id: "system-design-classic-problems",
      title: "System Design Classic Problems",
      file: "resources/system-design-classic-problems.md",
    },
    {
      id: "design-system-deep-dives",
      title: "Design System Deep Dives",
      file: "resources/design-system-deep-dives.md",
    },
    {
      id: "design-system-dos-donts",
      title: "Design System Dos and Don'ts",
      file: "resources/design-system-dos-donts.md",
    },
    {
      id: "glossary",
      title: "Glossary",
      file: "resources/glossary.md",
    },
  ];

  for (const res of targetResources) {
    const existing = resourcesSeq.items.find(
      (item) => yaml.isMap(item) && item.get("id") === res.id
    );
    if (!existing) {
      const resNode = doc.createNode(res);
      (resNode as yaml.YAMLMap).flow = false;
      resourcesSeq.add(resNode);
      changed = true;
    }
  }

  return changed;
}

export function updateCourseYaml(yamlText: string): string {
  const doc = yaml.parseDocument(yamlText);
  updateCourseYamlDoc(doc);
  const updated = doc.toString();
  parseCourse(updated); // validate
  return updated;
}

export async function writeIfDifferent(filePath: string, content: string): Promise<boolean> {
  let existing: string | null = null;
  try {
    existing = await fs.readFile(filePath, "utf8");
  } catch {
    existing = null;
  }

  if (existing === content) {
    return false;
  }

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf8");
  return true;
}

export async function importRoadmap(contentDir = CONTENT_DIR): Promise<void> {
  const sdTrack = ROADMAP_TRACKS.find((t) => t.id === "system-design") as RoadmapTrack;
  const dsTrack = ROADMAP_TRACKS.find((t) => t.id === "design-system") as RoadmapTrack;

  if (!sdTrack || !dsTrack) {
    throw new Error("Could not find both system-design and design-system tracks in ROADMAP_TRACKS.");
  }

  // 1. Lessons 47..57 (System Design)
  for (const mapping of SYSTEM_DESIGN_LESSON_MAPPINGS) {
    const section = sdTrack.sections.find((s) => s.id === mapping.sectionId);
    if (!section) {
      throw new Error(`Section ${mapping.sectionId} not found in system-design track.`);
    }
    const markdown = renderSection(section, ROADMAP_TERMS);
    const dest = path.join(contentDir, mapping.file);
    await writeIfDifferent(dest, markdown);
  }

  // 2. Lessons 58..63 (Design System)
  for (const mapping of DESIGN_SYSTEM_LESSON_MAPPINGS) {
    const section = dsTrack.sections.find((s) => s.id === mapping.sectionId);
    if (!section) {
      throw new Error(`Section ${mapping.sectionId} not found in design-system track.`);
    }
    const markdown = renderSection(section, ROADMAP_TERMS);
    const dest = path.join(contentDir, mapping.file);
    await writeIfDifferent(dest, markdown);
  }

  // 3. Capstones
  const sdCapstone = sdTrack.sections.find((s) => s.id === "sd-capstone");
  if (sdCapstone) {
    const md = renderCapstone(sdCapstone, 11);
    await writeIfDifferent(path.join(contentDir, "capstones/11-personal-workspace-saas-scale.md"), md);
  }

  const dsCapstone = dsTrack.sections.find((s) => s.id === "ds-capstone");
  if (dsCapstone) {
    const md = renderCapstone(dsCapstone, 12);
    await writeIfDifferent(path.join(contentDir, "capstones/12-shared-design-system.md"), md);
  }

  // 4. Resources
  const sdAppA = sdTrack.sections.find((s) => s.id === "sd-appendix-a");
  if (sdAppA) {
    const md = renderAppendix(sdAppA);
    await writeIfDifferent(path.join(contentDir, "resources/system-design-classic-problems.md"), md);
  }

  const dsAppA = dsTrack.sections.find((s) => s.id === "ds-appendix-a");
  if (dsAppA) {
    const md = renderAppendix(dsAppA);
    await writeIfDifferent(path.join(contentDir, "resources/design-system-deep-dives.md"), md);
  }

  const dsAppC = dsTrack.sections.find((s) => s.id === "ds-appendix-c");
  if (dsAppC) {
    const md = renderAppendix(dsAppC);
    await writeIfDifferent(path.join(contentDir, "resources/design-system-dos-donts.md"), md);
  }

  // 5. Glossary
  const glossaryMd = renderGlossary(ROADMAP_TERMS);
  await writeIfDifferent(path.join(contentDir, "resources/glossary.md"), glossaryMd);

  // 6. Interview Questions append
  const sdAppB = sdTrack.sections.find((s) => s.id === "sd-appendix-b");
  const dsAppB = dsTrack.sections.find((s) => s.id === "ds-appendix-b");
  if (sdAppB && dsAppB) {
    const interviewQuestionsPath = path.join(contentDir, "resources/interview-questions.md");
    const currentIq = await fs.readFile(interviewQuestionsPath, "utf8");
    if (!currentIq.includes("## Senior Full-stack (System Design)")) {
      const appendText = renderInterviewQuestionsAppend(sdAppB, dsAppB);
      const combined = currentIq.trimEnd() + "\n\n" + appendText;
      await fs.writeFile(interviewQuestionsPath, combined, "utf8");
    }
  }

  // 7. course.yaml
  const courseYamlPath = path.join(contentDir, "course.yaml");
  const currentYaml = await fs.readFile(courseYamlPath, "utf8");
  const updatedYaml = updateCourseYaml(currentYaml);
  await writeIfDifferent(courseYamlPath, updatedYaml);
}

export async function main(): Promise<void> {
  console.log("Importing Roadmap into Engineering Studio...");
  await importRoadmap(CONTENT_DIR);
  console.log("Import completed successfully.");
}

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedFile && currentFile === invokedFile) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
