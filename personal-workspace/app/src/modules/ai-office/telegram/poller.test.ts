import { describe, it, expect, vi } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { FakeTelegramTransport } from "./transport"
import { TelegramPoller } from "./poller"

describe("Telegram Poller Lifecycle", () => {
  it("does not start polling or make network calls when disabled (default)", async () => {
    const fakeTransport = new FakeTelegramTransport()
    const getUpdatesSpy = vi.spyOn(fakeTransport, "getUpdates")

    const poller = new TelegramPoller({
      transport: fakeTransport,
      config: {
        disabled: true,
        allowlist: [123456],
      },
    })

    await poller.start()

    const status = poller.getStatus()
    expect(status.enabled).toBe(false)
    expect(status.polling).toBe(false)
    expect(getUpdatesSpy).not.toHaveBeenCalled()

    await poller.stop()
  })

  it("polls and dispatches updates when enabled with FakeTransport", async () => {
    const fakeTransport = new FakeTelegramTransport()
    const mockDb = {
      aiOfficeTask: {
        findMany: vi.fn().mockResolvedValue([
          { id: "task-1", key: "TASK-1", title: "Demo", state: "WAITING_APPROVAL" },
        ]),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      aiOfficeAuditLog: {
        create: vi.fn().mockResolvedValue({ id: "log-1" }),
      },
      $transaction: vi.fn(async (cb) => cb(mockDb)),
    } as unknown as PrismaClient

    const poller = new TelegramPoller({
      db: mockDb,
      transport: fakeTransport,
      config: {
        disabled: false,
        botToken: "fake_token",
        allowlist: [123456],
        pollIntervalMs: 10,
        pollTimeoutSec: 1,
      },
    })

    // Inject an update
    fakeTransport.pushUpdate({
      update_id: 1,
      message: {
        message_id: 10,
        chat: { id: 123456, type: "private" },
        from: { id: 123456 },
        date: Math.floor(Date.now() / 1000),
        text: "/status",
      },
    })

    await poller.start()

    // Wait a brief tick for update processing
    await new Promise((r) => setTimeout(r, 50))

    const status = poller.getStatus()
    expect(status.enabled).toBe(true)
    expect(status.polling).toBe(true)
    expect(status.allowlistCount).toBe(1)
    expect(fakeTransport.sentMessages.length).toBeGreaterThanOrEqual(1)

    await poller.stop()
    expect(poller.getStatus().polling).toBe(false)
  })
})
