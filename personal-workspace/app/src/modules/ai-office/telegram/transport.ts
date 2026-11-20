import type {
  TelegramTransport,
  TelegramUpdate,
  TelegramSendMessageParams,
  TelegramAnswerCallbackQueryParams,
  TelegramBotInfo,
} from "./types"

/**
 * In-memory Fake Telegram Transport.
 * Used for automated testing and test gates; does NOT make any external network calls.
 */
export class FakeTelegramTransport implements TelegramTransport {
  public sentMessages: TelegramSendMessageParams[] = []
  public answeredCallbacks: TelegramAnswerCallbackQueryParams[] = []
  private incomingUpdates: TelegramUpdate[] = []
  private messageCounter = 1

  public botInfo: TelegramBotInfo = {
    id: 999999999,
    is_bot: true,
    first_name: "AI Office Fake Bot",
    username: "fake_ai_office_bot",
  }

  async getMe(): Promise<TelegramBotInfo> {
    return this.botInfo
  }

  async getUpdates(
    offset?: number,
    timeout?: number,
    signal?: AbortSignal
  ): Promise<TelegramUpdate[]> {
    void timeout
    void signal
    if (this.incomingUpdates.length === 0) {
      return []
    }

    let updates = [...this.incomingUpdates]
    if (offset !== undefined) {
      updates = updates.filter((u) => u.update_id >= offset)
    }

    // Drain retrieved updates
    this.incomingUpdates = []
    return updates
  }

  async sendMessage(params: TelegramSendMessageParams): Promise<{ messageId: number; ok: boolean }> {
    this.sentMessages.push({ ...params })
    return { messageId: this.messageCounter++, ok: true }
  }

  async answerCallbackQuery(params: TelegramAnswerCallbackQueryParams): Promise<boolean> {
    this.answeredCallbacks.push({ ...params })
    return true
  }

  /**
   * Test helper to inject simulated incoming updates (messages, callbacks)
   */
  pushUpdate(update: TelegramUpdate) {
    this.incomingUpdates.push(update)
  }

  reset() {
    this.sentMessages = []
    this.answeredCallbacks = []
    this.incomingUpdates = []
    this.messageCounter = 1
  }
}

/**
 * Live HTTP Transport for Telegram Bot API.
 * Guarded: only instantiated when explicitly enabled with botToken.
 */
export class HttpTelegramTransport implements TelegramTransport {
  private readonly baseUrl: string

  constructor(token: string) {
    if (!token || token.trim() === "") {
      throw new Error("HttpTelegramTransport requires a valid non-empty Telegram bot token.")
    }
    this.baseUrl = `https://api.telegram.org/bot${token}`
  }

  async getMe(): Promise<TelegramBotInfo> {
    const res = await fetch(`${this.baseUrl}/getMe`)
    if (!res.ok) {
      throw new Error(`Telegram API error: ${res.status} ${res.statusText}`)
    }
    const json = (await res.json()) as { ok: boolean; result: TelegramBotInfo }
    return json.result
  }

  async setMyCommands(commands: { command: string; description: string }[]): Promise<boolean> {
    const res = await fetch(`${this.baseUrl}/setMyCommands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commands }),
    })
    return res.ok
  }

  async getUpdates(
    offset?: number,
    timeout?: number,
    signal?: AbortSignal
  ): Promise<TelegramUpdate[]> {
    const params = new URLSearchParams()
    if (offset !== undefined) params.append("offset", String(offset))
    if (timeout !== undefined) params.append("timeout", String(timeout))

    const url = `${this.baseUrl}/getUpdates?${params.toString()}`
    const res = await fetch(url, { signal })
    if (!res.ok) {
      throw new Error(`Telegram getUpdates failed: ${res.status}`)
    }
    const json = (await res.json()) as { ok: boolean; result: TelegramUpdate[] }
    return json.result ?? []
  }

  async sendMessage(params: TelegramSendMessageParams): Promise<{ messageId: number; ok: boolean }> {
    const res = await fetch(`${this.baseUrl}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    })
    if (!res.ok) {
      throw new Error(`Telegram sendMessage failed: ${res.status}`)
    }
    const json = (await res.json()) as { ok: boolean; result: { message_id: number } }
    return { messageId: json.result.message_id, ok: true }
  }

  async answerCallbackQuery(params: TelegramAnswerCallbackQueryParams): Promise<boolean> {
    const res = await fetch(`${this.baseUrl}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    })
    return res.ok
  }
}
