import "server-only"

import { notFound, redirect } from "next/navigation"
import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { type SessionUser } from "@/server/auth"
import { getSessionUser } from "@/server/session"
import { prisma } from "@/server/db"

export const AI_OFFICE_CLONE_MODULE_SLUG = "ai-office-clone"

export type AiOfficeCloneUser = SessionUser

export function canUserAccessAiOfficeClone(user: {
  role: string
  modules: readonly string[]
}): boolean {
  return canAccess(user, AI_OFFICE_CLONE_MODULE_SLUG)
}

export async function getAiOfficeCloneUser(): Promise<AiOfficeCloneUser | null> {
  const user = await getSessionUser()
  if (!user) return null

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessAiOfficeClone({ role: user.role, modules })) {
    return null
  }

  return user
}

export async function requireAiOfficeCloneUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) {
    redirect("/sign-in")
  }

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessAiOfficeClone({ role: user.role, modules })) {
    notFound()
  }

  return user
}

// -------------------------------------------------------------
// API Access Guards (401 Unauthorized / 403 Forbidden / 404 Not Found)
// -------------------------------------------------------------

export type ApiAuthResult =
  | { user: SessionUser; error?: never }
  | { user?: never; error: Response }

export async function requireAiOfficeCloneApiUser(): Promise<ApiAuthResult> {
  const user = await getSessionUser()
  if (!user) {
    return {
      error: Response.json(
        { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" },
        { status: 401 }
      ),
    }
  }

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessAiOfficeClone({ role: user.role, modules })) {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Admin access required", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  return { user }
}

export async function verifyProjectOwnership(
  projectId: string,
  user: SessionUser
): Promise<
  | { project: { id: string; ownerId: string; key: string; name: string }; error?: never }
  | { project?: never; error: Response }
> {
  const project = await prisma.aiOfficeCloneProject.findUnique({
    where: { id: projectId },
    select: { id: true, ownerId: true, key: true, name: true },
  })

  if (!project) {
    return {
      error: Response.json(
        { ok: false, error: "Project not found", code: "NOT_FOUND" },
        { status: 404 }
      ),
    }
  }

  // Admin or project owner can access
  if (user.role !== "admin" && project.ownerId !== user.id) {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Not project owner", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  return { project }
}

export async function verifyTaskAccess(
  taskId: string,
  user: SessionUser
) {
  const task = await prisma.aiOfficeCloneTask.findUnique({
    where: { id: taskId },
    include: {
      project: {
        select: { id: true, ownerId: true, key: true, name: true },
      },
      plan: {
        select: { id: true, planVersion: true, digest: true },
      },
    },
  })

  if (!task) {
    return {
      error: Response.json(
        { ok: false, error: "Task not found", code: "NOT_FOUND" },
        { status: 404 }
      ),
    }
  }

  if (user.role !== "admin" && task.project.ownerId !== user.id) {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Not project owner", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  return { task, project: task.project }
}

export async function verifyPlanAccess(
  planId: string,
  user: SessionUser
) {
  const plan = await prisma.aiOfficeClonePlan.findUnique({
    where: { id: planId },
    include: {
      request: {
        include: {
          project: {
            select: { id: true, ownerId: true, key: true, name: true },
          },
        },
      },
    },
  })

  if (!plan) {
    return {
      error: Response.json(
        { ok: false, error: "Plan not found", code: "NOT_FOUND" },
        { status: 404 }
      ),
    }
  }

  const project = plan.request.project
  if (user.role !== "admin" && project.ownerId !== user.id) {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Not project owner", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  return { plan, project }
}

export async function verifyRequestAccess(
  requestId: string,
  user: SessionUser
) {
  const request = await prisma.aiOfficeCloneRequest.findUnique({
    where: { id: requestId },
    include: {
      project: {
        select: { id: true, ownerId: true, key: true, name: true },
      },
    },
  })

  if (!request) {
    return {
      error: Response.json(
        { ok: false, error: "Request not found", code: "NOT_FOUND" },
        { status: 404 }
      ),
    }
  }

  if (user.role !== "admin" && request.project.ownerId !== user.id) {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Not project owner", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  return { request, project: request.project }
}

export async function verifyTaskRunAccess(
  taskRunId: string,
  user: SessionUser
) {
  const taskRun = await prisma.aiOfficeCloneTaskRun.findUnique({
    where: { id: taskRunId },
    include: {
      task: {
        include: {
          project: {
            select: { id: true, ownerId: true, key: true, name: true },
          },
        },
      },
    },
  })

  if (!taskRun) {
    return {
      error: Response.json(
        { ok: false, error: "Task run not found", code: "NOT_FOUND" },
        { status: 404 }
      ),
    }
  }

  if (user.role !== "admin" && taskRun.task.project.ownerId !== user.id) {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Not project owner", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  return { taskRun, task: taskRun.task, project: taskRun.task.project }
}
