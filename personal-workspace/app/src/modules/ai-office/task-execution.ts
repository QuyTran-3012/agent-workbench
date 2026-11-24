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

export async function resolveTaskDirectory(worktree: string, relative: string): Promise<string> {
  if (relative === ".") return worktree
  const dir = assertSafeArtifactPath(worktree, relative)
  await assertNoSymlinks(dir, worktree)
  if (!(await stat(dir)).isDirectory()) throw new Error(`Expected an app directory: ${relative}`)
  return dir
}
