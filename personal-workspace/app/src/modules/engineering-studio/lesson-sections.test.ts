import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assignTabs,
  estimateMinutes,
  groupByTab,
  splitSections,
} from "./lesson-sections";
import { type TabRules } from "./catalog";

const FIXTURES_DIR = path.join(__dirname, "__fixtures__");

const tabRules: TabRules = {
  numbered: {
    code: [4],
    practice: [7],
    quiz: [10],
    references: [12],
  },
  named: [
    { tab: "quiz", pattern: "kiểm tra|quiz" },
    { tab: "code", pattern: "^(\\d+\\.\\s*)?code" },
    { tab: "practice", pattern: "thực hành|debugging lab|deliverables" },
    { tab: "references", pattern: "tài liệu tham khảo|further reading|nguồn" },
  ],
};

describe("lesson-sections", () => {
  describe("splitSections", () => {
    it("splits a numbered lesson ignoring headings inside code fences and keeping mid-file H1 inside section", async () => {
      const markdown = await fs.readFile(path.join(FIXTURES_DIR, "numbered-lesson.md"), "utf8");
      const { title, intro, sections } = splitSections(markdown);

      expect(title).toBe("Lesson 15: Event-Driven Architecture");
      expect(intro).toBe(
        "In this lesson, we explore event-driven architecture, event buses, message queues, and sagas."
      );

      // There are 14 sections (1 to 14).
      // "## not a heading inside code block" inside section 4 must not create a section!
      // "# PHỤ LỤC D" inside section 6 must not create a new section nor replace title!
      expect(sections).toHaveLength(14);
      expect(sections[0].heading).toBe("1. Lý thuyết tổng quan");
      expect(sections[0].markdown).toBe("Tổng quan về Event-Driven Architecture và Message Brokers.");

      // Section 4 contains code block with fence
      expect(sections[3].heading).toBe("4. Code mẫu: Event Bus");
      expect(sections[3].markdown).toContain("## not a heading inside code block");

      // Section 6 contains mid-file H1
      expect(sections[5].heading).toBe("6. Mẫu thiết kế liên quan");
      expect(sections[5].markdown).toContain("# PHỤ LỤC D: Ghi chú kiến trúc hệ thống");

      // Section 14 is the last section
      expect(sections[13].heading).toBe("14. Bài tập về nhà");
      expect(sections[13].markdown).toBe("Thiết kế kiến trúc cho sàn giao dịch thương mại điện tử.");
    });

    it("splits a named lesson into sections", async () => {
      const markdown = await fs.readFile(path.join(FIXTURES_DIR, "named-lesson.md"), "utf8");
      const { title, intro, sections } = splitSections(markdown);

      expect(title).toBe("Lesson 01: JavaScript Deep Fundamentals");
      expect(intro).toBe(
        "Giới thiệu về cơ chế hoạt động của JavaScript runtime, event loop và V8 engine."
      );
      expect(sections).toHaveLength(5);
      expect(sections.map((s) => s.heading)).toEqual([
        "Lý thuyết trọng tâm",
        "Production cases",
        "Bài thực hành tổng hợp",
        "Kiểm tra tự đánh giá",
        "Tài liệu tham khảo",
      ]);
    });

    it("handles markdown without H1 title", () => {
      const markdown = `
Introduction before any section.

## Section Alpha
Content for alpha.

## Section Beta
Content for beta.
`;
      const { title, intro, sections } = splitSections(markdown);
      expect(title).toBeNull();
      expect(intro).toBe("Introduction before any section.");
      expect(sections).toHaveLength(2);
      expect(sections[0].heading).toBe("Section Alpha");
      expect(sections[0].markdown).toBe("Content for alpha.");
    });
  });

  describe("assignTabs", () => {
    it("maps numbered lesson sections according to rules.numbered", async () => {
      const markdown = await fs.readFile(path.join(FIXTURES_DIR, "numbered-lesson.md"), "utf8");
      const { sections } = splitSections(markdown);
      const assigned = assignTabs(sections, "numbered", tabRules);

      expect(assigned).toHaveLength(14);

      // Section 1 -> content
      expect(assigned[0].tab).toBe("content");
      // Section 4 -> code
      expect(assigned[3].tab).toBe("code");
      // Section 7 -> practice
      expect(assigned[6].tab).toBe("practice");
      // Section 10 -> quiz
      expect(assigned[9].tab).toBe("quiz");
      // Section 12 -> references
      expect(assigned[11].tab).toBe("references");
      // Other sections (e.g. 2, 3, 5, 6, 8, 9, 11, 13, 14) -> content
      expect(assigned[1].tab).toBe("content");
      expect(assigned[4].tab).toBe("content");
      expect(assigned[13].tab).toBe("content");
    });

    it("maps named lesson sections according to rules.named (first matching rule wins, case-insensitive)", async () => {
      const markdown = await fs.readFile(path.join(FIXTURES_DIR, "named-lesson.md"), "utf8");
      const { sections } = splitSections(markdown);
      const assigned = assignTabs(sections, "named", tabRules);

      expect(assigned[0]).toMatchObject({ heading: "Lý thuyết trọng tâm", tab: "content" });
      expect(assigned[1]).toMatchObject({ heading: "Production cases", tab: "content" });
      expect(assigned[2]).toMatchObject({ heading: "Bài thực hành tổng hợp", tab: "practice" });
      expect(assigned[3]).toMatchObject({ heading: "Kiểm tra tự đánh giá", tab: "quiz" });
      expect(assigned[4]).toMatchObject({ heading: "Tài liệu tham khảo", tab: "references" });
    });

    it("falls back to content when no pattern matches or no leading number", () => {
      const sections = [
        { heading: "Custom Note", markdown: "note" },
        { heading: "Unmatched 99. Topic", markdown: "topic" },
      ];
      const numbered = assignTabs(sections, "numbered", tabRules);
      expect(numbered[0].tab).toBe("content");
      expect(numbered[1].tab).toBe("content");

      const named = assignTabs(sections, "named", tabRules);
      expect(named[0].tab).toBe("content");
      expect(named[1].tab).toBe("content");
    });
  });

  describe("groupByTab", () => {
    it("groups sections by tab with all TAB_IDS keys present", () => {
      const sections = [
        { heading: "Intro", markdown: "Intro text", tab: "content" as const },
        { heading: "Code 1", markdown: "Code text", tab: "code" as const },
        { heading: "Lab", markdown: "Lab text", tab: "practice" as const },
      ];

      const grouped = groupByTab(sections);

      expect(Object.keys(grouped)).toEqual(["content", "code", "practice", "quiz", "references"]);
      expect(grouped.content).toHaveLength(1);
      expect(grouped.code).toHaveLength(1);
      expect(grouped.practice).toHaveLength(1);
      expect(grouped.quiz).toEqual([]);
      expect(grouped.references).toEqual([]);
    });
  });

  describe("estimateMinutes", () => {
    it("calculates reading time: words / 200, rounded up, minimum 1", () => {
      expect(estimateMinutes("")).toBe(1);
      expect(estimateMinutes("   \n\t  ")).toBe(1);
      expect(estimateMinutes("word ".repeat(50))).toBe(1);
      expect(estimateMinutes("word ".repeat(200))).toBe(1);
      expect(estimateMinutes("word ".repeat(201))).toBe(2);
      expect(estimateMinutes("word ".repeat(400))).toBe(2);
      expect(estimateMinutes("word ".repeat(401))).toBe(3);
    });
  });
});
