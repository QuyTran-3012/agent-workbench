import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import type {
  TelegramTransport,
  TelegramConfig,
  TelegramServiceStatus,
  TelegramUpdate,
} from "./types"
import { handleIncomingMessage, handleIncomingCallbackQuery } from "./commands"

export interface TelegramPollerOptions {
  db?: PrismaClient
  transport: TelegramTransport
  config: TelegramConfig
}

// Telegram command names: lowercase, digits, underscore; description max 256 chars.
const BOT_COMMANDS = [
  { command: "menu", description: "Menu nút bấm" },
  { command: "projects", description: "Liệt kê dự án" },
  { command: "plans", description: "Liệt kê plan" },
  { command: "plan", description: "Xem plan của task: /plan TASK-n" },
  { command: "new", description: "Tạo intake: /new <dự_án> <yêu cầu>" },
  { command: "draft_list", description: "Liệt kê draft chờ lập plan" },
  { command: "approve_draft_plan", description: "Duyệt draft, lập plan: /approve_draft_plan <id>" },
  { command: "rewrite_plan", description: "Viết lại plan: /rewrite_plan <TASK-n>" },
  { command: "approve", description: "Duyệt plan: /approve TASK-n" },
  { command: "start", description: "Chạy task đã duyệt: /start TASK-n" },
  { command: "status", description: "Xem trạng thái" },
  { command: "logs", description: "Xem log task" },
  { command: "pause", description: "Tạm dừng task" },
  { command: "cancel", description: "Hủy task" },
  { command: "retry", description: "Chạy lại task FAILED: /retry TASK-n" },
  { command: "deploy", description: "Mở luồng release" },
]

export class TelegramPoller {
  private db: PrismaClient
  private transport: TelegramTransport
  private config: TelegramConfig
  private isRunning = false
  private abortController: AbortController | null = null
  private pollPromise: Promise<void> | null = null
  private lastPolledAt: Date | null = null
  private lastError: string | null = null
  private offset = 0
  private botUsername: string | null = null

  constructor(options: TelegramPollerOptions) {
    this.db = options.db ?? defaultDb
    this.transport = options.transport
    this.config = options.config
  }

  /**
   * Starts the Telegram polling loop only if Telegram is explicitly enabled.
   * If disabled, this method is a safe no-op.
   */
  async start(): Promise<void> {
    if (this.config.disabled) {
      return
    }

    if (this.isRunning) return
    this.isRunning = true
    this.abortController = new AbortController()

    try {
      const me = await this.transport.getMe()
      this.botUsername = me.username ?? null
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err)
    }

    try {
      await this.transport.setMyCommands?.(BOT_COMMANDS)
    } catch {
      // menu is cosmetic; never block polling
    }

    this.pollPromise = this.runPollLoop(this.abortController.signal)
  }

  /**
   * Gracefully stops the polling loop.
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return
    this.isRunning = false

    if (this.abortController) {
      this.abortController.abort()
      this.abortController = null
    }

    if (this.pollPromise) {
      try {
        await this.pollPromise
      } catch {
        // ignore abort errors
      }
      this.pollPromise = null
    }
  }

  /**
   * Internal polling loop with exponential backoff on error.
   */
  private async runPollLoop(signal: AbortSignal): Promise<void> {
    const timeoutSec = this.config.pollTimeoutSec ?? 10
    const intervalMs = this.config.pollIntervalMs ?? 1000

    while (this.isRunning && !signal.aborted) {
      try {
        this.lastPolledAt = new Date()
        const updates = await this.transport.getUpdates(this.offset, timeoutSec, signal)

        for (const update of updates) {
          if (!this.isRunning || signal.aborted) break
          await this.processUpdate(update)
          if (update.update_id >= this.offset) {
            this.offset = update.update_id + 1
          }
        }

        this.lastError = null
      } catch (err) {
        if (signal.aborted) break
        this.lastError = err instanceof Error ? err.message : String(err)
        // Wait before retry on network error
        await new Promise((resolve) => setTimeout(resolve, Math.max(intervalMs, 2000)))
        continue
      }

      if (intervalMs > 0 && this.isRunning && !signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs))
      }
    }
  }

  /**
   * Processes a single incoming update.
   */
  async processUpdate(update: TelegramUpdate): Promise<void> {
    const ctx = {
      db: this.db,
      transport: this.transport,
      allowlist: this.config.allowlist,
    }

    if (update.message) {
      try {
        await handleIncomingMessage(ctx, update.message)
      } catch (err) {
        console.error("[telegram:poller] Error handling message:", err)
      }
    }

    if (update.callback_query) {
      try {
        await handleIncomingCallbackQuery(ctx, update.callback_query)
      } catch (err) {
        console.error("[telegram:poller] Error handling callback query:", err)
      }
    }
  }

  getStatus(): TelegramServiceStatus {
    return {
      enabled: !this.config.disabled,
      configured: Boolean(this.config.botToken && this.config.botToken.trim() !== ""),
      polling: this.isRunning,
      allowlistCount: this.config.allowlist.length,
      botUsername: this.botUsername,
      lastPolledAt: this.lastPolledAt,
      lastError: this.lastError,
    }
  }
}
