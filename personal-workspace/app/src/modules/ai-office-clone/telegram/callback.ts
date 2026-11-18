import { randomBytes } from "node:crypto"
import { Prisma } from "@/generated/prisma/client"
import { type PrismaTransactionClient } from "../events"
import { recordAuditLog } from "../audit"

export const CALLBACK_NONCE_TTL_MS = 10 * 60 * 1000 // 10 minutes

export class CallbackError extends Error {
  constructor(
    public readonly code:
      | "CALLBACK_NOT_FOUND"
      | "CALLBACK_EXPIRED"
      | "CALLBACK_REPLAY"
      | "CALLBACK_USER_MISMATCH"
      | "CALLBACK_ACTION_MISMATCH",
    message: string
  ) {
    super(message)
    this.name = "CallbackError"
  }
}

export interface CreateCallbackNonceParams {
  chatUserId: string
  chatId?: string
  action: string
  targetId: string
  payload?: Record<string, unknown>
  ttlMs?: number
}

export interface ConsumeCallbackNonceParams {
  nonce: string
  chatUserId: string
  expectedAction: string
}

export interface TelegramCallbackData {
  id: string
  nonce: string
  chatUserId: string
  chatId: string | null
  action: string
  targetId: string
  payload: Record<string, unknown> | null
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
}

/**
 * Creates a single-use callback nonce with 10-minute TTL and records an audit log.
 */
export async function createCallbackNonce(
  tx: PrismaTransactionClient,
  params: CreateCallbackNonceParams
): Promise<TelegramCallbackData> {
  const nonce = randomBytes(16).toString("hex")
  const ttlMs = params.ttlMs ?? CALLBACK_NONCE_TTL_MS
  const expiresAt = new Date(Date.now() + ttlMs)
  const payloadJson = (params.payload ?? Prisma.DbNull) as Prisma.InputJsonValue

  const record = await tx.aiOfficeCloneTelegramCallback.create({
    data: {
      nonce,
      chatUserId: params.chatUserId,
      chatId: params.chatId,
      action: params.action,
      targetId: params.targetId,
      payload: payloadJson,
      expiresAt,
    },
  })

  await recordAuditLog(tx, {
    actor: `telegram:${params.chatUserId}`,
    action: "telegram.callback.created",
    target: record.id,
    after: {
      nonce,
      action: params.action,
      targetId: params.targetId,
      expiresAt: expiresAt.toISOString(),
    },
  })

  return {
    id: record.id,
    nonce: record.nonce,
    chatUserId: record.chatUserId,
    chatId: record.chatId,
    action: record.action,
    targetId: record.targetId,
    payload: (record.payload as Record<string, unknown>) ?? null,
    expiresAt: record.expiresAt,
    usedAt: record.usedAt,
    createdAt: record.createdAt,
  }
}

/**
 * Consumes a callback nonce atomically.
 * Fails closed if not found, expired, already used (replay), or initiated by another user.
 */
export async function consumeCallbackNonce(
  tx: PrismaTransactionClient,
  params: ConsumeCallbackNonceParams
): Promise<TelegramCallbackData> {
  const existing = await tx.aiOfficeCloneTelegramCallback.findUnique({
    where: { nonce: params.nonce },
  })

  if (!existing) {
    throw new CallbackError("CALLBACK_NOT_FOUND", "Callback không tồn tại hoặc không hợp lệ.")
  }

  if (existing.usedAt !== null) {
    throw new CallbackError(
      "CALLBACK_REPLAY",
      "Callback đã được sử dụng trước đó (từ chối do replay)."
    )
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    throw new CallbackError("CALLBACK_EXPIRED", "Callback đã hết hạn (TTL 10 phút).")
  }

  if (existing.chatUserId !== params.chatUserId) {
    throw new CallbackError(
      "CALLBACK_USER_MISMATCH",
      "Người dùng thực hiện không khớp với chủ thể tạo callback."
    )
  }

  // Checked before the update so a forged action never burns the genuine nonce.
  if (existing.action !== params.expectedAction) {
    throw new CallbackError(
      "CALLBACK_ACTION_MISMATCH",
      "Hành động callback không khớp với nonce đã tạo."
    )
  }

  // Atomic update: only updates if usedAt is still null
  const updated = await tx.aiOfficeCloneTelegramCallback.update({
    where: {
      nonce: params.nonce,
      usedAt: null,
      action: params.expectedAction,
    },
    data: {
      usedAt: new Date(),
    },
  })

  await recordAuditLog(tx, {
    actor: `telegram:${params.chatUserId}`,
    action: "telegram.callback.consumed",
    target: updated.id,
    after: {
      nonce: updated.nonce,
      action: updated.action,
      targetId: updated.targetId,
      usedAt: updated.usedAt?.toISOString(),
    },
  })

  return {
    id: updated.id,
    nonce: updated.nonce,
    chatUserId: updated.chatUserId,
    chatId: updated.chatId,
    action: updated.action,
    targetId: updated.targetId,
    payload: (updated.payload as Record<string, unknown>) ?? null,
    expiresAt: updated.expiresAt,
    usedAt: updated.usedAt,
    createdAt: updated.createdAt,
  }
}
