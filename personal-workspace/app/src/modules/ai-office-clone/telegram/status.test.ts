import { describe, it, expect } from "vitest"
import { getTelegramConfigFromEnv, getTelegramServiceStatus } from "./status"

describe("Telegram Config & Status", () => {
  it("defaults to disabled when AI_OFFICE_CLONE_TELEGRAM_DISABLED is not set or set to 1", () => {
    const config1 = getTelegramConfigFromEnv({})
    expect(config1.disabled).toBe(true)

    const config2 = getTelegramConfigFromEnv({ AI_OFFICE_CLONE_TELEGRAM_DISABLED: "1" })
    expect(config2.disabled).toBe(true)

    const config3 = getTelegramConfigFromEnv({ AI_OFFICE_CLONE_TELEGRAM_DISABLED: "true" })
    expect(config3.disabled).toBe(true)
  })

  it("is enabled when AI_OFFICE_CLONE_TELEGRAM_DISABLED is set to 0 or false", () => {
    const config1 = getTelegramConfigFromEnv({
      AI_OFFICE_CLONE_TELEGRAM_DISABLED: "0",
      AI_OFFICE_CLONE_TELEGRAM_BOT_TOKEN: "mock_token",
    })
    expect(config1.disabled).toBe(false)
    expect(config1.botToken).toBe("mock_token")

    const config2 = getTelegramConfigFromEnv({
      AI_OFFICE_CLONE_TELEGRAM_DISABLED: "false",
    })
    expect(config2.disabled).toBe(false)
  })

  it("parses allowlist from comma or space separated strings", () => {
    const config = getTelegramConfigFromEnv({
      AI_OFFICE_CLONE_TELEGRAM_ALLOWLIST: "123456, 789012; @myadmin user3 -5",
    })
    expect(config.allowlist).toEqual([123456, 789012])
  })

  it("status never exposes bot token value", () => {
    const status = getTelegramServiceStatus({
      AI_OFFICE_CLONE_TELEGRAM_DISABLED: "0",
      AI_OFFICE_CLONE_TELEGRAM_BOT_TOKEN: "secret_token_12345",
      AI_OFFICE_CLONE_TELEGRAM_ALLOWLIST: "111,222",
    })

    expect(status.enabled).toBe(true)
    expect(status.configured).toBe(true)
    expect(status.allowlistCount).toBe(2)
    // Verify no field in status contains the token string
    expect(JSON.stringify(status)).not.toContain("secret_token_12345")
  })
})
