import "server-only"

import crypto from "node:crypto"
import fsp from "node:fs/promises"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  assertSafeArtifactPath,
  DEFAULT_ARTIFACTS_ROOT,
  readArtifact,
  writeArtifactAtomic,
} from "./artifacts"
import { recordAuditLog } from "./audit"
import { saveProjectSecrets } from "./env-writer"
import { recordEvent, type PrismaTransactionClient } from "./events"
import { startTaskService } from "./service"
import type { TaskState } from "./types"

/**
 * Projects whose own runtime shares `app-db-1` and must skip per-project
 * DB container provisioning, dev DB sync, `.env` rewriting, and legacy drops.
 */
export const SELF_HOSTED_PROJECT_KEYS = ["personal-workspace"] as const

/**
 * Legacy databases on the shared `app-db-1` (port 5433) instance that require
 * explicit human approval before being dropped.
 */
export const LEGACY_DBS: Record<string, string[]> = {
  "mekong-contractors": ["mekong_dev", "mekong_test"],
}

export type InputRequest =
  | {
      kind: "missing_env"
      items: { key: string; comment: string }[]
    }
  | {
      kind: "approve_db_delete"
      items: { label: string; detail: string[] }[]
      migrations?: string[]
      dropLegacy?: {
        host: "5433"
        databases: string[]
        roles: string[]
      }
      dumpPath?: string
    }

export type InputResolveAction =
  | { kind: "missing_env"; values: Record<string, string> }
  | { kind: "approve_db_delete"; approve: boolean; note?: string }

export class NoInputRequestError extends Error {
  readonly code = "NO_INPUT_REQUEST"
  constructor(message = "Không có yêu cầu nhập liệu nào đang chờ.") {
    super(message)
    this.name = "NoInputRequestError"
  }
}

export class InputRequestValidationError extends Error {
  readonly code = "VALIDATION_ERROR"
  constructor(message: string) {
    super(message)
    this.name = "InputRequestValidationError"
  }
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch)
}

/**
 * Computes a deterministic SHA-256 digest of the approval item list so an
 * approval or rejection only applies to the exact items shown to the user.
 */
export function computeInputDigest(
  items: { label: string; detail: string[] }[]
): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(items))
    .digest("hex")
}

/**
 * Renders a self-contained, XSS-safe HTML explanation page for a `NEEDS_INPUT`
 * request. Never includes secret values.
 */
export function renderInputRequestHtml(input: {
  taskKey: string
  taskTitle: string
  stage: string
  request: InputRequest
}): string {
  const taskKey = escapeHtml(input.taskKey)
  const taskTitle = escapeHtml(input.taskTitle)
  const stage = escapeHtml(input.stage)

  let reasonHtml: string
  let itemsHtml: string
  let userActionHtml: string
  let nextStepHtml: string

  if (input.request.kind === "missing_env") {
    reasonHtml =
      "Dự án đang thiếu một hoặc nhiều biến môi trường bắt buộc trong file <code>.env.example</code> mà AI Office chưa có giá trị."
    itemsHtml = input.request.items
      .map((item) => {
        const key = escapeHtml(item.key)
        const comment = item.comment
          ? `<div class="desc">${escapeHtml(item.comment)}</div>`
          : `<div class="desc muted">Không có mô tả trong .env.example</div>`
        return `<li><code>${key}</code>${comment}</li>`
      })
      .join("\n")
    userActionHtml =
      "Điền giá trị cho từng khóa ở form bên dưới rồi bấm <strong>Lưu và chạy tiếp</strong>."
    nextStepHtml =
      "AI Office sẽ lưu các giá trị vào kho bảo mật (<code>env.json</code>, quyền 0600), tự động ghi file <code>.env</code> cho worktree và đưa task về hàng đợi để chạy tiếp."
  } else if (input.request.dropLegacy) {
    const legacy = input.request.dropLegacy
    reasonHtml = `Phát hiện cơ sở dữ liệu cũ của dự án vẫn còn trên Postgres dùng chung (cổng ${escapeHtml(legacy.host)}). Cần bạn xác nhận trước khi xóa.`
    itemsHtml = input.request.items
      .map((item) => {
        const label = escapeHtml(item.label)
        const details = item.detail
          .map((line) => `<code>${escapeHtml(line)}</code>`)
          .join("<br/>")
        return `<li><strong>${label}</strong><div class="sql">${details}</div></li>`
      })
      .join("\n")
    userActionHtml =
      "Kiểm tra danh sách database và role sẽ bị xóa ở trên, sau đó bấm <strong>Duyệt</strong> hoặc <strong>Từ chối</strong>."
    nextStepHtml =
      "Nếu <strong>Duyệt</strong>: AI Office sẽ xóa các database/role cũ liệt kê ở trên rồi tiếp tục chạy task. Nếu <strong>Từ chối</strong>: AI Office sẽ giữ nguyên DB cũ và tiếp tục chạy task."
  } else {
    const dumpPath = input.request.dumpPath
      ? escapeHtml(input.request.dumpPath)
      : "Thư mục lưu trữ db-dumps của dự án"
    reasonHtml =
      "Migration mới trên nhánh <code>main</code> có câu lệnh có thể xóa hoặc thay đổi dữ liệu trên DB dev."
    itemsHtml = input.request.items
      .map((item) => {
        const label = escapeHtml(item.label)
        const details = item.detail
          .map((line) => `<code>${escapeHtml(line)}</code>`)
          .join("<br/>")
        return `<li><strong>${label}</strong><div class="sql">${details}</div></li>`
      })
      .join("\n")
    itemsHtml += `\n<li class="dump-note"><strong>Bản sao lưu (dump) sẽ tạo trước khi chạy:</strong> <code>${dumpPath}</code></li>`
    userActionHtml =
      "Đọc kỹ các câu lệnh SQL ở trên rồi bấm <strong>Duyệt</strong> để áp dụng lên DB dev, hoặc <strong>Từ chối</strong> kèm ghi chú."
    nextStepHtml =
      "Nếu <strong>Duyệt</strong>: AI Office sẽ tạo bản sao lưu (dump) tại đường dẫn trên, chạy migration lên DB dev và chạy tiếp. Nếu <strong>Từ chối</strong>: task sẽ quay về bước triển khai kèm ghi chú của bạn."
  }

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${taskKey} — Cần bạn xử lý</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.5; color: #1f2937; background: #f9fafb; margin: 0; padding: 16px; }
    .card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px 20px; max-width: 760px; margin: 0 auto; }
    h1 { font-size: 16px; margin: 0 0 4px; color: #111827; }
    .meta { font-size: 13px; color: #6b7280; margin-bottom: 14px; }
    h2 { font-size: 14px; margin: 14px 0 6px; color: #374151; }
    p { margin: 4px 0 10px; font-size: 14px; }
    ul { margin: 6px 0 12px; padding-left: 20px; }
    li { margin-bottom: 8px; font-size: 14px; }
    code { background: #f3f4f6; padding: 2px 5px; border-radius: 4px; font-size: 13px; }
    .desc { font-size: 13px; color: #4b5563; margin-top: 2px; }
    .muted { color: #9ca3af; font-style: italic; }
    .sql { margin-top: 4px; padding: 6px 8px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; }
    .dump-note { list-style: none; margin-left: -20px; padding: 8px 10px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${taskKey}: ${taskTitle}</h1>
    <div class="meta">Stage: <strong>${stage}</strong></div>
    <h2>Lý do</h2>
    <p>${reasonHtml}</p>
    <h2>Chi tiết cần xử lý</h2>
    <ul>
      ${itemsHtml}
    </ul>
    <h2>Việc bạn cần làm</h2>
    <p>${userActionHtml}</p>
    <h2>AI Office sẽ làm gì tiếp theo</h2>
    <p>${nextStepHtml}</p>
  </div>
</body>
</html>
`
}

/**
 * Writes `input-request.html` and `input-request.json` under
 * `<artifactsRoot>/<taskId>/input/` and returns their artifact-relative paths.
 */
export async function writeInputRequestArtifact(input: {
  artifactsRoot: string
  taskId: string
  taskKey: string
  taskTitle: string
  stage: string
  request: InputRequest
}): Promise<{ htmlPath: string; requestPath: string }> {
  const inputDir = assertSafeArtifactPath(
    input.artifactsRoot,
    `${input.taskId}/input`
  )
  await fsp.mkdir(inputDir, { recursive: true })
  const html = renderInputRequestHtml({
    taskKey: input.taskKey,
    taskTitle: input.taskTitle,
    stage: input.stage,
    request: input.request,
  })
  await writeArtifactAtomic(inputDir, "input-request.html", html)
  await writeArtifactAtomic(
    inputDir,
    "input-request.json",
    JSON.stringify(input.request, null, 2)
  )
  return {
    htmlPath: `${input.taskId}/input/input-request.html`,
    requestPath: `${input.taskId}/input/input-request.json`,
  }
}

/**
 * Returns the currently open `InputRequest` for a task in `NEEDS_INPUT` state,
 * or `null` when no input request is open (including legacy scope-decision tasks).
 */
export async function getOpenInputRequest(
  db: PrismaTransactionClient,
  taskId: string,
  artifactsRoot = DEFAULT_ARTIFACTS_ROOT
): Promise<(InputRequest & { htmlPath: string }) | null> {
  const task = await db.aiOfficeTask.findUnique({ where: { id: taskId } })
  if (!task || task.state !== "NEEDS_INPUT") return null

  const ev = await db.aiOfficeEvent.findFirst({
    where: { taskId, type: "task.needs_input" },
    orderBy: { id: "desc" },
  })
  const payload = ev?.payload as
    | { inputKind?: string; htmlPath?: string }
    | undefined
  if (!payload?.inputKind) return null

  const htmlPath = payload.htmlPath ?? `${taskId}/input/input-request.html`
  try {
    const inputDir = assertSafeArtifactPath(artifactsRoot, `${taskId}/input`)
    const raw = (await readArtifact(inputDir, "input-request.json")).content
    const parsed = JSON.parse(raw) as InputRequest
    if (
      parsed.kind !== "missing_env" &&
      parsed.kind !== "approve_db_delete"
    ) {
      return null
    }
    return { ...parsed, htmlPath }
  } catch {
    return null
  }
}

function defaultStorageRoot(): string {
  return process.env.CLAUDE_STORAGE_LOCAL
    ? path.join(process.env.CLAUDE_STORAGE_LOCAL, "ai-office")
    : DEFAULT_ARTIFACTS_ROOT
}

/**
 * Resolves an open `NEEDS_INPUT` request by saving env secrets or recording a
 * DB delete approval/rejection, then requeuing the task (NEEDS_INPUT -> QUEUED).
 */
export async function resolveInputRequest(
  db: PrismaClient,
  input: {
    taskId: string
    actorId: string
    action: InputResolveAction
  },
  deps: {
    artifactsRoot?: string
    storageRoot?: string
    requeue?: (params: {
      taskId: string
      expectedVersion: number
      actorId: string
      idempotencyKey: string
    }) => Promise<{ task?: unknown; run?: { id: string; attempt: number } }>
  } = {}
): Promise<{
  requeued: boolean
  nextState: TaskState
  run?: { id: string; attempt: number }
}> {
  const artifactsRoot = deps.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT
  const storageRoot = deps.storageRoot ?? defaultStorageRoot()

  const task = await db.aiOfficeTask.findUnique({
    where: { id: input.taskId },
    include: { project: true },
  })
  if (!task || task.state !== "NEEDS_INPUT") {
    throw new NoInputRequestError()
  }

  const open = await getOpenInputRequest(db, input.taskId, artifactsRoot)
  if (!open) {
    throw new NoInputRequestError()
  }

  if (open.kind !== input.action.kind) {
    throw new InputRequestValidationError(
      `Loại hành động '${input.action.kind}' không khớp với yêu cầu '${open.kind}'.`
    )
  }

  const requeueFn =
    deps.requeue ??
    ((params) =>
      startTaskService(
        {
          taskId: params.taskId,
          expectedVersion: params.expectedVersion,
          actorId: params.actorId,
          idempotencyKey: params.idempotencyKey,
          retry: true,
        },
        db
      ))

  if (input.action.kind === "missing_env") {
    if (open.kind !== "missing_env") throw new NoInputRequestError()
    const sanitized: Record<string, string> = {}
    for (const item of open.items) {
      const val = input.action.values[item.key]
      if (typeof val !== "string" || val.length === 0) {
        throw new InputRequestValidationError(
          `Thiếu giá trị cho biến môi trường '${item.key}'.`
        )
      }
      sanitized[item.key] = val
    }
    await saveProjectSecrets(task.project.key, storageRoot, sanitized)
  } else {
    if (open.kind !== "approve_db_delete") throw new NoInputRequestError()
    const action = input.action
    const digest = computeInputDigest(open.items)
    const approvalAction = action.approve ? "approve" : "revoke"

    await db.$transaction(async (tx) => {
      await tx.aiOfficeApproval.create({
        data: {
          scope: "db_delete",
          targetId: input.taskId,
          planVersion: null,
          digest,
          taskIds: [input.taskId],
          actorId: input.actorId,
          channel: "web",
          action: approvalAction,
        },
      })
      await recordEvent(tx, {
        projectId: task.projectId,
        taskId: input.taskId,
        type: action.approve ? "approval.recorded" : "approval.revoked",
        payload: {
          scope: "db_delete",
          digest,
          actorId: input.actorId,
          note: action.note ?? null,
        },
      })
      await recordAuditLog(tx, {
        actor: input.actorId,
        action: action.approve
          ? "db_delete.approved"
          : "db_delete.rejected",
        target: input.taskId,
        after: {
          digest,
          isLegacyDrop: Boolean(open.dropLegacy),
          ...(action.note ? { note: action.note } : {}),
        },
      })
    })

    if (!action.approve && !open.dropLegacy && action.note) {
      const inputDir = assertSafeArtifactPath(
        artifactsRoot,
        `${input.taskId}/input`
      )
      await fsp.mkdir(inputDir, { recursive: true })
      await writeArtifactAtomic(
        inputDir,
        "rejection-note.md",
        action.note
      )
    }
  }

  const idempotencyKey = `input-resolve:${input.taskId}:${task.version}:${crypto.randomUUID()}`
  const outcome = await requeueFn({
    taskId: input.taskId,
    expectedVersion: task.version,
    actorId: input.actorId,
    idempotencyKey,
  })

  return {
    requeued: true,
    nextState: "QUEUED",
    run: outcome?.run,
  }
}
