import type { TelegramConfig, TelegramServiceStatus } from "./types"

/** Keeps only positive integer Telegram user IDs; usernames and junk are dropped. */
export function parseAllowlist(raw: string | undefined): number[] {
  return (raw ?? "")
    .split(/[,;\s]+/)
    .filter((s) => /^\d+$/.test(s))
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0)
}

/**
 * Loads Telegram configuration from environment variables.
 * Default: AI_OFFICE_CLONE_TELEGRAM_DISABLED=1 (disabled).
 */
export function getTelegramConfigFromEnv(env: Record<string, string | undefined> = process.env): TelegramConfig {
  const disabledRaw = env.AI_OFFICE_CLONE_TELEGRAM_DISABLED?.trim().toLowerCase()
  // Disabled by default unless explicitly set to "0" or "false"
  const disabled = disabledRaw === undefined || disabledRaw === "" || disabledRaw === "1" || disabledRaw === "true"

  const botToken =
    env.AI_OFFICE_CLONE_TELEGRAM_BOT_TOKEN?.trim() ||
    env.TELEGRAM_BOT_TOKEN?.trim() ||
    undefined

  const rawAllowlist =
    env.AI_OFFICE_CLONE_TELEGRAM_ALLOWLIST ||
    env.AI_OFFICE_CLONE_TELEGRAM_OWNER_ID ||
    ""

  const allowlist = parseAllowlist(rawAllowlist)

  return {
    disabled,
    botToken,
    allowlist,
    pollIntervalMs: 1000,
    pollTimeoutSec: 20,
  }
}

/**
 * Global registry / status tracker for Telegram integration.
 * Ensures UI never receives or reveals the bot token.
 */
let activePollerStatus: (() => TelegramServiceStatus) | null = null

export function registerTelegramPollerStatusGetter(getter: () => TelegramServiceStatus) {
  activePollerStatus = getter
}

export function unregisterTelegramPollerStatusGetter() {
  activePollerStatus = null
}

export function getTelegramServiceStatus(env: Record<string, string | undefined> = process.env): TelegramServiceStatus {
  if (activePollerStatus) {
    return activePollerStatus()
  }

  const config = getTelegramConfigFromEnv(env)
  return {
    enabled: !config.disabled,
    configured: Boolean(config.botToken && config.botToken.length > 0),
    polling: false,
    allowlistCount: config.allowlist.length,
    botUsername: null,
    lastPolledAt: null,
    lastError: null,
  }
}
