import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONTENT_DIR, listLessons, loadCourse } from "./catalog";
import { QuizSchema } from "./quiz/schema";
import { ExamplesFileSchema } from "./examples/schema";
import { parseLabManifest } from "./lab/manifest";

function listJsonFiles(subDir: string): string[] {
  const dirPath = path.join(CONTENT_DIR, subDir);
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  return fs
    .readdirSync(dirPath)
    .filter((file) => file.endsWith(".json"))
    .map((file) => path.join(dirPath, file));
}

function extractLessonIdFromFileName(filePath: string): string {
  const baseName = path.basename(filePath, ".json");
  const match = baseName.match(/^(\d{2})/);
  if (!match) {
    throw new Error(`File name ${baseName} must start with 2-digit lessonId`);
  }
  return match[1];
}

const quizFiles = listJsonFiles("quizzes");
const exampleFiles = listJsonFiles("examples");
const labFiles = listJsonFiles("labs");

describe("content pilot validation", () => {
  it("sentinel: content pilot test runner is active", () => {
    expect(true).toBe(true);
  });

  describe("quizzes validation", () => {
    if (quizFiles.length === 0) {
      it("no quiz files found (passed)", () => {
        expect(quizFiles.length).toBe(0);
      });
    } else {
      it.each(quizFiles)("validates quiz file: %s", (filePath) => {
        const expectedLessonId = extractLessonIdFromFileName(filePath);
        const raw = fs.readFileSync(filePath, "utf-8");
        const json = JSON.parse(raw);
        const quiz = QuizSchema.parse(json);
        expect(quiz.lessonId).toBe(expectedLessonId);
      });
    }
  });

  describe("examples validation", () => {
    if (exampleFiles.length === 0) {
      it("no example files found (passed)", () => {
        expect(exampleFiles.length).toBe(0);
      });
    } else {
      it.each(exampleFiles)("validates example file: %s", (filePath) => {
        const expectedLessonId = extractLessonIdFromFileName(filePath);
        const raw = fs.readFileSync(filePath, "utf-8");
        const json = JSON.parse(raw);
        const file = ExamplesFileSchema.parse(json);
        expect(file.lessonId).toBe(expectedLessonId);
      });
    }
  });

  describe("labs validation", () => {
    if (labFiles.length === 0) {
      it("no lab files found (passed)", () => {
        expect(labFiles.length).toBe(0);
      });
    } else {
      it.each(labFiles)("validates lab file: %s", (filePath) => {
        const expectedLessonId = extractLessonIdFromFileName(filePath);
        const raw = fs.readFileSync(filePath, "utf-8");
        const json = JSON.parse(raw);
        const manifest = parseLabManifest(json);
        expect(manifest.lessonId).toBe(expectedLessonId);
      });
    }
  });

  describe("course.yaml lab paths validation", () => {
    it("checks every lab path in course.yaml points to an existing valid manifest", async () => {
      const course = await loadCourse(CONTENT_DIR);
      const lessons = listLessons(course);
      const lessonsWithLab = lessons.filter((l) => Boolean(l.lab));

      for (const lesson of lessonsWithLab) {
        const labRelativePath = lesson.lab as string;
        const labFullPath = path.join(CONTENT_DIR, labRelativePath);

        expect(
          fs.existsSync(labFullPath),
          `Lab file for lesson ${lesson.id} does not exist at ${labFullPath}`
        ).toBe(true);

        const raw = fs.readFileSync(labFullPath, "utf-8");
        const json = JSON.parse(raw);
        const manifest = parseLabManifest(json);
        expect(manifest.lessonId).toBe(lesson.id);
      }
    });

    it("every lesson in course.yaml has a lab", async () => {
      const course = await loadCourse(CONTENT_DIR);
      const missing = listLessons(course)
        .filter((l) => !l.lab)
        .map((l) => l.id);
      expect(missing, `Lessons without lab: ${missing.join(", ")}`).toEqual([]);
    });
  });
});
