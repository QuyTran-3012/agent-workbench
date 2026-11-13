import { describe, expect, it } from "vitest"
import {
  decryptSecret,
  encryptSecret,
  formatMaskedKey,
  last4,
} from "./secret"

describe("API Keys Secret & Encryption", () => {
  it("encrypts and decrypts secret string roundtrip correctly", () => {
    const original = "sk-deepseek-live-secret-key-1234567890abcdef"
    const encrypted = encryptSecret(original)

    expect(encrypted).not.toBe(original)
    expect(encrypted.startsWith("v1:")).toBe(true)

    const decrypted = decryptSecret(encrypted)
    expect(decrypted).toBe(original)
  })

  it("produces unique ciphertexts for identical plaintext due to random IV", () => {
    const plain = "identical-secret-key"
    const enc1 = encryptSecret(plain)
    const enc2 = encryptSecret(plain)

    expect(enc1).not.toBe(enc2)
    expect(decryptSecret(enc1)).toBe(plain)
    expect(decryptSecret(enc2)).toBe(plain)
  })

  it("throws DECRYPTION_FAILED if ciphertext or auth tag was tampered with", () => {
    const encrypted = encryptSecret("sample-key")
    const parts = encrypted.split(":")
    const tag = parts[2]
    const mutatedTag = tag[0] === "A" ? "B" : "A"
    const tampered = `${parts[0]}:${parts[1]}:${mutatedTag}${tag.slice(1)}:${parts[3]}`

    expect(() => decryptSecret(tampered)).toThrow("DECRYPTION_FAILED")
  })

  it("extracts last 4 characters correctly", () => {
    expect(last4("AIzaSyFakeKey1234")).toBe("1234")
    expect(last4("abc")).toBe("abc")
    expect(last4("")).toBe("")
  })

  it("formats masked key correctly for UI", () => {
    expect(formatMaskedKey("a1b2")).toBe("••••••••••••a1b2")
    expect(formatMaskedKey(null)).toBe("Chưa thiết lập")
    expect(formatMaskedKey("")).toBe("Chưa thiết lập")
  })
})
