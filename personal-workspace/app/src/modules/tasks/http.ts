import "server-only"

import { revalidatePath } from "next/cache"

import {
  addTaskCommentForUser,
  approveTaskReviewForUser,
  claimTaskForUser,
  claimTaskReviewForUser,
  createTaskForUser,
  getTaskByIdForUser,
  getTaskByKeyForUser,
  listTasksForUser,
  rejectTaskReviewForUser,
  updateTaskForUser,
  type TaskServiceResult,
} from "./service"
import {
  CreateTaskInputSchema,
  TaskListQuerySchema,
  UpdateTaskInputSchema,
} from "./validation"
import type { TaskDetailDTO } from "./types"

function json(body: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  })
}

function result<T>(value: TaskServiceResult<T>, success = 200) {
  if (value.ok) return json(value, success)
  return json(
    value,
    { FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, VALIDATION: 400 }[
      value.code
    ]
  )
}

async function body(request: Request) {
  // Cookie-authenticated mutations must come from the application's own origin.
  if (
    (request.headers.has("origin")
      ? request.headers.get("origin") !== new URL(request.url).origin
      : !request.headers.get("authorization")?.startsWith("Bearer ")) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return { error: json({ ok: false, code: "FORBIDDEN" }, 403) }
  }
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/json"
  ) {
    return { error: json({ ok: false, code: "UNSUPPORTED_MEDIA_TYPE" }, 415) }
  }
  const reader = request.body?.getReader()
  if (!reader) return { error: json({ ok: false, code: "INVALID_JSON" }, 400) }
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 128 * 1024) {
        await reader.cancel()
        return { error: json({ ok: false, code: "BODY_TOO_LARGE" }, 413) }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.length
    }
    return { data: JSON.parse(new TextDecoder().decode(bytes)) as unknown }
  } catch {
    return { error: json({ ok: false, code: "INVALID_JSON" }, 400) }
  } finally {
    reader.releaseLock()
  }
}

function invalidate(ticketKey: string) {
  revalidatePath("/")
  revalidatePath("/tasks")
  revalidatePath(`/tasks/${ticketKey}`)
}

export async function listHttp(request: Request) {
  const params = new URL(request.url).searchParams
  const query: Record<string, unknown> = {}
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key)
    query[key] = ["page", "pageSize"].includes(key)
      ? Number(values[0])
      : values.length === 1
        ? values[0]
        : values
  }
  const parsed = TaskListQuerySchema.strict().safeParse(query)
  if (!parsed.success) return json({ ok: false, code: "VALIDATION" }, 400)
  return result(await listTasksForUser(parsed.data))
}

export async function detailHttp(id: string) {
  return result(await getTaskByIdForUser(id))
}

export async function keyHttp(key: string) {
  return result(await getTaskByKeyForUser(key))
}

export async function claimHttp(request: Request, id: string) {
  const input = await body(request)
  if (input.error) return input.error
  const claimed = await claimTaskForUser(id, input.data)
  if (claimed.ok) invalidate(claimed.data.ticketKey)
  return result(claimed)
}

export async function commentHttp(request: Request, id: string) {
  const input = await body(request)
  if (input.error) return input.error
  const saved = await addTaskCommentForUser(id, input.data)
  if (saved.ok) {
    revalidatePath("/tasks")
    revalidatePath("/tasks/[ticketKey]", "page")
  }
  return result(saved, 201)
}

export async function createHttp(request: Request) {
  const input = await body(request)
  if (input.error) return input.error
  const parsed = CreateTaskInputSchema.strict().safeParse(input.data)
  if (!parsed.success) return json({ ok: false, code: "VALIDATION" }, 400)
  const created = await createTaskForUser(parsed.data)
  if (created.ok) {
    invalidate(created.data.ticketKey)
    return json(created, 201, { Location: `/api/tasks/${created.data.id}` })
  }
  return result(created)
}

export async function updateHttp(request: Request, id: string) {
  const input = await body(request)
  if (input.error) return input.error
  const parsed = UpdateTaskInputSchema.strict().safeParse(input.data)
  if (!parsed.success || Object.keys(parsed.data).length < 2)
    return json({ ok: false, code: "VALIDATION" }, 400)
  const updated = await updateTaskForUser(id, parsed.data)
  if (updated.ok) invalidate(updated.data.ticketKey)
  return result(updated)
}

export async function reviewHttp(request: Request, id: string) {
  const input = await body(request)
  if (input.error) return input.error
  const raw =
    typeof input.data === "object" && input.data !== null
      ? (input.data as Record<string, unknown>)
      : {}
  const action = raw.action
  let res: TaskServiceResult<TaskDetailDTO>
  if (action === "claim") {
    res = await claimTaskReviewForUser(id, raw)
  } else if (action === "approve") {
    res = await approveTaskReviewForUser(id, raw)
  } else if (action === "reject") {
    res = await rejectTaskReviewForUser(id, raw)
  } else {
    return json(
      { ok: false, code: "VALIDATION", message: "INVALID_REVIEW_ACTION" },
      400
    )
  }
  if (res.ok) {
    invalidate(res.data.ticketKey)
  }
  return result(res)
}
