import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import yaml from "yaml";
import {
  CONTENT_DIR,
  type ContentEntry,
  type Course,
  type LessonEntry,
  parseCourse,
} from "@/modules/engineering-studio/catalog";
import { splitSections } from "@/modules/engineering-studio/lesson-sections";

export interface SyncOptions {
  source: string;
  from?: number;
  to?: number;
  contentDir?: string;
  dryRun?: boolean;
  includeExtras?: boolean;
}

export interface FileSyncReport {
  type: "lesson" | "capstone" | "resource";
  id: string;
  sourceFile: string;
  targetFile: string;
  status: "added" | "updated" | "unchanged" | "skipped";
  reason?: string;
}

export interface SyncResult {
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
  errors: string[];
  items: FileSyncReport[];
}

export function toKebabCase(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function detectFormat(markdown: string): "numbered" | "named" {
  const { sections } = splitSections(markdown);
  const foundNumbers = new Set<number>();
  for (const section of sections) {
    const match = section.heading.trim().match(/^(\d+)\./);
    if (match) {
      foundNumbers.add(parseInt(match[1], 10));
    }
  }

  for (let i = 1; i <= 14; i++) {
    if (!foundNumbers.has(i)) {
      return "named";
    }
  }

  return "numbered";
}

export function extractLessonTitle(
  h1: string | null,
  titlePart: string,
  format: "numbered" | "named"
): string {
  if (format === "numbered" && h1) {
    const match = h1.match(/^[#\s]*Bài\s+\d+\s*[—–-]\s*(.+)$/i);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
    const dashIdx = h1.search(/[—–-]/);
    if (dashIdx !== -1) {
      const rest = h1.slice(dashIdx + 1).trim();
      if (rest) {
        return rest;
      }
    }
  }

  return titlePart.replace(/-/g, " ").trim();
}

export function extractCapstoneTitle(
  h1: string | null,
  titlePart: string
): string {
  if (h1) {
    const match = h1.match(/^[#\s]*Capstone\s+\d+\s*[—–-]\s*(.+)$/i);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
    const dashIdx = h1.search(/[—–-]/);
    if (dashIdx !== -1) {
      const rest = h1.slice(dashIdx + 1).trim();
      if (rest) {
        return rest;
      }
    }
  }

  return titlePart.replace(/-/g, " ").trim();
}

export function extractResourceTitle(nameWithoutExt: string): string {
  return nameWithoutExt.replace(/-/g, " ").trim();
}

export function findMatchingGroup(
  course: Course,
  lessonId: string
): { levelIndex: number; groupIndex: number; groupId: string; range: string } {
  const idNum = parseInt(lessonId, 10);
  for (let l = 0; l < course.levels.length; l++) {
    const level = course.levels[l];
    for (let g = 0; g < level.groups.length; g++) {
      const group = level.groups[g];
      const match = group.range.match(/^(\d{2})-(\d{2})$/);
      if (match) {
        const min = parseInt(match[1], 10);
        const max = parseInt(match[2], 10);
        if (idNum >= min && idNum <= max) {
          return {
            levelIndex: l,
            groupIndex: g,
            groupId: group.id,
            range: group.range,
          };
        }
      }
    }
  }

  throw new Error(
    `No group found in course.yaml for lesson id "${lessonId}". Never invent groups.`
  );
}

async function collectFilesRecursively(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const subFiles = await collectFilesRecursively(fullPath);
      files.push(...subFiles);
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(fullPath);
    }
  }

  return files;
}

export async function syncContent(options: SyncOptions): Promise<SyncResult> {
  const contentDir = path.resolve(options.contentDir ?? CONTENT_DIR);
  const sourceDir = path.resolve(options.source);
  const dryRun = Boolean(options.dryRun);
  const includeExtras = Boolean(options.includeExtras);

  const courseYamlPath = path.join(contentDir, "course.yaml");
  const courseYamlRaw = await fs.readFile(courseYamlPath, "utf8");
  const course = parseCourse(courseYamlRaw);
  const doc = yaml.parseDocument(courseYamlRaw);

  const sourceFiles = await collectFilesRecursively(sourceDir);
  sourceFiles.sort((a, b) => a.localeCompare(b));

  const result: SyncResult = {
    added: 0,
    updated: 0,
    unchanged: 0,
    skipped: 0,
    errors: [],
    items: [],
  };

  // Map to collect existing lesson entries by ID for fast lookup and keeping hand-edits
  const existingLessonsById = new Map<string, LessonEntry>();
  for (const level of course.levels) {
    for (const group of level.groups) {
      for (const lesson of group.lessons) {
        existingLessonsById.set(lesson.id, lesson);
      }
    }
  }

  const existingCapstonesById = new Map<string, ContentEntry>();
  for (const capstone of course.capstones) {
    existingCapstonesById.set(capstone.id, capstone);
  }

  const existingResourcesById = new Map<string, ContentEntry>();
  for (const resource of course.resources) {
    existingResourcesById.set(resource.id, resource);
  }

  // Prepared new structures to write back
  const lessonsByGroupKey = new Map<string, Map<string, LessonEntry>>();
  for (const level of course.levels) {
    for (const group of level.groups) {
      const groupKey = `${level.id}/${group.id}`;
      const groupMap = new Map<string, LessonEntry>();
      for (const lesson of group.lessons) {
        groupMap.set(lesson.id, { ...lesson });
      }
      lessonsByGroupKey.set(groupKey, groupMap);
    }
  }

  const capstonesMap = new Map<string, ContentEntry>();
  for (const capstone of course.capstones) {
    capstonesMap.set(capstone.id, { ...capstone });
  }

  const resourcesMap = new Map<string, ContentEntry>();
  for (const resource of course.resources) {
    resourcesMap.set(resource.id, { ...resource });
  }

  for (const filePath of sourceFiles) {
    const filename = path.basename(filePath);

    // 1. Check lesson
    const lessonMatch = filename.match(/^Bai-(\d+)-(.+)\.md$/i);
    if (lessonMatch) {
      const lessonNumber = parseInt(lessonMatch[1], 10);
      const lessonId = String(lessonNumber).padStart(2, "0");
      const titlePart = lessonMatch[2];

      if (options.from !== undefined && lessonNumber < options.from) {
        result.skipped++;
        result.items.push({
          type: "lesson",
          id: lessonId,
          sourceFile: filePath,
          targetFile: "",
          status: "skipped",
          reason: `Lesson ${lessonNumber} < --from ${options.from}`,
        });
        continue;
      }
      if (options.to !== undefined && lessonNumber > options.to) {
        result.skipped++;
        result.items.push({
          type: "lesson",
          id: lessonId,
          sourceFile: filePath,
          targetFile: "",
          status: "skipped",
          reason: `Lesson ${lessonNumber} > --to ${options.to}`,
        });
        continue;
      }

      // Find matching group in course.yaml
      const groupInfo = findMatchingGroup(course, lessonId);
      const groupKey = `${course.levels[groupInfo.levelIndex].id}/${groupInfo.groupId}`;

      const rawContent = await fs.readFile(filePath, "utf8");
      const normalizedContent = rawContent.replace(/\r\n/g, "\n");
      const targetRelPath = `lessons/${lessonId}-${toKebabCase(titlePart)}.md`;
      const targetAbsPath = path.join(contentDir, targetRelPath);

      let status: "added" | "updated" | "unchanged" = "added";
      try {
        const existingContent = await fs.readFile(targetAbsPath, "utf8");
        status = existingContent === normalizedContent ? "unchanged" : "updated";
      } catch {
        status = "added";
      }

      if (!dryRun && status !== "unchanged") {
        await fs.mkdir(path.dirname(targetAbsPath), { recursive: true });
        await fs.writeFile(targetAbsPath, normalizedContent, "utf8");
      }

      if (status === "added") result.added++;
      else if (status === "updated") result.updated++;
      else result.unchanged++;

      result.items.push({
        type: "lesson",
        id: lessonId,
        sourceFile: filePath,
        targetFile: targetRelPath,
        status,
      });

      const format = detectFormat(normalizedContent);
      const existingEntry = existingLessonsById.get(lessonId);

      const title = existingEntry?.title
        ? existingEntry.title
        : extractLessonTitle(
            splitSections(normalizedContent).title,
            titlePart,
            format
          );

      const entry: LessonEntry = {
        id: lessonId,
        title,
        file: targetRelPath,
        format,
      };
      if (existingEntry?.lab) {
        entry.lab = existingEntry.lab;
      }
      if (existingEntry?.summary) {
        entry.summary = existingEntry.summary;
      }

      // Ensure this lesson is removed from any other group if previously misplaced
      for (const [key, gMap] of lessonsByGroupKey.entries()) {
        if (key !== groupKey) {
          gMap.delete(lessonId);
        }
      }

      const currentGroupMap = lessonsByGroupKey.get(groupKey);
      if (currentGroupMap) {
        currentGroupMap.set(lessonId, entry);
      }
      continue;
    }

    if (!includeExtras) {
      continue;
    }

    // 2. Check capstone
    const capstoneMatch = filename.match(/^Capstone-(\d+)-(.+)\.md$/i);
    if (capstoneMatch) {
      const capstoneId = String(parseInt(capstoneMatch[1], 10)).padStart(2, "0");
      const titlePart = capstoneMatch[2];
      const rawContent = await fs.readFile(filePath, "utf8");
      const normalizedContent = rawContent.replace(/\r\n/g, "\n");
      const targetRelPath = `capstones/${capstoneId}-${toKebabCase(titlePart)}.md`;
      const targetAbsPath = path.join(contentDir, targetRelPath);

      let status: "added" | "updated" | "unchanged" = "added";
      try {
        const existingContent = await fs.readFile(targetAbsPath, "utf8");
        status = existingContent === normalizedContent ? "unchanged" : "updated";
      } catch {
        status = "added";
      }

      if (!dryRun && status !== "unchanged") {
        await fs.mkdir(path.dirname(targetAbsPath), { recursive: true });
        await fs.writeFile(targetAbsPath, normalizedContent, "utf8");
      }

      if (status === "added") result.added++;
      else if (status === "updated") result.updated++;
      else result.unchanged++;

      result.items.push({
        type: "capstone",
        id: capstoneId,
        sourceFile: filePath,
        targetFile: targetRelPath,
        status,
      });

      const existingEntry = existingCapstonesById.get(capstoneId);
      const title = existingEntry?.title
        ? existingEntry.title
        : extractCapstoneTitle(
            splitSections(normalizedContent).title,
            titlePart
          );

      capstonesMap.set(capstoneId, {
        id: capstoneId,
        title,
        file: targetRelPath,
      });
      continue;
    }

    // 3. Check resource
    const parentDir = path.basename(path.dirname(filePath)).toUpperCase();
    if (parentDir === "RESOURCES") {
      const nameWithoutExt = path.basename(filePath, ".md");
      const resourceId = toKebabCase(nameWithoutExt);
      const rawContent = await fs.readFile(filePath, "utf8");
      const normalizedContent = rawContent.replace(/\r\n/g, "\n");
      const targetRelPath = `resources/${resourceId}.md`;
      const targetAbsPath = path.join(contentDir, targetRelPath);

      let status: "added" | "updated" | "unchanged" = "added";
      try {
        const existingContent = await fs.readFile(targetAbsPath, "utf8");
        status = existingContent === normalizedContent ? "unchanged" : "updated";
      } catch {
        status = "added";
      }

      if (!dryRun && status !== "unchanged") {
        await fs.mkdir(path.dirname(targetAbsPath), { recursive: true });
        await fs.writeFile(targetAbsPath, normalizedContent, "utf8");
      }

      if (status === "added") result.added++;
      else if (status === "updated") result.updated++;
      else result.unchanged++;

      result.items.push({
        type: "resource",
        id: resourceId,
        sourceFile: filePath,
        targetFile: targetRelPath,
        status,
      });

      const existingEntry = existingResourcesById.get(resourceId);
      const title = existingEntry?.title
        ? existingEntry.title
        : extractResourceTitle(nameWithoutExt);

      resourcesMap.set(resourceId, {
        id: resourceId,
        title,
        file: targetRelPath,
      });
      continue;
    }
  }

  // Update doc with Document API
  const levelsSeq = doc.get("levels") as yaml.YAMLSeq;
  for (let l = 0; l < levelsSeq.items.length; l++) {
    const levelMap = levelsSeq.get(l) as yaml.YAMLMap;
    const levelId = levelMap.get("id") as string;
    const groupsSeq = levelMap.get("groups") as yaml.YAMLSeq;

    for (let g = 0; g < groupsSeq.items.length; g++) {
      const groupMap = groupsSeq.get(g) as yaml.YAMLMap;
      const groupId = groupMap.get("id") as string;
      const groupKey = `${levelId}/${groupId}`;
      const groupLessons = Array.from(
        lessonsByGroupKey.get(groupKey)?.values() ?? []
      );
      groupLessons.sort((a, b) => a.id.localeCompare(b.id));

      // Block style keeps course.yaml easy to edit by hand.
      groupMap.flow = false;
      groupMap.set("lessons", doc.createNode(groupLessons));
    }
  }

  if (includeExtras) {
    const sortedCapstones = Array.from(capstonesMap.values()).sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    const sortedResources = Array.from(resourcesMap.values()).sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    doc.set("capstones", doc.createNode(sortedCapstones));
    doc.set("resources", doc.createNode(sortedResources));
  }

  const updatedYamlText = doc.toString();

  // Validate the generated yaml against course schema
  parseCourse(updatedYamlText);

  if (!dryRun) {
    await fs.writeFile(courseYamlPath, updatedYamlText, "utf8");
  }

  return result;
}

export function parseArgs(args: string[]): SyncOptions {
  let source = "";
  let from: number | undefined;
  let to: number | undefined;
  let contentDir: string | undefined;
  let dryRun = false;
  let includeExtras = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--source") {
      source = args[++i];
    } else if (arg.startsWith("--source=")) {
      source = arg.slice("--source=".length);
    } else if (arg === "--from") {
      from = parseInt(args[++i], 10);
    } else if (arg.startsWith("--from=")) {
      from = parseInt(arg.slice("--from=".length), 10);
    } else if (arg === "--to") {
      to = parseInt(args[++i], 10);
    } else if (arg.startsWith("--to=")) {
      to = parseInt(arg.slice("--to=".length), 10);
    } else if (arg === "--content-dir") {
      contentDir = args[++i];
    } else if (arg.startsWith("--content-dir=")) {
      contentDir = arg.slice("--content-dir=".length);
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--include-extras") {
      includeExtras = true;
    }
  }

  if (!source) {
    throw new Error("Missing required argument: --source <dir>");
  }

  return { source, from, to, contentDir, dryRun, includeExtras };
}

export function printSummaryTable(result: SyncResult, dryRun?: boolean): void {
  if (dryRun) {
    console.log("\n[DRY RUN] No files were written to disk.\n");
  }
  console.log("Sync Summary:");
  console.table([
    { Status: "Added", Count: result.added },
    { Status: "Updated", Count: result.updated },
    { Status: "Unchanged", Count: result.unchanged },
    { Status: "Skipped", Count: result.skipped },
  ]);

  if (result.errors.length > 0) {
    console.error(`\nEncountered ${result.errors.length} error(s):`);
    for (const err of result.errors) {
      console.error(` - ${err}`);
    }
  }
}

export async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const result = await syncContent(options);
  printSummaryTable(result, options.dryRun);
  if (result.errors.length > 0) {
    process.exit(1);
  }
}

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedFile && currentFile === invokedFile) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
