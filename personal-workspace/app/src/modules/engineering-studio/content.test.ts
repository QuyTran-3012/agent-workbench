import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONTENT_DIR, listLessons, loadCourse } from "./catalog";
import { parseLabManifest } from "./lab/manifest";

describe("real content/engineering-studio validation", () => {
  it("parses course.yaml and validates all referenced files, balanced code fences, and lab manifests", async () => {
    // 1. Validate course.yaml parses successfully
    const course = await loadCourse(CONTENT_DIR);
    expect(course).toBeDefined();
    expect(course.title).toBeTruthy();
    expect(course.levels.length).toBeGreaterThan(0);

    // 2. Validate all lessons (with zero lessons in catalog, loop passes)
    const lessons = listLessons(course);
    for (const lesson of lessons) {
      // 2a. Every lesson file exists
      const lessonPath = path.join(CONTENT_DIR, lesson.file);
      const fileStat = await fs.stat(lessonPath);
      expect(fileStat.isFile()).toBe(true);

      // 2b. Balanced code fences (even count of lines starting with ```)
      const content = await fs.readFile(lessonPath, "utf8");
      const fenceLines = content
        .split("\n")
        .filter((line) => line.trimStart().startsWith("```"));
      expect(fenceLines.length % 2).toBe(0);

      // 2c. If lab manifest is specified, verify it exists and parses with parseLabManifest
      if (lesson.lab) {
        const labPath = path.join(CONTENT_DIR, lesson.lab);
        const labStat = await fs.stat(labPath);
        expect(labStat.isFile()).toBe(true);

        const labContent = await fs.readFile(labPath, "utf8");
        const labJson = JSON.parse(labContent);
        const manifest = parseLabManifest(labJson);
        expect(manifest.lessonId).toBe(lesson.id);
      }
    }

    // 3. Validate all capstones if any
    for (const capstone of course.capstones) {
      const capstonePath = path.join(CONTENT_DIR, capstone.file);
      const capstoneStat = await fs.stat(capstonePath);
      expect(capstoneStat.isFile()).toBe(true);
    }

    // 4. Validate all resources if any
    for (const resource of course.resources) {
      const resourcePath = path.join(CONTENT_DIR, resource.file);
      const resourceStat = await fs.stat(resourcePath);
      expect(resourceStat.isFile()).toBe(true);
    }
  });
});
