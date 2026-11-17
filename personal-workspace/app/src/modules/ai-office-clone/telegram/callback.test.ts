import { describe, it, expect, vi } from "vitest"
import type { PrismaTransactionClient } from "../events"
import {
  createCallbackNonce,
  consumeCallbackNonce,
  CallbackError,
  CALLBACK_NONCE_TTL_MS,
} from "./callback"

interface MockCallbackRecord {
  id: string
  nonce: string
  chatUserId: string
  chatId?: string | null
  action: string
  targetId: string
  payload?: unknown
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
}

interface MockAuditRecord {
  id: string
  actor: string
  action: string
  target: string
  before?: unknown
  after?: unknown
  createdAt: Date
}

function createMockTx() {
  const store = new Map<string, MockCallbackRecord>()
  const auditLogs: MockAuditRecord[] = []

  const tx = {
    aiOfficeCloneTelegramCallback: {
      create: vi.fn(async ({ data }: { data: Omit<MockCallbackRecord, "id" | "usedAt" | "createdAt"> }) => {
        const record: MockCallbackRecord = {
          id: "cb-" + Math.random().toString(36).substring(2, 9),
          ...data,
          usedAt: null,
          createdAt: new Date(),
        }
        store.set(record.nonce, record)
        return record
      }),
      findUnique: vi.fn(async ({ where }: { where: { nonce: string } }) => {
        return store.get(where.nonce) ?? null
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { nonce: string; usedAt: null }
          data: Partial<MockCallbackRecord>
        }) => {
          const current = store.get(where.nonce)
          if (!current || current.usedAt !== null) {
            throw new Error("Record not found or already consumed")
          }
          const updated: MockCallbackRecord = { ...current, ...data }
          store.set(where.nonce, updated)
          return updated
        }
      ),
    },
    aiOfficeCloneAuditLog: {
      create: vi.fn(async ({ data }: { data: Omit<MockAuditRecord, "id" | "createdAt"> }) => {
        const log: MockAuditRecord = {
          id: "log-" + Math.random().toString(36).substring(2, 9),
          ...data,
          createdAt: new Date(),
        }
        auditLogs.push(log)
        return log
      }),
    },
  } as unknown as PrismaTransactionClient

  return {
    store,
    auditLogs,
    tx,
  }
}

describe("Telegram Callback Nonce & Anti-Replay", () => {
  it("creates a nonce with 10-minute TTL and records an audit log", async () => {
    const { tx, auditLogs } = createMockTx()
    const now = Date.now()

    const created = await createCallbackNonce(tx, {
      chatUserId: "12345",
      chatId: "67890",
      action: "approve",
      targetId: "task-101",
      payload: { planVersion: 1 },
    })

    expect(created.nonce).toBeDefined()
    expect(created.nonce.length).toBe(32) // 16 bytes hex
    expect(created.action).toBe("approve")
    expect(created.targetId).toBe("task-101")
    expect(created.usedAt).toBeNull()

    const ttl = created.expiresAt.getTime() - now
    expect(ttl).toBeGreaterThan(CALLBACK_NONCE_TTL_MS - 5000)
    expect(ttl).toBeLessThanOrEqual(CALLBACK_NONCE_TTL_MS + 5000)

    expect(auditLogs).toHaveLength(1)
    expect(auditLogs[0].action).toBe("telegram.callback.created")
    expect(auditLogs[0].actor).toBe("telegram:12345")
  })

  it("consumes nonce successfully on first call", async () => {
    const { tx, auditLogs } = createMockTx()
    const created = await createCallbackNonce(tx, {
      chatUserId: "user-1",
      action: "start",
      targetId: "task-202",
    })

    const consumed = await consumeCallbackNonce(tx, {
      nonce: created.nonce,
      chatUserId: "user-1",
      expectedAction: "start",
    })

    expect(consumed.usedAt).toBeInstanceOf(Date)
    expect(auditLogs).toHaveLength(2)
    expect(auditLogs[1].action).toBe("telegram.callback.consumed")
  })

  it("rejects duplicate consumption (anti-replay)", async () => {
    const { tx } = createMockTx()
    const created = await createCallbackNonce(tx, {
      chatUserId: "user-1",
      action: "approve",
      targetId: "task-303",
    })

    // First consumption succeeds
    await consumeCallbackNonce(tx, {
      nonce: created.nonce,
      chatUserId: "user-1",
      expectedAction: "approve",
    })

    // Second consumption must fail with CALLBACK_REPLAY
    await expect(
      consumeCallbackNonce(tx, {
        nonce: created.nonce,
        chatUserId: "user-1",
        expectedAction: "approve",
      })
    ).rejects.toThrowError(CallbackError)

    try {
      await consumeCallbackNonce(tx, {
        nonce: created.nonce,
        chatUserId: "user-1",
        expectedAction: "approve",
      })
    } catch (err) {
      expect((err as CallbackError).code).toBe("CALLBACK_REPLAY")
    }
  })

  it("rejects consumption of expired callback", async () => {
    const { tx } = createMockTx()
    // Create callback with negative TTL (already expired)
    const created = await createCallbackNonce(tx, {
      chatUserId: "user-1",
      action: "approve",
      targetId: "task-404",
      ttlMs: -1000,
    })

    await expect(
      consumeCallbackNonce(tx, {
        nonce: created.nonce,
        chatUserId: "user-1",
        expectedAction: "approve",
      })
    ).rejects.toThrowError(CallbackError)

    try {
      await consumeCallbackNonce(tx, {
        nonce: created.nonce,
        chatUserId: "user-1",
        expectedAction: "approve",
      })
    } catch (err) {
      expect((err as CallbackError).code).toBe("CALLBACK_EXPIRED")
    }
  })

  it("rejects consumption by a mismatched user ID", async () => {
    const { tx } = createMockTx()
    const created = await createCallbackNonce(tx, {
      chatUserId: "authorized-owner",
      action: "start",
      targetId: "task-505",
    })

    await expect(
      consumeCallbackNonce(tx, {
        nonce: created.nonce,
        chatUserId: "attacker-user-id",
        expectedAction: "start",
      })
    ).rejects.toThrowError(CallbackError)

    try {
      await consumeCallbackNonce(tx, {
        nonce: created.nonce,
        chatUserId: "attacker-user-id",
        expectedAction: "start",
      })
    } catch (err) {
      expect((err as CallbackError).code).toBe("CALLBACK_USER_MISMATCH")
    }
  })

  it("rejects non-existent nonce", async () => {
    const { tx } = createMockTx()
    await expect(
      consumeCallbackNonce(tx, {
        nonce: "non-existent-nonce",
        chatUserId: "user-1",
        expectedAction: "start",
      })
    ).rejects.toThrowError(CallbackError)

    try {
      await consumeCallbackNonce(tx, {
        nonce: "non-existent-nonce",
        chatUserId: "user-1",
        expectedAction: "start",
      })
    } catch (err) {
      expect((err as CallbackError).code).toBe("CALLBACK_NOT_FOUND")
    }
  })

  it("rejects a callback whose action differs from the stored nonce action without burning it", async () => {
    const { tx, store } = createMockTx()
    const created = await createCallbackNonce(tx, {
      chatUserId: "42",
      action: "approve",
      targetId: "task-606",
    })

    await expect(
      consumeCallbackNonce(tx, { nonce: created.nonce, chatUserId: "42", expectedAction: "start" })
    ).rejects.toMatchObject({ code: "CALLBACK_ACTION_MISMATCH" })
    expect(store.get(created.nonce)?.usedAt).toBeNull()
  })
})
