import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

const BASE64_REGEX =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/
const IV_LENGTH = 12
const TAG_LENGTH = 16
const KEY_LENGTH = 32

function getSecretKey(): Buffer {
  const raw = process.env.API_SECRET_KEY || process.env.STUDIO_SECRET_KEY
  if (!raw || typeof raw !== "string" || raw.trim() === "") {
    throw new Error("API_SECRET_KEY_MISSING")
  }

  const trimmed = raw.trim()
  if (!BASE64_REGEX.test(trimmed)) {
    throw new Error("API_SECRET_KEY_INVALID_BASE64")
  }

  const buf = Buffer.from(trimmed, "base64")
  if (buf.length !== KEY_LENGTH) {
    throw new Error("API_SECRET_KEY_INVALID_LENGTH")
  }

  return buf
}

/**
 * Mã hóa khóa bí mật bằng thuật toán AES-256-GCM.
 * Định dạng lưu trữ: `v1:<iv b64>:<tag b64>:<data b64>`
 */
export function encryptSecret(plain: string): string {
  const key = getSecretKey()
  if (typeof plain !== "string") {
    throw new Error("INVALID_INPUT")
  }

  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: TAG_LENGTH,
  })
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()

  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${data.toString("base64")}`
}

/**
 * Giải mã khóa đã mã hóa AES-256-GCM.
 * Ném lỗi nếu định dạng không khớp hoặc dữ liệu bị can thiệp.
 */
export function decryptSecret(enc: string): string {
  const key = getSecretKey()
  if (typeof enc !== "string") {
    throw new Error("DECRYPTION_FAILED")
  }

  const parts = enc.split(":")
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("DECRYPTION_FAILED")
  }

  const [, ivB64, tagB64, dataB64] = parts
  const iv = Buffer.from(ivB64, "base64")
  const tag = Buffer.from(tagB64, "base64")
  const data = Buffer.from(dataB64, "base64")

  if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new Error("DECRYPTION_FAILED")
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv, {
      authTagLength: TAG_LENGTH,
    })
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
  } catch {
    throw new Error("DECRYPTION_FAILED")
  }
}

/**
 * Lấy 4 ký tự cuối của chuỗi khóa để phục vụ hiển thị che an toàn.
 */
export function last4(plain: string): string {
  if (typeof plain !== "string") {
    return ""
  }
  return plain.slice(-4)
}

/**
 * Tạo chuỗi che hiển thị cho giao diện (UI).
 * Ví dụ: `••••••••••••a1b2` hoặc `••••••••••••`.
 */
export function formatMaskedKey(last4Chars: string | null | undefined): string {
  if (!last4Chars || last4Chars.trim() === "") {
    return "Chưa thiết lập"
  }
  return `••••••••••••${last4Chars}`
}
