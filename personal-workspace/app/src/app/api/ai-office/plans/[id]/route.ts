import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyPlanAccess,
} from "@/modules/ai-office/access"
import { prisma } from "@/server/db"
import { DEFAULT_ARTIFACTS_ROOT, readArtifact } from "@/modules/ai-office/artifacts"
import { runHostCommand } from "@/modules/ai-office/process"

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyPlanAccess(id, auth.user)
  if (access.error) return access.error

  const plan = await prisma.aiOfficePlan.findUnique({
    where: { id },
    include: {
      request: true,
      tasks: {
        orderBy: { key: "asc" },
      },
      artifacts: true,
    },
  })

  if (!plan) {
    return Response.json(
      { ok: false, error: "Plan not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  if (req.nextUrl.searchParams.get("runAll") === "1") {
    const project = await prisma.aiOfficeProject.findUniqueOrThrow({
      where: { id: plan.request.projectId },
      select: { repoRoot: true, defaultBranch: true },
    })
    const dependencies = await prisma.aiOfficeTaskDependency.findMany({
      where: { task: { planId: id } },
      select: {
        taskId: true,
        dependsOnTask: { select: { id: true, key: true, title: true, state: true } },
      },
    })
    const mergedById = new Map<string, Promise<boolean>>()
    async function isMerged(taskId: string) {
      const receiptPath = `${taskId}/git/git-receipt.json`
      const receipt = await prisma.aiOfficeArtifact.findFirst({
        where: { taskId, path: receiptPath },
        orderBy: { createdAt: "desc" },
        select: { sha256: true },
      })
      if (!receipt) return false
      try {
        const { content } = await readArtifact(DEFAULT_ARTIFACTS_ROOT, receiptPath, receipt.sha256)
        const { sha } = JSON.parse(content)
        if (typeof sha !== "string" || !/^[a-f0-9]{40}$/i.test(sha)) return false
        const result = await runHostCommand(
          "git",
          ["merge-base", "--is-ancestor", sha, `refs/heads/${project.defaultBranch}`],
          { cwd: project.repoRoot, timeoutMs: 3000 }
        )
        return result.exitCode === 0
      } catch {
        return false
      }
    }

    const tasks = await Promise.all(plan.tasks.map(async (task) => ({
      ...task,
      dependencies: await Promise.all(dependencies.filter((item) => item.taskId === task.id).map(async ({ dependsOnTask }) => {
        if (task.state === "APPROVED" && dependsOnTask.state === "COMPLETED" && !mergedById.has(dependsOnTask.id)) {
          mergedById.set(dependsOnTask.id, isMerged(dependsOnTask.id))
        }
        return { dependsOnTask: { ...dependsOnTask, merged: await mergedById.get(dependsOnTask.id) ?? false } }
      })),
    })))
    return Response.json({ ok: true, data: { ...plan, tasks } })
  }

  return Response.json({ ok: true, data: plan })
}
