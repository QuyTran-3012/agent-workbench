import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONTENT_DIR,
  loadCourse,
  parseCourse,
  listLessons,
} from "@/modules/engineering-studio/catalog";
import {
  assignTabs,
  splitSections,
} from "@/modules/engineering-studio/lesson-sections";
import { ROADMAP_TRACKS } from "@/modules/roadmap/data/tracks";
import { ROADMAP_TERMS } from "@/modules/roadmap/data/terms";
import type { RoadmapTrack } from "@/modules/roadmap/types";
import {
  renderSection,
  renderCapstone,
  renderAppendix,
  renderGlossary,
  renderInterviewQuestionsAppend,
  updateCourseYaml,
  SYSTEM_DESIGN_LESSON_MAPPINGS,
  DESIGN_SYSTEM_LESSON_MAPPINGS,
} from "./import-roadmap";

describe("import-roadmap", () => {
  const sdTrack = ROADMAP_TRACKS.find((t) => t.id === "system-design") as RoadmapTrack;
  const dsTrack = ROADMAP_TRACKS.find((t) => t.id === "design-system") as RoadmapTrack;

  it("renderSection output has the 5 routed ## headings in order", async () => {
    const s1 = sdTrack.sections[0]; // sd-section-1 has content, code, practice, quiz, references
    const markdown = renderSection(s1, ROADMAP_TERMS);

    // Split into sections
    const { sections } = splitSections(markdown);
    expect(sections.length).toBeGreaterThanOrEqual(5);

    // Load actual course.yaml for tabRules
    const course = await loadCourse(CONTENT_DIR);
    const assigned = assignTabs(sections, "named", course.tabRules);

    // Filter to distinct tab sequence
    const tabSequence: string[] = [];
    for (const sec of assigned) {
      if (tabSequence[tabSequence.length - 1] !== sec.tab) {
        tabSequence.push(sec.tab);
      }
    }

    // Must be in exact order: content -> code -> practice -> quiz -> references
    expect(tabSequence).toEqual(["content", "code", "practice", "quiz", "references"]);

    // Headings verification
    const headings = sections.map((s) => s.heading);
    expect(headings).toContain("Mục tiêu");
    expect(headings).toContain("Code mẫu");
    expect(headings).toContain("Thực hành");
    expect(headings).toContain("Kiểm tra tự đánh giá");
    expect(headings).toContain("Tài liệu tham khảo");

    // Heading index ordering
    const idxContent = headings.indexOf("Mục tiêu");
    const idxCode = headings.indexOf("Code mẫu");
    const idxPractice = headings.indexOf("Thực hành");
    const idxQuiz = headings.indexOf("Kiểm tra tự đánh giá");
    const idxRefs = headings.indexOf("Tài liệu tham khảo");

    expect(idxContent).toBeLessThan(idxCode);
    expect(idxCode).toBeLessThan(idxPractice);
    expect(idxPractice).toBeLessThan(idxQuiz);
    expect(idxQuiz).toBeLessThan(idxRefs);
  });

  it("renders mermaid block for a diagram with flowchart LR and escaped nodes", () => {
    const s1 = sdTrack.sections[0];
    const markdown = renderSection(s1, ROADMAP_TERMS);

    expect(markdown).toContain("```mermaid\nflowchart LR");
    expect(markdown).toContain('step1["Browser & DNS Lookup (DNS (UDP 53))"]');
    expect(markdown).toContain("step1 --> step2");
  });

  it("includes every codeExample title in renderSection output", () => {
    const s1 = sdTrack.sections[0];
    const markdown = renderSection(s1, ROADMAP_TERMS);

    const allCodeExamples = s1.lessons.flatMap((l) => l.codeExamples || []);
    expect(allCodeExamples.length).toBeGreaterThan(0);

    for (const ex of allCodeExamples) {
      expect(markdown).toContain(`### ${ex.title}`);
    }
  });

  it("contains no undefined or [object Object] in any output", () => {
    // 1. All sections (47-63)
    for (const mapping of SYSTEM_DESIGN_LESSON_MAPPINGS) {
      const section = sdTrack.sections.find((s) => s.id === mapping.sectionId)!;
      const md = renderSection(section, ROADMAP_TERMS);
      expect(md).not.toContain("undefined");
      expect(md).not.toContain("[object Object]");
    }
    for (const mapping of DESIGN_SYSTEM_LESSON_MAPPINGS) {
      const section = dsTrack.sections.find((s) => s.id === mapping.sectionId)!;
      const md = renderSection(section, ROADMAP_TERMS);
      expect(md).not.toContain("undefined");
      expect(md).not.toContain("[object Object]");
    }

    // 2. Capstones
    const sdCap = sdTrack.sections.find((s) => s.id === "sd-capstone")!;
    const dsCap = dsTrack.sections.find((s) => s.id === "ds-capstone")!;
    const sdCapMd = renderCapstone(sdCap, 11);
    const dsCapMd = renderCapstone(dsCap, 12);
    expect(sdCapMd).not.toContain("undefined");
    expect(sdCapMd).not.toContain("[object Object]");
    expect(dsCapMd).not.toContain("undefined");
    expect(dsCapMd).not.toContain("[object Object]");

    // 3. Appendices
    const sdAppA = sdTrack.sections.find((s) => s.id === "sd-appendix-a")!;
    const dsAppA = dsTrack.sections.find((s) => s.id === "ds-appendix-a")!;
    const dsAppC = dsTrack.sections.find((s) => s.id === "ds-appendix-c")!;
    const sdAppAMd = renderAppendix(sdAppA);
    const dsAppAMd = renderAppendix(dsAppA);
    const dsAppCMd = renderAppendix(dsAppC);
    expect(sdAppAMd).not.toContain("undefined");
    expect(sdAppAMd).not.toContain("[object Object]");
    expect(dsAppAMd).not.toContain("undefined");
    expect(dsAppAMd).not.toContain("[object Object]");
    expect(dsAppCMd).not.toContain("undefined");
    expect(dsAppCMd).not.toContain("[object Object]");

    // 4. Glossary
    const glossaryMd = renderGlossary(ROADMAP_TERMS);
    expect(glossaryMd).not.toContain("undefined");
    expect(glossaryMd).not.toContain("[object Object]");

    // 5. Interview questions append
    const sdAppB = sdTrack.sections.find((s) => s.id === "sd-appendix-b")!;
    const dsAppB = dsTrack.sections.find((s) => s.id === "ds-appendix-b")!;
    const iqAppend = renderInterviewQuestionsAppend(sdAppB, dsAppB);
    expect(iqAppend).not.toContain("undefined");
    expect(iqAppend).not.toContain("[object Object]");
  });

  it("is idempotent when updating a temporary copy of course.yaml", async () => {
    const originalYaml = await fs.readFile(path.join(CONTENT_DIR, "course.yaml"), "utf8");

    // First update
    const updatedYaml1 = updateCourseYaml(originalYaml);
    const course1 = parseCourse(updatedYaml1);

    // Verify 63 lessons in updated course
    const lessons1 = listLessons(course1);
    expect(lessons1).toHaveLength(63);

    // Verify level and groups
    const sysArchLevel = course1.levels.find((l) => l.id === "system-architecture");
    expect(sysArchLevel).toBeDefined();
    expect(sysArchLevel?.title).toBe("System & Design System Architecture");
    expect(sysArchLevel?.groups).toHaveLength(2);

    expect(sysArchLevel?.groups[0].id).toBe("system-design");
    expect(sysArchLevel?.groups[0].numeral).toBe("XIII");
    expect(sysArchLevel?.groups[0].range).toBe("47-57");
    expect(sysArchLevel?.groups[0].lessons).toHaveLength(11);

    expect(sysArchLevel?.groups[1].id).toBe("design-system");
    expect(sysArchLevel?.groups[1].numeral).toBe("XIV");
    expect(sysArchLevel?.groups[1].range).toBe("58-63");
    expect(sysArchLevel?.groups[1].lessons).toHaveLength(6);

    // Verify capstones
    expect(course1.capstones.find((c) => c.id === "11")).toBeDefined();
    expect(course1.capstones.find((c) => c.id === "12")).toBeDefined();

    // Verify resources
    expect(course1.resources.find((r) => r.id === "system-design-classic-problems")).toBeDefined();
    expect(course1.resources.find((r) => r.id === "design-system-deep-dives")).toBeDefined();
    expect(course1.resources.find((r) => r.id === "design-system-dos-donts")).toBeDefined();
    expect(course1.resources.find((r) => r.id === "glossary")).toBeDefined();

    // Second update on the already updated yaml
    const updatedYaml2 = updateCourseYaml(updatedYaml1);
    expect(updatedYaml2).toBe(updatedYaml1);
  });
});
