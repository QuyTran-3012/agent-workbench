import fs from "node:fs/promises";
import path from "node:path";
import yaml from "yaml";
import { z } from "zod";

export const CONTENT_DIR = path.join(process.cwd(), "content", "engineering-studio");

export type TabId = "content" | "code" | "practice" | "quiz" | "references";
export const TAB_IDS: readonly TabId[] = [
  "content",
  "code",
  "practice",
  "quiz",
  "references",
] as const;

const relativePathSchema = z
  .string()
  .min(1, "Path cannot be empty")
  .refine(
    (val) =>
      !val.includes("..") &&
      !path.isAbsolute(val) &&
      !val.startsWith("/") &&
      !val.startsWith("\\"),
    { message: "Path must be a relative path without .." }
  );

export const LessonEntrySchema = z.object({
  id: z.string().regex(/^\d{2}$/, "Lesson id must match /^\\d{2}$/"),
  title: z.string().min(1, "Title cannot be empty"),
  file: relativePathSchema,
  format: z.enum(["numbered", "named"]),
  lab: relativePathSchema.optional(),
  summary: z.string().optional(),
});
export type LessonEntry = z.infer<typeof LessonEntrySchema>;

export const GroupSchema = z.object({
  id: z.string().min(1, "Group id cannot be empty"),
  numeral: z.string().min(1, "Numeral cannot be empty"),
  title: z.string().min(1, "Group title cannot be empty"),
  range: z.string().regex(/^\d{2}-\d{2}$/, "Group range must match /^\\d{2}-\\d{2}$/"),
  lessons: z.array(LessonEntrySchema),
});
export type Group = z.infer<typeof GroupSchema>;

export const LevelSchema = z.object({
  id: z.string().min(1, "Level id cannot be empty"),
  title: z.string().min(1, "Level title cannot be empty"),
  groups: z.array(GroupSchema),
});
export type Level = z.infer<typeof LevelSchema>;

export const ContentEntrySchema = z.object({
  id: z.string().min(1, "Content entry id cannot be empty"),
  title: z.string().min(1, "Content entry title cannot be empty"),
  file: relativePathSchema,
});
export type ContentEntry = z.infer<typeof ContentEntrySchema>;

export const TabRulesSchema = z.object({
  numbered: z
    .object({
      code: z.array(z.number()).optional(),
      practice: z.array(z.number()).optional(),
      quiz: z.array(z.number()).optional(),
      references: z.array(z.number()).optional(),
    })
    .default({}),
  named: z.array(
    z.object({
      tab: z.enum(["content", "code", "practice", "quiz", "references"]),
      pattern: z.string().min(1, "Pattern cannot be empty"),
    })
  ),
});
export type TabRules = z.infer<typeof TabRulesSchema>;

export const CourseSchema = z.object({
  version: z.number(),
  title: z.string().min(1, "Course title cannot be empty"),
  levels: z.array(LevelSchema),
  capstones: z.array(ContentEntrySchema).default([]),
  resources: z.array(ContentEntrySchema).default([]),
  tabRules: TabRulesSchema,
});
export type Course = z.infer<typeof CourseSchema>;

export function parseCourse(yamlText: string): Course {
  let raw: unknown;
  try {
    raw = yaml.parse(yamlText);
  } catch (err) {
    throw new Error(`Failed to parse course YAML: ${(err as Error).message}`);
  }

  const parsed = CourseSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const badPath = issue.path.length > 0 ? issue.path.join(".") : "root";
    throw new Error(`Invalid course schema at ${badPath}: ${issue.message}`);
  }

  const course = parsed.data;

  const seenIds = new Set<string>();
  course.levels.forEach((level, levelIdx) => {
    level.groups.forEach((group, groupIdx) => {
      const rangeMatch = group.range.match(/^(\d{2})-(\d{2})$/);
      const min = rangeMatch ? parseInt(rangeMatch[1], 10) : 0;
      const max = rangeMatch ? parseInt(rangeMatch[2], 10) : 99;

      group.lessons.forEach((lesson, lessonIdx) => {
        const badPath = `levels.${levelIdx}.groups.${groupIdx}.lessons.${lessonIdx}.id`;
        if (seenIds.has(lesson.id)) {
          throw new Error(`Duplicate lesson id "${lesson.id}" at ${badPath}`);
        }
        seenIds.add(lesson.id);

        const idNum = parseInt(lesson.id, 10);
        if (idNum < min || idNum > max) {
          throw new Error(
            `Lesson id "${lesson.id}" at ${badPath} is outside group range "${group.range}"`
          );
        }
      });
    });
  });

  return course;
}

export async function loadCourse(rootDir = CONTENT_DIR): Promise<Course> {
  const filePath = path.join(rootDir, "course.yaml");
  const content = await fs.readFile(filePath, "utf8");
  return parseCourse(content);
}

export function listLessons(
  course: Course
): Array<LessonEntry & { levelId: string; groupId: string }> {
  const result: Array<LessonEntry & { levelId: string; groupId: string }> = [];
  for (const level of course.levels) {
    for (const group of level.groups) {
      for (const lesson of group.lessons) {
        result.push({
          ...lesson,
          levelId: level.id,
          groupId: group.id,
        });
      }
    }
  }
  return result;
}

export function findLesson(
  course: Course,
  id: string
): (LessonEntry & { levelId: string; groupId: string }) | undefined {
  return listLessons(course).find((lesson) => lesson.id === id);
}

export function getNeighbors(
  course: Course,
  id: string
): { prev?: LessonEntry; next?: LessonEntry } {
  const lessons = listLessons(course);
  const index = lessons.findIndex((lesson) => lesson.id === id);
  if (index === -1) {
    return {};
  }
  return {
    prev: index > 0 ? lessons[index - 1] : undefined,
    next: index < lessons.length - 1 ? lessons[index + 1] : undefined,
  };
}

export async function readContentFile(
  relPath: string,
  rootDir = CONTENT_DIR
): Promise<string> {
  const rootAbsolute = path.resolve(rootDir);
  const resolved = path.resolve(rootAbsolute, relPath);
  const relative = path.relative(rootAbsolute, resolved);

  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    resolved === rootAbsolute
  ) {
    throw new Error(`Path traversal detected: "${relPath}" escapes "${rootDir}"`);
  }

  return fs.readFile(resolved, "utf8");
}
