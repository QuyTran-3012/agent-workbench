import { describe, it, expect } from "vitest"
import { FakeTelegramTransport, HttpTelegramTransport } from "./transport"

describe("Telegram Transport", () => {
  it("FakeTelegramTransport collects messages and callbacks in memory without network calls", async () => {
    const fake = new FakeTelegramTransport()

    const me = await fake.getMe()
    expect(me.username).toBe("fake_ai_office_clone_bot")

    const sendRes = await fake.sendMessage({
      chat_id: 12345,
      text: "Test fake message",
    })
    expect(sendRes.ok).toBe(true)
    expect(fake.sentMessages).toHaveLength(1)
    expect(fake.sentMessages[0].text).toBe("Test fake message")

    const cbRes = await fake.answerCallbackQuery({
      callback_query_id: "query-1",
      text: "Done",
    })
    expect(cbRes).toBe(true)
    expect(fake.answeredCallbacks).toHaveLength(1)

    // Injected updates
    fake.pushUpdate({
      update_id: 101,
      message: {
        message_id: 1,
        chat: { id: 12345, type: "private" },
        date: Math.floor(Date.now() / 1000),
        text: "/status",
      },
    })

    const updates = await fake.getUpdates()
    expect(updates).toHaveLength(1)
    expect(updates[0].update_id).toBe(101)

    // Drain check
    const drained = await fake.getUpdates()
    expect(drained).toHaveLength(0)

    fake.reset()
    expect(fake.sentMessages).toHaveLength(0)
    expect(fake.answeredCallbacks).toHaveLength(0)
  })

  it("HttpTelegramTransport fails closed if initialized with empty token", () => {
    expect(() => new HttpTelegramTransport("")).toThrowError(
      "HttpTelegramTransport requires a valid non-empty Telegram bot token."
    )
    expect(() => new HttpTelegramTransport("   ")).toThrowError()
  })
})
