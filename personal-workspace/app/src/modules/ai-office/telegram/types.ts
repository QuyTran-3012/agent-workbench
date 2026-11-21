export interface TelegramUser {
  id: number
  is_bot?: boolean
  first_name?: string
  last_name?: string
  username?: string
  language_code?: string
}

export interface TelegramChat {
  id: number
  type: "private" | "group" | "supergroup" | "channel"
  title?: string
  username?: string
  first_name?: string
  last_name?: string
}

export interface TelegramInlineKeyboardButton {
  text: string
  callback_data?: string
  url?: string
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineKeyboardButton[][]
}

export interface TelegramMessage {
  message_id: number
  from?: TelegramUser
  chat: TelegramChat
  date: number
  text?: string
  reply_markup?: TelegramInlineKeyboardMarkup
}

export interface TelegramCallbackQuery {
  id: string
  from: TelegramUser
  message?: TelegramMessage
  data?: string
  chat_instance?: string
}

export interface TelegramUpdate {
  update_id: number
  message?: TelegramMessage
  callback_query?: TelegramCallbackQuery
}

export interface TelegramSendMessageParams {
  chat_id: number | string
  text: string
  parse_mode?: "HTML" | "Markdown" | "MarkdownV2"
  reply_markup?: TelegramInlineKeyboardMarkup
}

export interface TelegramAnswerCallbackQueryParams {
  callback_query_id: string
  text?: string
  show_alert?: boolean
}

export interface TelegramBotInfo {
  id: number
  is_bot: boolean
  first_name: string
  username?: string
}

/**
 * Pluggable transport interface for Telegram Bot API.
 * Uses FakeTransport in automated tests and verification to avoid network calls.
 */
export interface TelegramTransport {
  getUpdates(offset?: number, timeout?: number, signal?: AbortSignal): Promise<TelegramUpdate[]>
  sendMessage(params: TelegramSendMessageParams): Promise<{ messageId: number; ok: boolean }>
  answerCallbackQuery(params: TelegramAnswerCallbackQueryParams): Promise<boolean>
  getMe(): Promise<TelegramBotInfo>
  /** Registers the "/" suggestion menu; optional so minimal transports keep working. */
  setMyCommands?(commands: { command: string; description: string }[]): Promise<boolean>
}

export interface TelegramConfig {
  disabled: boolean
  botToken?: string
  allowlist: number[]
  pollTimeoutSec?: number
  pollIntervalMs?: number
}

export interface TelegramServiceStatus {
  enabled: boolean
  configured: boolean
  polling: boolean
  allowlistCount: number
  botUsername?: string | null
  lastPolledAt?: Date | null
  lastError?: string | null
}
