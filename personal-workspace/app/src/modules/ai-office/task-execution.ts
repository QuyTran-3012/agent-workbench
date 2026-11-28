import path from "node:path"
import { stat } from "node:fs/promises"
import type { PrismaTransactionClient } from "./events"
import { assertSafeArtifactPath, assertNoSymlinks, readArtifact } from "./artifacts"
import { parseAndValidateTasksJson, type TaskPlanItem } from "./validation"

export async function loadTaskExecution(
  db: PrismaTransactionClient,
  plan: { id: string; artifactDir?: string | null },
  task: { key: string; title: string }
): Promise<TaskPlanItem | undefined> {
  if (!plan.artifactDir) return
  const file = path.join(plan.artifactDir, "tasks.json")
  const record = await db.aiOfficeArtifact.findFirst({
    where: { planId: plan.id, path: file },
    select: { sha256: true },
  })
  if (!record) return
  const { content } = await readArtifact(plan.artifactDir, "tasks.json", record.sha256)
  return matchTaskItem(parseAndValidateTasksJson(content), task)
}

export function matchTaskItem(
  tasks: TaskPlanItem[],
  task: { key: string; title: string }
): TaskPlanItem | undefined {
  const exact = tasks.find(({ key, title }) => key === task.key && title === task.title)
  if (exact) return exact
  // Planning can remap the generated key to avoid conflicts with older tasks.
  const sameTitle = tasks.filter(({ title }) => title === task.title)
  if (sameTitle.length === 1) return sameTitle[0]
}

/**
 * Plans write app paths from the repo root (like allowedFiles), e.g. "mekong-contractors/app",
 * while stages resolve them inside the project folder. Strips the project prefix when present
 * so both spellings work; "mekong-contractors" alone maps to ".".
 */
export function projectRelativeAppDir(projectDir: string, appDir: string): string {
  const prefix = projectDir.replace(/\/+$/, "")
  const dir = appDir.replace(/^\.\//, "").replace(/\/+$/, "")
  if (!prefix) return dir || "."
  if (dir === prefix) return "."
  if (dir.startsWith(`${prefix}/`)) return dir.slice(prefix.length + 1)
  return dir || "."
}

export async function resolveTaskDirectory(worktree: string, relative: string): Promise<string> {
  if (relative === ".") return worktree
  const dir = assertSafeArtifactPath(worktree, relative)
  await assertNoSymlinks(dir, worktree)
  if (!(await stat(dir)).isDirectory()) throw new Error(`Expected an app directory: ${relative}`)
  return dir
}
