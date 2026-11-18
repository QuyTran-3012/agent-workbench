import { describe, it, expect } from "vitest"
import { redactSensitiveText, truncateText, sanitizeLog } from "./sanitizer"

describe("Telegram Sanitizer", () => {
  it("redacts telegram bot tokens", () => {
    const raw = "Connecting with 123456789:ABCdefGHIjklMNOpqrSTUvwxYZ123456789 to bot api"
    const redacted = redactSensitiveText(raw)
    expect(redacted).not.toContain("123456789:ABCdefGHIjklMNOpqrSTUvwxYZ123456789")
    expect(redacted).toContain("[REDACTED_TELEGRAM_TOKEN]")
  })

  it("redacts bearer tokens and OpenAI/GitHub keys", () => {
    const raw = "Authorization: Bearer my-secret-jwt-token-value== and sk-proj1234567890abcdefghijklmn"
    const redacted = redactSensitiveText(raw)
    expect(redacted).toContain("Bearer [REDACTED_TOKEN]")
    expect(redacted).toContain("[REDACTED_OPENAI_KEY]")
    expect(redacted).not.toContain("my-secret-jwt-token-value")
    expect(redacted).not.toContain("sk-proj1234567890abcdefghijklmn")
  })

  it("redacts database credentials in connection strings", () => {
    const raw = "DATABASE_URL=postgresql://myuser:supersecretpass@localhost:5432/personal_workspace"
    const redacted = redactSensitiveText(raw)
    expect(redacted).not.toContain("supersecretpass")
    expect(redacted).toContain("postgresql://[REDACTED_CREDENTIALS]@[REDACTED_HOST]/[DB]")
  })

  it("redacts password fields", () => {
    const raw = "Config dump: password = 'super_secret_pw' token: 'my_auth_token'"
    const redacted = redactSensitiveText(raw)
    expect(redacted).not.toContain("super_secret_pw")
    expect(redacted).not.toContain("my_auth_token")
    expect(redacted).toContain("password: [REDACTED]")
    expect(redacted).toContain("token: [REDACTED]")
  })

  it("truncates long text exceeding max length", () => {
    const longString = "A".repeat(2000)
    const truncated = truncateText(longString, 500)
    expect(truncated.length).toBeLessThan(600)
    expect(truncated).toContain("... [truncated for Telegram, 1500 chars omitted]")
  })

  it("preserves short text without truncation", () => {
    const short = "All 5 tasks completed successfully."
    expect(truncateText(short, 500)).toBe(short)
  })

  it("combines redaction and truncation in sanitizeLog", () => {
    const raw = "Bearer secret-token-xyz " + "x".repeat(300)
    const sanitized = sanitizeLog(raw, 50)
    expect(sanitized).not.toContain("secret-token-xyz")
    expect(sanitized).toContain("Bearer [REDACTED_TOKEN]")
    expect(sanitized).toContain("... [truncated for Telegram")
  })
})
