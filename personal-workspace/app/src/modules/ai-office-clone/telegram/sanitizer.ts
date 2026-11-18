const TELEGRAM_TOKEN_REGEX = /\b\d{8,11}:[A-Za-z0-9_-]{35}\b/g
const BEARER_TOKEN_REGEX = /bearer\s+[a-zA-Z0-9._~+/-]+=*/gi
const OPENAI_KEY_REGEX = /\bsk-[a-zA-Z0-9_-]{20,}\b/g
const GITHUB_TOKEN_REGEX = /\b(ghp|gho|ghu|ghs|ghr)_[a-zA-Z0-9]{36}\b/g
const GOOGLE_API_KEY_REGEX = /\bAIza[0-9A-Za-z-_]{35}\b/g
const POSTGRES_URI_REGEX = /postgres(?:ql)?:\/\/[^:]+:[^@]+@[^/]+\/[^?\s]+/gi
const PASSWORD_FIELD_REGEX = /(password|secret|token)\s*[:=]\s*["']?[^"' \s\n\r]+["']?/gi

export const DEFAULT_TELEGRAM_LOG_LIMIT = 1500

/**
 * Redacts known secret patterns from arbitrary text before sending to Telegram.
 */
export function redactSensitiveText(text: string): string {
  if (!text) return ""

  return text
    .replace(TELEGRAM_TOKEN_REGEX, "[REDACTED_TELEGRAM_TOKEN]")
    .replace(OPENAI_KEY_REGEX, "[REDACTED_OPENAI_KEY]")
    .replace(GITHUB_TOKEN_REGEX, "[REDACTED_GITHUB_TOKEN]")
    .replace(GOOGLE_API_KEY_REGEX, "[REDACTED_GOOGLE_KEY]")
    .replace(BEARER_TOKEN_REGEX, "Bearer [REDACTED_TOKEN]")
    .replace(POSTGRES_URI_REGEX, "postgresql://[REDACTED_CREDENTIALS]@[REDACTED_HOST]/[DB]")
    .replace(PASSWORD_FIELD_REGEX, "$1: [REDACTED]")
}

/**
 * Truncates text exceeding max length to stay well within Telegram's message limits.
 */
export function truncateText(text: string, maxLength: number = DEFAULT_TELEGRAM_LOG_LIMIT): string {
  if (!text) return ""
  if (text.length <= maxLength) return text

  const truncated = text.slice(0, maxLength)
  return `${truncated}\n... [truncated for Telegram, ${text.length - maxLength} chars omitted]`
}

/**
 * Sanitizes and truncates logs or error messages for safe Telegram transmission.
 */
export function sanitizeLog(text: string, maxLength: number = DEFAULT_TELEGRAM_LOG_LIMIT): string {
  const redacted = redactSensitiveText(text)
  return truncateText(redacted, maxLength)
}
