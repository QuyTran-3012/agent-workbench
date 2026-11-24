import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import { recordAuditLog } from "../audit"
import {
  approvePlanService,
  startTaskService,
  retryTaskService,
  pauseTaskService,
  cancelTaskService,
  createRequestService,
  TaskDependencyBlockedError,
} from "../service"
import {
  createCallbackNonce,
  consumeCallbackNonce,
  CallbackError,
} from "./callback"
import { assertCanPlan, isPlanningRunning } from "../planning"
import { enqueuePlanningJob, getAiOfficeBoss } from "../queue"
import { sanitizeLog } from "./sanitizer"
import type {
  TelegramTransport,
  TelegramUser,
  TelegramCallbackQuery,
  TelegramMessage,
} from "./types"

export interface CommandContext {
  db?: PrismaClient
  transport: TelegramTransport
  allowlist: number[]
}

/** Authorizes by immutable numeric Telegram user ID only; usernames are changeable and never trusted. */
export function isUserAllowlisted(user: TelegramUser, allowlist: readonly number[]): boolean {
  return allowlist.includes(user.id)
}

/**
 * Finds a task by its business key (e.g. TASK-1) or internal UUID.
 */
export async function findTaskByKeyOrId(db: PrismaClient, keyOrId: string) {
  return db.aiOfficeTask.findFirst({
    where: {
      OR: [{ key: keyOrId.trim() }, { id: keyOrId.trim() }],
    },
    include: {
      plan: true,
      project: true,
      dependencies: {
        include: {
          dependsOnTask: true,
        },
      },
    },
  })
}

/**
 * Dispatches an incoming Telegram text message to the appropriate handler.
 */
// chat -> project key waiting for the request text (set by /new <key>, consumed by the next plain message)
const pendingNewRequest = new Map<number, string>()
// commands that change or stop work: always ask OK/Cancel first
const NEEDS_CONFIRM = new Set(["/cancel", "/pause", "/deploy", "/rewrite_plan", "/retry"])

export async function handleIncomingMessage(
  ctx: CommandContext,
  msg: TelegramMessage,
  confirmed = false
): Promise<void> {
  const db = ctx.db ?? defaultDb
  const from = msg.from
  if (!from || !msg.text) return

  const text = msg.text.trim()
  const [rawCommand, ...args] = text.split(/\s+/)
  const command = (rawCommand || "").toLowerCase().split("@")[0] // Handle /cmd@botname

  // 1. Allowlist enforcement
  if (!isUserAllowlisted(from, ctx.allowlist)) {
    await db.$transaction(async (tx) => {
      await recordAuditLog(tx, {
        actor: `telegram:${from.id}`,
        action: "telegram.unauthorized_access",
        target: command || "unknown",
        after: {
          username: from.username,
          text: sanitizeLog(text, 200),
        },
      })
    })

    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: "⛔ Truy cập bị từ chối: Tài khoản Telegram chưa được cấp quyền.",
    })
    return
  }

  // 1b. A plain message after "/new <project>" is the request text
  if (!text.startsWith("/")) {
    const projectKey = pendingNewRequest.get(msg.chat.id)
    if (projectKey) {
      pendingNewRequest.delete(msg.chat.id)
      await handleNewRequestCommand(ctx, msg, projectKey, text)
      return
    }
  } else {
    pendingNewRequest.delete(msg.chat.id)
  }

  // 1c. Dangerous commands with a target ask OK/Cancel before running
  if (NEEDS_CONFIRM.has(command) && args[0] && !confirmed) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `⚠️ Xác nhận chạy \`${command} ${args.join(" ")}\`?`,
      reply_markup: {
        inline_keyboard: [[
          { text: "✅ OK", callback_data: `do:${command.slice(1)} ${args.join(" ")}` },
          { text: "❌ Hủy", callback_data: "no:x" },
        ]],
      },
    })
    return
  }

  // 2. Command routing
  switch (command) {
    case "/start":
      // If /start has arguments like `/start TASK-1`, route to task start
      if (args.length > 0 && args[0].toUpperCase().startsWith("TASK-")) {
        await handleStartCommand(ctx, msg, args[0])
      } else {
        await handleIncomingMessage(ctx, { ...msg, text: "/menu" })
      }
      break

    case "/help":
      await handleHelpCommand(ctx, msg)
      break

    case "/start_task":
      if (!args[0]) await sendTaskPicker(ctx, msg, "start")
      else await handleStartCommand(ctx, msg, args[0])
      break

    case "/menu":
      await ctx.transport.sendMessage({
        chat_id: msg.chat.id,
        text: "🤖 AI Office - chọn thao tác:",
        reply_markup: {
          inline_keyboard: [
            [btn("📁 Dự án", "projects"), btn("📋 Plans", "plans")],
            [btn("✨ Yêu cầu mới", "new"), btn("📥 Draft chờ plan", "draft_list")],
            [btn("🔍 Xem plan task", "plan"), btn("📊 Trạng thái", "status")],
            [btn("✅ Duyệt task", "approve"), btn("▶ Chạy task", "start_task")],
            [btn("🔄 Viết lại plan", "rewrite_plan"), btn("📜 Log", "logs")],
            [btn("⏸ Tạm dừng", "pause"), btn("🛑 Hủy task", "cancel")],
            [btn("🔁 Chạy lại task lỗi", "retry")],
            [btn("🚀 Deploy", "deploy"), btn("❓ Lệnh", "help")],
          ],
        },
      })
      break

    case "/projects":
      await handleProjectsCommand(ctx, msg)
      break

    case "/plans":
      await handlePlansCommand(ctx, msg)
      break

    case "/plan":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "plan")
        return
      }
      await handlePlanDetailCommand(ctx, msg, args[0])
      break

    case "/new":
      if (args.length === 0) {
        const projects = await db.aiOfficeProject.findMany({ orderBy: { createdAt: "desc" }, take: 10 })
        await ctx.transport.sendMessage({
          chat_id: msg.chat.id,
          text: projects.length ? "📁 Chọn dự án cho yêu cầu mới:" : "Chưa có dự án nào trong hệ thống.",
          reply_markup: { inline_keyboard: projects.map((p) => [btn(`${p.key} · ${p.name}`, `new ${p.key}`)]) },
        })
        return
      }
      if (args.length === 1) {
        pendingNewRequest.set(msg.chat.id, args[0])
        await ctx.transport.sendMessage({
          chat_id: msg.chat.id,
          text: `✍️ Dự án *${args[0]}*: gửi tin nhắn tiếp theo với nội dung yêu cầu (gửi lệnh khác để hủy).`,
        })
        return
      }
      await handleNewRequestCommand(ctx, msg, args[0], args.slice(1).join(" "))
      break

    case "/draft_list":
      await handleIntakesCommand(ctx, msg)
      break

    case "/set_ui":
      await handleSetUiCommand(ctx, msg, args[0] ?? "", args[1] ?? "")
      break

    case "/approve_draft_plan":
      if (!args[0]) {
        // Tapping a command in Telegram's menu sends it at once, so show the ids to copy instead of just the syntax
        await handleIntakesCommand(ctx, msg)
        return
      }
      await handleApproveIntakeCommand(ctx, msg, args[0])
      break

    case "/rewrite_plan":
      if (!args[0]) {
        // menu tap sends no id: show the task buttons instead
        await sendTaskPicker(ctx, msg, "rewrite_plan")
        return
      }
      await handleRewritePlanCommand(ctx, msg, args[0])
      break

    case "/approve":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "approve")
        return
      }
      await handleApproveCommand(ctx, msg, args[0])
      break

    case "/status":
      await handleStatusCommand(ctx, msg, args[0])
      break

    case "/logs":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "logs")
        return
      }
      await handleLogsCommand(ctx, msg, args[0])
      break

    case "/pause":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "pause")
        return
      }
      await handlePauseCommand(ctx, msg, args[0])
      break

    case "/retry":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "retry")
        return
      }
      await handleRetryCommand(ctx, msg, args[0])
      break

    case "/cancel":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "cancel")
        return
      }
      await handleCancelCommand(ctx, msg, args[0])
      break

    case "/deploy":
      if (!args[0]) {
        await sendTaskPicker(ctx, msg, "deploy")
        return
      }
      await handleDeployCommand(ctx, msg, args[0], args[1])
      break

    default:
      await ctx.transport.sendMessage({
        chat_id: msg.chat.id,
        text: `Lệnh không hợp lệ: ${command}. Gõ /help để xem danh sách lệnh.`,
      })
      break
  }
}

const RUNNABLE_FROM_BUTTON = new Set([
  "menu", "help", "projects", "plans", "plan", "draft_list", "approve_draft_plan", "set_ui",
  "rewrite_plan", "approve", "start", "status", "logs", "pause", "cancel", "deploy", "new", "start_task", "retry",
])

// which task states each task command makes sense for (undefined = any live task)
const PICK_STATES: Record<string, string[] | undefined> = {
  approve: ["WAITING_APPROVAL"],
  rewrite_plan: ["WAITING_APPROVAL"],
  start: ["APPROVED"],
  pause: ["RUNNING"],
  retry: ["FAILED", "NEEDS_INPUT"],
  cancel: ["WAITING_APPROVAL", "APPROVED", "QUEUED", "RUNNING", "PAUSED", "BLOCKED"],
  deploy: ["COMPLETED"],
}

const btn = (text: string, command: string) => ({ text, callback_data: `run:${command}` })

/**
 * Dispatches an incoming Telegram callback query (from inline keyboard button click).
 */
export async function handleIncomingCallbackQuery(
  ctx: CommandContext,
  query: TelegramCallbackQuery
): Promise<void> {
  const db = ctx.db ?? defaultDb
  const from = query.from
  if (!from || !query.data) return

  // 1. Allowlist enforcement
  if (!isUserAllowlisted(from, ctx.allowlist)) {
    await db.$transaction(async (tx) => {
      await recordAuditLog(tx, {
        actor: `telegram:${from.id}`,
        action: "telegram.unauthorized_access",
        target: "callback",
        after: {
          username: from.username,
          action: query.data?.split(":")[0], // never log the live nonce
        },
      })
    })

    await ctx.transport.answerCallbackQuery({
      callback_query_id: query.id,
      text: "⛔ Truy cập bị từ chối.",
      show_alert: true,
    })
    return
  }

  const [action, nonce] = query.data.split(":")
  if (!action || !nonce) {
    await ctx.transport.answerCallbackQuery({
      callback_query_id: query.id,
      text: "Dữ liệu callback không hợp lệ.",
      show_alert: true,
    })
    return
  }

  // Menu buttons: run the same command the user could type (allowlist is re-checked in handleIncomingMessage).
  // approve/start still ask for their own confirm button, so a tap here never changes state by itself.
  if (action === "run") {
    const typed = query.data.slice("run:".length)
    const name = typed.split(/\s+/)[0]
    await ctx.transport.answerCallbackQuery({ callback_query_id: query.id })
    if (query.message && RUNNABLE_FROM_BUTTON.has(name)) {
      await handleIncomingMessage(ctx, {
        message_id: query.message.message_id,
        from,
        chat: query.message.chat,
        date: Math.floor(Date.now() / 1000),
        text: `/${typed}`,
      })
    }
    return
  }

  if (action === "no") {
    await ctx.transport.sendMessage({ chat_id: query.message?.chat.id ?? from.id, text: "❌ Đã hủy." }).catch(() => {})
    await ctx.transport.answerCallbackQuery({ callback_query_id: query.id, text: "Đã hủy" })
    return
  }
  if (action === "do") {
    const typed = query.data.slice("do:".length)
    await ctx.transport.answerCallbackQuery({ callback_query_id: query.id })
    if (query.message && NEEDS_CONFIRM.has(`/${typed.split(/\s+/)[0]}`)) {
      await handleIncomingMessage(
        ctx,
        {
          message_id: query.message.message_id,
          from,
          chat: query.message.chat,
          date: Math.floor(Date.now() / 1000),
          text: `/${typed}`,
        },
        true
      )
    }
    return
  }

  // Handle cancel button
  if (action === "cancel") {
    try {
      await db.$transaction(async (tx) => {
        // `stored?.action ?? action`: a missing record falls through to consume, which throws NOT_FOUND.
        // Cancel button shares the confirm button's nonce, so it carries that nonce's own action.
        const stored = await tx.aiOfficeTelegramCallback.findUnique({ where: { nonce } })
        await consumeCallbackNonce(tx, {
          nonce,
          chatUserId: String(from.id),
          expectedAction: stored?.action ?? action,
        })
      })
      await ctx.transport.answerCallbackQuery({
        callback_query_id: query.id,
        text: "Đã hủy thao tác.",
      })
      if (query.message) {
        await ctx.transport.sendMessage({
          chat_id: query.message.chat.id,
          text: "❌ Thao tác đã được hủy bởi người dùng.",
        })
      }
    } catch {
      await ctx.transport.answerCallbackQuery({
        callback_query_id: query.id,
        text: "Callback đã hết hạn hoặc đã được sử dụng.",
        show_alert: true,
      })
    }
    return
  }

  // 2. Consume nonce atomically (checks TTL 10m, anti-replay, user match)
  let callbackData
  try {
    callbackData = await db.$transaction(async (tx) => {
      return consumeCallbackNonce(tx, { nonce, chatUserId: String(from.id), expectedAction: action })
    })
  } catch (err) {
    const errorMsg =
      err instanceof CallbackError
        ? err.message
        : "Không thể xử lý callback (hết hạn hoặc đã dùng)."

    await ctx.transport.answerCallbackQuery({
      callback_query_id: query.id,
      text: `⚠️ ${errorMsg}`,
      show_alert: true,
    })
    return
  }

  // 3. Execute approved mutation
  if (action === "approve") {
    try {
      const payload = callbackData.payload as {
        planId: string
        planVersion: number
        digest: string
        taskId: string
      }

      await approvePlanService(
        {
          targetId: payload.planId,
          scope: "plan",
          planVersion: payload.planVersion,
          digest: payload.digest,
          taskIds: [payload.taskId],
          actorId: `telegram:${from.id}`,
          channel: "telegram",
          action: "approve",
        },
        db
      )

      await ctx.transport.answerCallbackQuery({
        callback_query_id: query.id,
        text: "Đã duyệt thành công!",
      })

      if (query.message) {
        await ctx.transport.sendMessage({
          chat_id: query.message.chat.id,
          text: `✅ Task đã được DUYỆT thành công (Scope: plan, Version: ${payload.planVersion}).\nTrạng thái mới: APPROVED.\n\nLưu ý: Task chưa chạy. Dùng /start <mã_task> để khởi chạy.`,
        })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      await ctx.transport.answerCallbackQuery({
        callback_query_id: query.id,
        text: `Lỗi duyệt: ${msg}`,
        show_alert: true,
      })
    }
    return
  }

  if (action === "start") {
    try {
      const payload = callbackData.payload as {
        taskId: string
        expectedVersion: number
      }

      const idempotencyKey = `telegram-start-${payload.taskId}-${Date.now()}`
      const outcome = await startTaskService(
        {
          taskId: payload.taskId,
          expectedVersion: payload.expectedVersion,
          actorId: `telegram:${from.id}`,
          idempotencyKey,
        },
        db
      )

      await ctx.transport.answerCallbackQuery({
        callback_query_id: query.id,
        text: "Đã xử lý khởi chạy!",
      })

      if (query.message) {
        await ctx.transport.sendMessage({
          chat_id: query.message.chat.id,
          text: `🚀 Task đã khởi chạy thành công!\nRun ID: ${outcome.run.id}\nAttempt: ${outcome.run.attempt}\nTrạng thái mới: RUNNING`,
        })
      }
    } catch (err) {
      if (err instanceof TaskDependencyBlockedError) {
        await ctx.transport.answerCallbackQuery({
          callback_query_id: query.id,
          text: "Task bị BLOCKED do phụ thuộc chưa xong.",
        })
        if (query.message) {
          await ctx.transport.sendMessage({
            chat_id: query.message.chat.id,
            text: `⚠️ Task bị BLOCKED do các phụ thuộc chưa hoàn thành (${err.blockingTaskIds.join(", ")}).`,
          })
        }
        return
      }
      const msg = err instanceof Error ? err.message : String(err)
      await ctx.transport.answerCallbackQuery({
        callback_query_id: query.id,
        text: `Lỗi khởi chạy: ${msg}`,
        show_alert: true,
      })
    }
    return
  }

  await ctx.transport.answerCallbackQuery({
    callback_query_id: query.id,
    text: "Hành động không xác định.",
    show_alert: true,
  })
}

// -------------------------------------------------------------
// Individual Command Handlers
// -------------------------------------------------------------

async function handleHelpCommand(ctx: CommandContext, msg: TelegramMessage) {
  const text = `🤖 *AI Office - Hướng dẫn lệnh Telegram:*

• \`/projects\` - Danh sách dự án
• \`/plans\` - Danh sách plan đã lưu
• \`/plan <TASK-n>\` - Xem chi tiết plan và version của task
• \`/new <dự_án> <yêu cầu>\` - Tạo yêu cầu intake mới
• \`/draft_list\` - Danh sách draft chờ lập plan
• \`/approve_draft_plan <id>\` - Duyệt draft: lập plan và các task
• \`/rewrite_plan <TASK-n>\` - Viết lại plan (khi chưa task nào chạy)
• \`/approve <TASK-n>\` - Xác nhận duyệt plan cho task (chưa chạy)
• \`/start <TASK-n>\` - Khởi chạy task đã duyệt
• \`/status [TASK-n]\` - Xem trạng thái hệ thống hoặc task
• \`/logs <TASK-n>\` - Xem log mới nhất đã lọc dữ liệu nhạy cảm
• \`/pause <TASK-n>\` - Tạm dừng task đang chạy
• \`/cancel <TASK-n>\` - Hủy task
• \`/retry <TASK-n>\` - Chạy lại task FAILED
• \`/deploy <TASK-n>\` - Yêu cầu mở luồng phát hành/deploy`

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text,
  })
}

async function handleProjectsCommand(ctx: CommandContext, msg: TelegramMessage) {
  const db = ctx.db ?? defaultDb
  const projects = await db.aiOfficeProject.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
  })

  if (projects.length === 0) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: "Chưa có dự án nào trong hệ thống.",
    })
    return
  }

  const lines = projects.map(
    (p) => `• *${p.key}* - ${p.name} (Branch: \`${p.defaultBranch}\`, Concurrency: ${p.concurrencyLimit})`
  )

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: `📁 *Danh sách dự án (${projects.length}):*\n\n${lines.join("\n")}`,
  })
}

async function handlePlansCommand(ctx: CommandContext, msg: TelegramMessage) {
  const db = ctx.db ?? defaultDb
  const plans = await db.aiOfficePlan.findMany({
    include: {
      request: true,
      tasks: {
        select: { id: true, state: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  })

  if (plans.length === 0) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: "Chưa có plan nào được tạo.",
    })
    return
  }

  const lines = plans.map(
    (pl) =>
      `• *Plan v${pl.planVersion}* [${pl.status.toUpperCase()}] - Request: ${pl.request.title}\n  Digest: \`${pl.digest.substring(0, 12)}...\` | Tasks: ${pl.tasks.length}`
  )

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: `📋 *Danh sách Plan gần đây:*\n\n${lines.join("\n")}`,
  })
}

async function handlePlanDetailCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task với mã hoặc ID '${keyOrId}'.`,
    })
    return
  }

  const plan = task.plan
  const text = `📋 *Thông tin Task & Plan:*
• Task: *${task.key}* - ${task.title}
• Trạng thái: \`${task.state}\` (Version: ${task.version})
• Vai trò phụ trách: \`${task.assignedRole}\`
• Plan Version: \`v${plan.planVersion}\` (${plan.status})
• Digest: \`${plan.digest}\`
• Phụ thuộc: ${task.dependencies.length > 0 ? task.dependencies.map((d) => d.dependsOnTask.key).join(", ") : "Không có"}`

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text,
  })
}

async function handleNewRequestCommand(
  ctx: CommandContext,
  msg: TelegramMessage,
  projectKey: string,
  requirements: string
) {
  const db = ctx.db ?? defaultDb
  const project = await db.aiOfficeProject.findUnique({
    where: { key: projectKey },
  })

  if (!project) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy dự án với mã '${projectKey}'. Dùng /projects để kiểm tra danh sách mã dự án.`,
    })
    return
  }

  const request = await createRequestService(
    {
      projectId: project.id,
      source: "telegram",
      title: requirements.slice(0, 100),
      body: requirements,
      createdBy: `telegram:${msg.from!.id}`,
    },
    `telegram:${msg.from!.id}`
  )

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: `✨ Đã tạo yêu cầu intake mới thành công!\n• ID: \`${request.id}\`\n• Dự án: *${project.key}*\n• Nguồn: \`telegram\`\n• Trạng thái: \`${request.state}\`\n• Tiêu đề: ${request.title}`,
    reply_markup: {
      inline_keyboard: [[
        btn("🎨 Cần thiết kế giao diện", `set_ui ${request.id.slice(0, 8)} on`),
        btn("Không cần", `set_ui ${request.id.slice(0, 8)} off`),
      ]],
    },
  })
}

/** Sets requiresUi on a request that is still DRAFT (the buttons shown after /new). */
async function handleSetUiCommand(ctx: CommandContext, msg: TelegramMessage, idPrefix: string, mode: string) {
  const db = ctx.db ?? defaultDb
  if (!/^[0-9a-f-]{4,36}$/i.test(idPrefix) || (mode !== "on" && mode !== "off")) {
    await ctx.transport.sendMessage({ chat_id: msg.chat.id, text: "Cú pháp: /set_ui <id> on|off" })
    return
  }
  const { count } = await db.aiOfficeRequest.updateMany({
    where: { id: { startsWith: idPrefix }, state: "DRAFT" },
    data: { requiresUi: mode === "on" },
  })
  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: count
      ? mode === "on" ? "🎨 Sẽ có các bước thiết kế giao diện khi lập plan." : "👌 Không có bước thiết kế giao diện."
      : "Không đổi được: không thấy draft này hoặc nó không còn ở trạng thái DRAFT.",
  })
}

async function handleIntakesCommand(ctx: CommandContext, msg: TelegramMessage) {
  const db = ctx.db ?? defaultDb
  // intakes still waiting for a plan; a plan with no tasks (failed planning) still counts as waiting
  const requests = await db.aiOfficeRequest.findMany({
    where: { plans: { none: { tasks: { some: {} } } } },
    include: { project: true },
    orderBy: { createdAt: "desc" },
    take: 10,
  })

  if (requests.length === 0) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: "Không có draft nào đang chờ lập plan. Dùng /new <dự_án> <yêu cầu> để tạo.",
    })
    return
  }

  const running = await Promise.all(requests.map((r) => isPlanningRunning(db, r.id)))
  const lines = requests.map((r, i) => `• \`${r.id.slice(0, 8)}\` [${r.state}] *${r.project.key}* - ${r.title}${running[i] ? " ⏳ đang lập plan" : ""}`)

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: `📥 *Draft chờ lập plan:*\n\n${lines.join("\n")}\n\nBấm nút để lập plan.`,
    reply_markup: {
      inline_keyboard: requests.map((r) => [
        btn(`▶ Lập plan ${r.id.slice(0, 8)} · ${r.title.slice(0, 24)}`, `approve_draft_plan ${r.id.slice(0, 8)}`),
      ]),
    },
  })
}

/** Checks the request can be planned now, queues the real AI planning job and answers at once; the worker reports back. */
async function queuePlanning(ctx: CommandContext, msg: TelegramMessage, requestId: string, label: string, rewrite: boolean) {
  const db = ctx.db ?? defaultDb
  try {
    await assertCanPlan(db, requestId)
  } catch (err) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `❌ Không lập được plan: ${sanitizeLog(err instanceof Error ? err.message : "Lỗi không xác định", 300)}`,
    })
    return
  }
  const queued = await enqueuePlanningJob(await getAiOfficeBoss(), { requestId, rewrite, actorId: `telegram:${msg.from!.id}` })
  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: queued.enqueued
      ? `⏳ Đang lập plan cho ${label}. Claude đọc code và viết requirements, plan, architecture (vài phút), xong sẽ báo.`
      : `❌ Không đưa được việc vào hàng đợi: ${sanitizeLog(queued.error ?? "lỗi không rõ", 300)}`,
  })
}

async function handleApproveIntakeCommand(ctx: CommandContext, msg: TelegramMessage, idOrPrefix: string) {
  const db = ctx.db ?? defaultDb
  const prefix = idOrPrefix.trim()
  const matches = await db.aiOfficeRequest.findMany({
    where: { id: { startsWith: prefix } },
    // only plans with tasks count: an empty plan is a failed planning run and may be redone
    include: { project: true, _count: { select: { plans: { where: { tasks: { some: {} } } } } } },
    take: 2,
  })

  if (matches.length === 0) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy draft '${prefix}'. Dùng /draft_list để xem danh sách.`,
    })
    return
  }
  if (matches.length > 1) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Mã '${prefix}' khớp nhiều yêu cầu. Hãy gõ dài hơn.`,
    })
    return
  }

  const request = matches[0]
  // A second plan would supersede the first and reset its approved tasks, so refuse here.
  if (request._count.plans > 0) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Yêu cầu '${request.id.slice(0, 8)}' đã có plan. Dùng /plans để xem và /approve <TASK-n> để duyệt task.`,
    })
    return
  }

  await queuePlanning(ctx, msg, request.id, `${request.project.key} - ${request.title}`, false)
}

async function handleRewritePlanCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)
  if (!task) {
    await ctx.transport.sendMessage({ chat_id: msg.chat.id, text: `Không tìm thấy task '${keyOrId}'.` })
    return
  }

  // A new plan replaces this one and resets its tasks, so refuse once any task has started.
  const siblings = await db.aiOfficeTask.findMany({ where: { planId: task.planId }, select: { state: true } })
  if (siblings.some((t) => t.state !== "WAITING_APPROVAL")) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: "Plan đã được duyệt nên không viết lại được.",
    })
    return
  }

  await queuePlanning(ctx, msg, task.plan.requestId, `${task.project.key} - ${task.title}`, true)
}

async function handleApproveCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task '${keyOrId}'.`,
    })
    return
  }

  if (task.state !== "WAITING_APPROVAL") {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không thể duyệt: Task '${task.key}' hiện đang ở trạng thái \`${task.state}\` (yêu cầu WAITING_APPROVAL).`,
    })
    return
  }

  // Create single-use callback nonce with 10-minute TTL
  const callback = await db.$transaction(async (tx) => {
    return createCallbackNonce(tx, {
      chatUserId: String(msg.from!.id),
      chatId: String(msg.chat.id),
      action: "approve",
      targetId: task.id,
      payload: {
        taskId: task.id,
        planId: task.planId,
        planVersion: task.plan.planVersion,
        digest: task.plan.digest,
      },
    })
  })

  const text = `📝 *Xác nhận Duyệt Plan (Approve)*
• Task: *${task.key}* - ${task.title}
• Plan Version: \`v${task.plan.planVersion}\`
• Digest SHA-256: \`${task.plan.digest.substring(0, 16)}...\`

⚠️ *Lưu ý:* Phê duyệt và Khởi chạy là hai bước độc lập. Duyệt sẽ không khởi chạy mã. Nút xác nhận có hiệu lực trong 10 phút.`

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: "✅ Xác nhận Duyệt",
            callback_data: `approve:${callback.nonce}`,
          },
          {
            text: "❌ Hủy",
            callback_data: `cancel:${callback.nonce}`,
          },
        ],
      ],
    },
  })
}

async function handleRetryCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const task = await findTaskByKeyOrId(ctx.db ?? defaultDb, keyOrId)
  const reply = (text: string) => ctx.transport.sendMessage({ chat_id: msg.chat.id, text })
  if (!task) return void (await reply(`Không tìm thấy task '${keyOrId}'.`))
  if (task.state !== "FAILED" && task.state !== "NEEDS_INPUT") return void (await reply(`Task '${task.key}' đang ở \`${task.state}\`, chỉ chạy lại được task FAILED hoặc NEEDS_INPUT.`))
  try {
    const { run } = await retryTaskService(task.id, task.version, `telegram:${msg.from!.id}`, `telegram-retry-${task.id}-${Date.now()}`)
    await reply(`🔁 Đã đưa ${task.key} vào hàng đợi lại (attempt ${run.attempt}). Worker sẽ chạy tiếp.`)
  } catch (err) {
    await reply(`❌ Không chạy lại được ${task.key}: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function handleStartCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task '${keyOrId}'.`,
    })
    return
  }

  if (task.state !== "APPROVED") {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không thể khởi chạy: Task '${task.key}' hiện ở trạng thái \`${task.state}\` (yêu cầu đã được APPROVED).`,
    })
    return
  }

  // Check dependencies
  const incomplete = task.dependencies.filter((d) => d.dependsOnTask.state !== "COMPLETED")
  const depWarning =
    incomplete.length > 0
      ? `\n⚠️ Cảnh báo: Có ${incomplete.length} phụ thuộc chưa hoàn thành (${incomplete.map((d) => d.dependsOnTask.key).join(", ")}). Khởi chạy sẽ đưa task vào trạng thái BLOCKED.`
      : ""

  const callback = await db.$transaction(async (tx) => {
    return createCallbackNonce(tx, {
      chatUserId: String(msg.from!.id),
      chatId: String(msg.chat.id),
      action: "start",
      targetId: task.id,
      payload: {
        taskId: task.id,
        expectedVersion: task.version,
      },
    })
  })

  const text = `🚀 *Xác nhận Khởi chạy Task (Start)*
• Task: *${task.key}* - ${task.title}
• Vai trò phụ trách: \`${task.assignedRole}\`
• Trạng thái hiện tại: \`${task.state}\`${depWarning}

Nút xác nhận có hiệu lực trong 10 phút.`

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: "🚀 Xác nhận Khởi chạy",
            callback_data: `start:${callback.nonce}`,
          },
          {
            text: "❌ Hủy",
            callback_data: `cancel:${callback.nonce}`,
          },
        ],
      ],
    },
  })
}

/** A command that needs a task was tapped without one: list matching tasks, each button runs the command. */
async function sendTaskPicker(ctx: CommandContext, msg: TelegramMessage, command: string) {
  const db = ctx.db ?? defaultDb
  const states = PICK_STATES[command]
  const tasks = await db.aiOfficeTask.findMany({
    where: states ? { state: { in: states } } : { state: { not: "CANCELLED" } },
    select: { key: true, title: true, state: true },
    orderBy: { createdAt: "desc" },
    take: 8,
  })
  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: tasks.length ? `Chọn task cho /${command}:` : `Không có task nào phù hợp cho /${command}.`,
    reply_markup: {
      inline_keyboard: [
        ...tasks.map((t) => [btn(`${t.key} · ${t.state} · ${t.title.slice(0, 20)}`, `${command} ${t.key}`)]),
        [btn("🏠 Menu", "menu")],
      ],
    },
  })
}

async function handleStatusCommand(
  ctx: CommandContext,
  msg: TelegramMessage,
  keyOrId?: string
) {
  const db = ctx.db ?? defaultDb

  if (keyOrId) {
    const task = await findTaskByKeyOrId(db, keyOrId)
    if (!task) {
      await ctx.transport.sendMessage({
        chat_id: msg.chat.id,
        text: `Không tìm thấy task '${keyOrId}'.`,
      })
      return
    }

    const latestRun = await db.aiOfficeTaskRun.findFirst({
      where: { taskId: task.id },
      orderBy: { attempt: "desc" },
    })

    const text = `📊 *Trạng thái Task ${task.key}:*
• Tiêu đề: ${task.title}
• Trạng thái: \`${task.state}\` (Version: ${task.version})
• Vai trò: \`${task.assignedRole}\` (Phase: ${task.phase})
• Số lần chạy (Attempt): ${latestRun ? latestRun.attempt : 0}
• Run status: \`${latestRun?.status ?? "none"}\``

    const actions =
      task.state === "WAITING_APPROVAL"
        ? [btn("✅ Duyệt", `approve ${task.key}`), btn("🔄 Viết lại plan", `rewrite_plan ${task.key}`)]
        : task.state === "APPROVED"
          ? [btn("▶ Chạy", `start ${task.key}`)]
          : task.state === "RUNNING"
            ? [btn("⏸ Tạm dừng", `pause ${task.key}`)]
            : task.state === "FAILED" || task.state === "NEEDS_INPUT"
              ? [btn("🔁 Chạy lại", `retry ${task.key}`)]
              : []

    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text,
      reply_markup: {
        inline_keyboard: [
          [...actions, btn("📜 Log", `logs ${task.key}`)],
          ...(["COMPLETED", "CANCELLED", "FAILED"].includes(task.state) ? [] : [[btn("🛑 Hủy task", `cancel ${task.key}`)]]),
          [btn("🏠 Menu", "menu")],
        ],
      },
    })
    return
  }

  // System-wide status
  const tasks = await db.aiOfficeTask.findMany({
    where: { state: { not: "CANCELLED" } },
    select: { key: true, title: true, state: true },
    orderBy: { createdAt: "desc" },
  })

  const counts: Record<string, number> = {}
  for (const t of tasks) {
    counts[t.state] = (counts[t.state] || 0) + 1
  }

  const text = `📊 *Tổng quan trạng thái AI Office:*
• Tổng số task: ${tasks.length}
• WAITING_APPROVAL: ${counts["WAITING_APPROVAL"] || 0}
• APPROVED: ${counts["APPROVED"] || 0}
• RUNNING: ${counts["RUNNING"] || 0}
• BLOCKED: ${counts["BLOCKED"] || 0}
• COMPLETED: ${counts["COMPLETED"] || 0}
• FAILED: ${counts["FAILED"] || 0}
• NEEDS_INPUT: ${counts["NEEDS_INPUT"] || 0}`

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text,
    reply_markup: {
      inline_keyboard: [
        ...tasks.slice(0, 8).map((t) => [btn(`${t.key} · ${t.state} · ${t.title.slice(0, 20)}`, `status ${t.key}`)]),
        [btn("🏠 Menu", "menu")],
      ],
    },
  })
}

async function handleLogsCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task '${keyOrId}'.`,
    })
    return
  }

  const events = await db.aiOfficeEvent.findMany({
    where: { taskId: task.id },
    orderBy: { id: "desc" },
    take: 10,
  })

  if (events.length === 0) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Chưa có log/event nào cho task ${task.key}.`,
    })
    return
  }

  const formatted = events
    .reverse()
    .map((e) => `[${e.type}] ${JSON.stringify(e.payload)}`)
    .join("\n")

  // Sanitize: redact all secret patterns and truncate to safe Telegram length
  const safeLog = sanitizeLog(formatted, 1200)

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: `📜 *Log gần nhất của task ${task.key}:*\n\n\`\`\`\n${safeLog}\n\`\`\``,
  })
}

async function handlePauseCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task '${keyOrId}'.`,
    })
    return
  }

  try {
    await pauseTaskService(
      task.id,
      task.version,
      `telegram:${msg.from!.id}`,
      "Tạm dừng từ Telegram"
    )

    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `⏸️ Đã gửi yêu cầu tạm dừng cho task *${task.key}*.`,
    })
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Lỗi tạm dừng: ${errorMsg}`,
    })
  }
}

async function handleCancelCommand(ctx: CommandContext, msg: TelegramMessage, keyOrId: string) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task '${keyOrId}'.`,
    })
    return
  }

  try {
    await cancelTaskService(
      task.id,
      task.version,
      `telegram:${msg.from!.id}`,
      "Hủy từ Telegram"
    )

    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `🛑 Đã hủy task *${task.key}*. Trạng thái mới: CANCELLED.`,
    })
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Lỗi hủy task: ${errorMsg}`,
    })
  }
}

async function handleDeployCommand(
  ctx: CommandContext,
  msg: TelegramMessage,
  keyOrId: string,
  targetEnv: string = "staging"
) {
  const db = ctx.db ?? defaultDb
  const task = await findTaskByKeyOrId(db, keyOrId)

  if (!task) {
    await ctx.transport.sendMessage({
      chat_id: msg.chat.id,
      text: `Không tìm thấy task '${keyOrId}'.`,
    })
    return
  }

  // Acceptance criteria & Spec: "production deploy chưa duyệt không chạy"
  const isProduction = targetEnv.toLowerCase() === "production"
  if (isProduction) {
    // Check if there is an explicit production approval in ai_office_approvals
    const prodApproval = await db.aiOfficeApproval.findFirst({
      where: {
        scope: "production",
        targetId: task.id,
        action: "approve",
      },
    })

    if (!prodApproval) {
      await db.$transaction(async (tx) => {
        await recordAuditLog(tx, {
          actor: `telegram:${msg.from!.id}`,
          action: "telegram.deploy.rejected",
          target: task.id,
          after: {
            reason: "PRODUCTION_APPROVAL_MISSING",
            targetEnv,
          },
        })
      })

      await ctx.transport.sendMessage({
        chat_id: msg.chat.id,
        text: `⛔ Không thể triển khai lên Production: Task '${task.key}' chưa có phê duyệt production độc lập. Production deploy bắt buộc phải được phê duyệt trước.`,
      })
      return
    }
  }

  // Record audit for authorized deploy request
  await db.$transaction(async (tx) => {
    await recordAuditLog(tx, {
      actor: `telegram:${msg.from!.id}`,
      action: "telegram.deploy.requested",
      target: task.id,
      after: {
        taskKey: task.key,
        targetEnv,
      },
    })
  })

  await ctx.transport.sendMessage({
    chat_id: msg.chat.id,
    text: `📦 Đã tiếp nhận yêu cầu phát hành cho task *${task.key}* (Môi trường: \`${targetEnv}\`).`,
  })
}
