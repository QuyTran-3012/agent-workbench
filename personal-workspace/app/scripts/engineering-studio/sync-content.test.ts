import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import yaml from "yaml";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTENT_DIR } from "@/modules/engineering-studio/catalog";
import {
  detectFormat,
  extractLessonTitle,
  findMatchingGroup,
  syncContent,
  toKebabCase,
} from "./sync-content";

describe("sync-content unit & integration tests", () => {
  let tempBaseDir: string;
  let tempSourceDir: string;
  let tempContentDir: string;

  beforeEach(async () => {
    tempBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), "sync-content-test-"));
    tempSourceDir = path.join(tempBaseDir, "source");
    tempContentDir = path.join(tempBaseDir, "content");
    await fs.mkdir(tempSourceDir, { recursive: true });
    await fs.mkdir(tempContentDir, { recursive: true });

    // Copy the real course.yaml skeleton into temp content dir
    const realCourseYaml = await fs.readFile(
      path.join(CONTENT_DIR, "course.yaml"),
      "utf8"
    );
    await fs.writeFile(
      path.join(tempContentDir, "course.yaml"),
      realCourseYaml,
      "utf8"
    );
  });

  afterEach(async () => {
    await fs.rm(tempBaseDir, { recursive: true, force: true });
  });

  describe("toKebabCase (kebab naming)", () => {
    it("converts mixed strings, hyphens, and title parts to ASCII lowercase kebab-case", () => {
      expect(toKebabCase("Node-js-Internals")).toBe("node-js-internals");
      expect(toKebabCase("JavaScript-Deep-Fundamentals")).toBe(
        "javascript-deep-fundamentals"
      );
      expect(toKebabCase("ADR-Template")).toBe("adr-template");
      expect(toKebabCase("Clean Architecture & DDD")).toBe(
        "clean-architecture-ddd"
      );
      expect(toKebabCase("Bai-19-Node-js-Internals")).toBe(
        "bai-19-node-js-internals"
      );
    });
  });

  describe("detectFormat (format detection)", () => {
    it("detects numbered when sections 1 through 14 exist outside code fences", () => {
      const headings = Array.from({ length: 14 }, (_, i) => `## ${i + 1}. Heading ${i + 1}\nSome content\n`).join("\n");
      expect(detectFormat(headings)).toBe("numbered");
    });

    it("detects named when headings are named or missing 1..14", () => {
      const namedContent = `
# Lesson Title
## Lý thuyết trọng tâm
Content
## Production cases
Cases
`;
      expect(detectFormat(namedContent)).toBe("named");
    });

    it("ignores numbered headings inside code fences", () => {
      const fenceContent = `
# Lesson
## 1. Intro
\`\`\`markdown
## 2. Code heading inside fence
## 3.
## 4.
## 5.
## 6.
## 7.
## 8.
## 9.
## 10.
## 11.
## 12.
## 13.
## 14.
\`\`\`
`;
      expect(detectFormat(fenceContent)).toBe("named");
    });
  });

  describe("title rules", () => {
    it("extracts H1 text after the dash for numbered lessons", () => {
      expect(
        extractLessonTitle(
          "# Bài 22 — Event-Driven Architecture",
          "Event-Driven-Architecture",
          "numbered"
        )
      ).toBe("Event-Driven Architecture");

      expect(
        extractLessonTitle(
          "# Bài 27 - Clean Architecture & Domain-Driven Design",
          "Clean-Architecture-DDD",
          "numbered"
        )
      ).toBe("Clean Architecture & Domain-Driven Design");
    });

    it("uses filename title part with hyphens turned into spaces for named lessons", () => {
      expect(
        extractLessonTitle(
          "# BÀI 1. JAVASCRIPT DEEP FUNDAMENTALS",
          "JavaScript-Deep-Fundamentals",
          "named"
        )
      ).toBe("JavaScript Deep Fundamentals");

      expect(
        extractLessonTitle(
          null,
          "Async-JavaScript",
          "named"
        )
      ).toBe("Async JavaScript");
    });
  });

  describe("range filtering", () => {
    it("only syncs lessons within --from and --to range and marks others as skipped", async () => {
      // Create source files: Bai-01, Bai-02, Bai-15
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-01-JavaScript-Deep-Fundamentals.md"),
        "# Bài 1\n## Intro\nContent 1\n",
        "utf8"
      );
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-02-Async-JavaScript.md"),
        "# Bài 2\n## Intro\nContent 2\n",
        "utf8"
      );
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-15-Browser-Performance.md"),
        "# Bài 15\n## Intro\nContent 15\n",
        "utf8"
      );

      const result = await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
        from: 1,
        to: 2,
      });

      expect(result.added).toBe(2);
      expect(result.skipped).toBe(1);

      // Verify files in tempContentDir
      const lesson1 = await fs.readFile(
        path.join(tempContentDir, "lessons/01-javascript-deep-fundamentals.md"),
        "utf8"
      );
      expect(lesson1).toContain("Content 1");

      const lesson2 = await fs.readFile(
        path.join(tempContentDir, "lessons/02-async-javascript.md"),
        "utf8"
      );
      expect(lesson2).toContain("Content 2");

      // Lesson 15 should not exist
      await expect(
        fs.access(
          path.join(tempContentDir, "lessons/15-browser-performance.md")
        )
      ).rejects.toThrow();
    });
  });

  describe("hand-edited title and lab kept on re-run", () => {
    it("preserves hand-edited title and lab when re-syncing", async () => {
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-01-JavaScript-Deep-Fundamentals.md"),
        "# Bài 1\n## Intro\nOriginal content\n",
        "utf8"
      );

      // First sync
      await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
      });

      // Hand-edit course.yaml
      const courseYamlPath = path.join(tempContentDir, "course.yaml");
      const yamlContent = await fs.readFile(courseYamlPath, "utf8");
      const doc = yaml.parseDocument(yamlContent);
      const levels = doc.get("levels") as yaml.YAMLSeq;
      const group0 = (levels.get(0) as yaml.YAMLMap)
        .get("groups") as yaml.YAMLSeq;
      const groupItem0 = group0.get(0) as yaml.YAMLMap;
      groupItem0.set("lessons", [
        {
          id: "01",
          title: "Custom Hand-Edited Title",
          file: "lessons/01-javascript-deep-fundamentals.md",
          format: "named",
          lab: "labs/01-sim.json",
        },
      ]);
      await fs.writeFile(courseYamlPath, doc.toString(), "utf8");

      // Modify source file content
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-01-JavaScript-Deep-Fundamentals.md"),
        "# Bài 1\n## Intro\nUpdated content\n",
        "utf8"
      );

      // Re-run sync
      const reResult = await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
      });

      expect(reResult.updated).toBe(1);

      // Verify hand-edited title and lab are retained
      const updatedYaml = await fs.readFile(courseYamlPath, "utf8");
      // Groups and lessons are written in block style, not `{ ... }` flow maps.
      expect(updatedYaml).not.toMatch(/- \{\s*id:/);
      const updatedDoc = yaml.parseDocument(updatedYaml);
      const parsedLevels = updatedDoc.get("levels") as yaml.YAMLSeq;
      const parsedGroup0 = (parsedLevels.get(0) as yaml.YAMLMap)
        .get("groups") as yaml.YAMLSeq;
      const lessons = (parsedGroup0.get(0) as yaml.YAMLMap).get(
        "lessons"
      ) as yaml.YAMLSeq;

      const lessonEntry = lessons.get(0) as yaml.YAMLMap;
      expect(lessonEntry.get("title")).toBe("Custom Hand-Edited Title");
      expect(lessonEntry.get("lab")).toBe("labs/01-sim.json");
      expect(lessonEntry.get("file")).toBe(
        "lessons/01-javascript-deep-fundamentals.md"
      );
    });
  });

  describe("unchanged files reported as unchanged", () => {
    it("reports unchanged files when content matches", async () => {
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-01-JavaScript-Deep-Fundamentals.md"),
        "# Bài 1\n## Intro\nExact same content\n",
        "utf8"
      );

      // First run: added
      const res1 = await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
      });
      expect(res1.added).toBe(1);
      expect(res1.unchanged).toBe(0);

      // Second run: unchanged
      const res2 = await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
      });
      expect(res2.added).toBe(0);
      expect(res2.updated).toBe(0);
      expect(res2.unchanged).toBe(1);
    });
  });

  describe("unknown group -> error", () => {
    it("throws an error when a lesson has no matching group in course.yaml", async () => {
      // Lesson 99 is outside any group range in course.yaml (max is 46)
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-99-Unknown-Lesson.md"),
        "# Bài 99\n## Intro\nContent\n",
        "utf8"
      );

      await expect(
        syncContent({
          source: tempSourceDir,
          contentDir: tempContentDir,
        })
      ).rejects.toThrow(/No group found in course\.yaml for lesson id "99"/);
    });

    it("throws directly from findMatchingGroup helper", () => {
      const dummyCourse = {
        version: 1,
        title: "Test",
        levels: [],
        capstones: [],
        resources: [],
        tabRules: { numbered: {}, named: [] },
      };
      expect(() => findMatchingGroup(dummyCourse, "99")).toThrow(
        /No group found in course\.yaml/
      );
    });
  });

  describe("comments and tabRules preserved", () => {
    it("preserves document comments and tabRules block intact", async () => {
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-01-JavaScript-Deep-Fundamentals.md"),
        "# Bài 1\n## Intro\nPreserve test\n",
        "utf8"
      );

      await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
      });

      const updatedYaml = await fs.readFile(
        path.join(tempContentDir, "course.yaml"),
        "utf8"
      );

      // Check top comment
      expect(updatedYaml).toContain("# Engineering Studio catalog");
      // Check tabRules comment
      expect(updatedYaml).toContain("# How a lesson's `##` sections map to the reader tabs");
      // Check tabRules block content
      expect(updatedYaml).toContain("tabRules:");
      expect(updatedYaml).toContain("quiz: [ 10 ]");
      expect(updatedYaml).toContain('pattern: "kiểm tra|quiz"');
    });
  });

  describe("dry-run writes nothing", () => {
    it("computes actions without modifying content directory or course.yaml", async () => {
      await fs.writeFile(
        path.join(tempSourceDir, "Bai-01-JavaScript-Deep-Fundamentals.md"),
        "# Bài 1\n## Intro\nDry run test\n",
        "utf8"
      );

      const beforeYaml = await fs.readFile(
        path.join(tempContentDir, "course.yaml"),
        "utf8"
      );

      const result = await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
        dryRun: true,
      });

      expect(result.added).toBe(1);

      // Verify file was NOT created
      await expect(
        fs.access(
          path.join(tempContentDir, "lessons/01-javascript-deep-fundamentals.md")
        )
      ).rejects.toThrow();

      // Verify course.yaml was NOT modified
      const afterYaml = await fs.readFile(
        path.join(tempContentDir, "course.yaml"),
        "utf8"
      );
      expect(afterYaml).toBe(beforeYaml);
    });
  });

  describe("extras: capstones and resources", () => {
    it("syncs capstones and resources when includeExtras is true", async () => {
      const capstoneDir = path.join(tempSourceDir, "CAPSTONE-PROJECTS");
      const resourceDir = path.join(tempSourceDir, "RESOURCES");
      await fs.mkdir(capstoneDir, { recursive: true });
      await fs.mkdir(resourceDir, { recursive: true });

      await fs.writeFile(
        path.join(
          capstoneDir,
          "Capstone-01-JavaScript-Runtime-Explorer.md"
        ),
        "# Capstone 01 — JavaScript Runtime Explorer\n## Intro\nCapstone content\n",
        "utf8"
      );

      await fs.writeFile(
        path.join(resourceDir, "ADR-Template.md"),
        "# ADR-NNN: Decision title\n## Status\nProposed\n",
        "utf8"
      );

      const result = await syncContent({
        source: tempSourceDir,
        contentDir: tempContentDir,
        includeExtras: true,
      });

      expect(result.added).toBe(2);

      // Verify files created
      const capstoneContent = await fs.readFile(
        path.join(
          tempContentDir,
          "capstones/01-javascript-runtime-explorer.md"
        ),
        "utf8"
      );
      expect(capstoneContent).toContain("Capstone content");

      const resourceContent = await fs.readFile(
        path.join(tempContentDir, "resources/adr-template.md"),
        "utf8"
      );
      expect(resourceContent).toContain("ADR-NNN");
    });
  });
});
