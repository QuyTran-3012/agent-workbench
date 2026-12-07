import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONTENT_DIR,
  findLesson,
  getNeighbors,
  LessonEntrySchema,
  listLessons,
  loadCourse,
  parseCourse,
  readContentFile,
  TAB_IDS,
} from "./catalog";

const FIXTURES_DIR = path.join(__dirname, "__fixtures__");

describe("catalog", () => {
  it("defines TAB_IDS in the required order", () => {
    expect(TAB_IDS).toEqual(["content", "code", "practice", "quiz", "references"]);
  });

  describe("parseCourse", () => {
    it("parses valid course yaml correctly", async () => {
      const yamlText = await fs.readFile(path.join(FIXTURES_DIR, "mini-course.yaml"), "utf8");
      const course = parseCourse(yamlText);

      expect(course.version).toBe(1);
      expect(course.title).toBe("Engineering Master Course Mini");
      expect(course.levels).toHaveLength(2);
      expect(course.levels[0].groups).toHaveLength(2);
      expect(course.capstones).toHaveLength(1);
      expect(course.resources).toHaveLength(1);
      expect(course.tabRules.numbered.code).toEqual([4]);
      expect(course.tabRules.named).toHaveLength(4);
    });

    it("accepts a lesson entry with and without an optional summary", () => {
      const base = { id: "01", title: "T", file: "lessons/01.md", format: "named" as const };
      expect(LessonEntrySchema.parse(base).summary).toBeUndefined();
      expect(LessonEntrySchema.parse({ ...base, summary: "One line." }).summary).toBe("One line.");
    });

    it("throws an error naming bad path when zod schema validation fails", () => {
      const invalidYaml = `
version: 1
title: Test Course
levels:
  - id: level-1
    title: Level 1
    groups:
      - id: group-1
        numeral: I
        title: Group 1
        range: "01-03"
        lessons:
          - id: "1" # invalid, must be 2 digits
            title: Lesson 1
            file: lessons/01.md
            format: named
tabRules:
  numbered: {}
  named: []
`;
      expect(() => parseCourse(invalidYaml)).toThrowError(/levels\.0\.groups\.0\.lessons\.0\.id/);
    });

    it("throws an error naming bad path for invalid group range format", () => {
      const invalidYaml = `
version: 1
title: Test Course
levels:
  - id: level-1
    title: Level 1
    groups:
      - id: group-1
        numeral: I
        title: Group 1
        range: "1-3" # invalid range format
        lessons: []
tabRules:
  numbered: {}
  named: []
`;
      expect(() => parseCourse(invalidYaml)).toThrowError(/levels\.0\.groups\.0\.range/);
    });

    it("throws an error when file path contains traversal (..)", () => {
      const invalidYaml = `
version: 1
title: Test Course
levels:
  - id: level-1
    title: Level 1
    groups:
      - id: group-1
        numeral: I
        title: Group 1
        range: "01-03"
        lessons:
          - id: "01"
            title: Lesson 1
            file: "../secret.md"
            format: named
tabRules:
  numbered: {}
  named: []
`;
      expect(() => parseCourse(invalidYaml)).toThrowError(/levels\.0\.groups\.0\.lessons\.0\.file/);
    });

    it("throws an error on duplicate lesson id across the whole course", () => {
      const duplicateYaml = `
version: 1
title: Test Course
levels:
  - id: level-1
    title: Level 1
    groups:
      - id: group-1
        numeral: I
        title: Group 1
        range: "01-03"
        lessons:
          - id: "01"
            title: Lesson 1
            file: lessons/01.md
            format: named
          - id: "02"
            title: Lesson 2
            file: lessons/02.md
            format: named
  - id: level-2
    title: Level 2
    groups:
      - id: group-2
        numeral: II
        title: Group 2
        range: "01-05"
        lessons:
          - id: "01" # duplicate id
            title: Another Lesson 1
            file: lessons/01-dup.md
            format: named
tabRules:
  numbered: {}
  named: []
`;
      expect(() => parseCourse(duplicateYaml)).toThrowError(/Duplicate lesson id "01" at levels\.1\.groups\.0\.lessons\.0\.id/);
    });

    it("throws an error when a lesson id is outside its group range", () => {
      const outOfRangeYaml = `
version: 1
title: Test Course
levels:
  - id: level-1
    title: Level 1
    groups:
      - id: group-1
        numeral: I
        title: Group 1
        range: "01-03"
        lessons:
          - id: "05" # outside 01-03
            title: Lesson 5
            file: lessons/05.md
            format: named
tabRules:
  numbered: {}
  named: []
`;
      expect(() => parseCourse(outOfRangeYaml)).toThrowError(
        /Lesson id "05" at levels\.0\.groups\.0\.lessons\.0\.id is outside group range "01-03"/
      );
    });
  });

  describe("loadCourse", () => {
    it("loads real course.yaml from CONTENT_DIR", async () => {
      const course = await loadCourse(CONTENT_DIR);
      expect(course.version).toBe(1);
      expect(course.title).toBe("Engineering Master Course");
      expect(course.levels.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe("listLessons", () => {
    it("lists all lessons in catalog order with levelId and groupId", async () => {
      const yamlText = await fs.readFile(path.join(FIXTURES_DIR, "mini-course.yaml"), "utf8");
      const course = parseCourse(yamlText);
      const lessons = listLessons(course);

      expect(lessons).toHaveLength(5);
      expect(lessons[0]).toEqual({
        id: "01",
        title: "JavaScript Deep Fundamentals",
        file: "lessons/01-javascript-deep-fundamentals.md",
        format: "named",
        levelId: "senior-frontend",
        groupId: "javascript-browser",
      });
      expect(lessons[1].id).toBe("02");
      expect(lessons[2].id).toBe("04");
      expect(lessons[2].groupId).toBe("frontend-core");
      expect(lessons[3].id).toBe("15");
      expect(lessons[3].levelId).toBe("advanced-engineering");
      expect(lessons[3].groupId).toBe("advanced-frontend");
      expect(lessons[4].id).toBe("16");
    });
  });

  describe("findLesson", () => {
    it("returns the lesson matching id or undefined if missing", async () => {
      const yamlText = await fs.readFile(path.join(FIXTURES_DIR, "mini-course.yaml"), "utf8");
      const course = parseCourse(yamlText);

      const found = findLesson(course, "15");
      expect(found).toBeDefined();
      expect(found?.id).toBe("15");
      expect(found?.title).toBe("Event-Driven Architecture");
      expect(found?.levelId).toBe("advanced-engineering");
      expect(found?.groupId).toBe("advanced-frontend");

      expect(findLesson(course, "99")).toBeUndefined();
    });
  });

  describe("getNeighbors", () => {
    it("returns correct neighbors across group and level boundaries", async () => {
      const yamlText = await fs.readFile(path.join(FIXTURES_DIR, "mini-course.yaml"), "utf8");
      const course = parseCourse(yamlText);

      // First lesson: no prev
      const first = getNeighbors(course, "01");
      expect(first.prev).toBeUndefined();
      expect(first.next?.id).toBe("02");

      // Across group boundary: 02 (group 1) -> 04 (group 2)
      const acrossGroup = getNeighbors(course, "02");
      expect(acrossGroup.prev?.id).toBe("01");
      expect(acrossGroup.next?.id).toBe("04");

      // Across level boundary: 04 (level 1) -> 15 (level 2)
      const acrossLevel = getNeighbors(course, "04");
      expect(acrossLevel.prev?.id).toBe("02");
      expect(acrossLevel.next?.id).toBe("15");

      // Last lesson: no next
      const last = getNeighbors(course, "16");
      expect(last.prev?.id).toBe("15");
      expect(last.next).toBeUndefined();

      // Unknown id: empty neighbors
      expect(getNeighbors(course, "99")).toEqual({});
    });
  });

  describe("readContentFile", () => {
    it("reads a valid relative file inside rootDir", async () => {
      const content = await readContentFile("mini-course.yaml", FIXTURES_DIR);
      expect(content).toContain("Engineering Master Course Mini");
    });

    it("throws traversal guard error when path attempts to escape rootDir", async () => {
      await expect(readContentFile("../outside.txt", FIXTURES_DIR)).rejects.toThrowError(
        /Path traversal detected/
      );
      await expect(readContentFile("../../etc/passwd", FIXTURES_DIR)).rejects.toThrowError(
        /Path traversal detected/
      );
      await expect(readContentFile("/etc/passwd", FIXTURES_DIR)).rejects.toThrowError(
        /Path traversal detected/
      );
    });
  });
});
