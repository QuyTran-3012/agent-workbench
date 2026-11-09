import { randomBytes } from "node:crypto"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { decryptSecret, encryptSecret, last4 } from "@/modules/studio/secret"

describe("studio secret encryption (AES-256-GCM)", () => {
  const originalKey = process.env.STUDIO_SECRET_KEY
  const validTestKey = randomBytes(32).toString("base64")

  beforeEach(() => {
    process.env.STUDIO_SECRET_KEY = validTestKey
  })

  afterEach(() => {
    if (originalKey !== undefined) {
      process.env.STUDIO_SECRET_KEY = originalKey
    } else {
      delete process.env.STUDIO_SECRET_KEY
    }
  })

  describe("encryptSecret and decryptSecret", () => {
    test("round trip: encrypts and decrypts back to exact original string", () => {
      const plaintext = "sk-test-apiKey-1234567890abcdef"
      const encrypted = encryptSecret(plaintext)
      expect(encrypted).not.toBe(plaintext)
      expect(decryptSecret(encrypted)).toBe(plaintext)
    })

    test("handles unicode, emojis, multi-line, and empty strings", () => {
      const cases = [
        "",
        "key-tiếng-việt-có-dấu-123",
        "sk-🔑🔥🚀-123456",
        "line1\nline2\nline3\r\nline4\twith-tabs",
      ]
      for (const str of cases) {
        const encrypted = encryptSecret(str)
        expect(decryptSecret(encrypted)).toBe(str)
      }
    })

    test("two encryptions of the same string produce different ciphertexts (random IV)", () => {
      const plaintext = "sk-repeated-key-12345678"
      const enc1 = encryptSecret(plaintext)
      const enc2 = encryptSecret(plaintext)
      expect(enc1).not.toBe(enc2)

      const parts1 = enc1.split(":")
      const parts2 = enc2.split(":")
      expect(parts1[1]).not.toBe(parts2[1]) // distinct IVs
    })

    test("ciphertext format matches v1:<iv b64>:<tag b64>:<data b64>", () => {
      const encrypted = encryptSecret("sample-key")
      const parts = encrypted.split(":")
      expect(parts.length).toBe(4)
      expect(parts[0]).toBe("v1")

      const ivBuf = Buffer.from(parts[1], "base64")
      const tagBuf = Buffer.from(parts[2], "base64")
      expect(ivBuf.length).toBe(12)
      expect(tagBuf.length).toBe(16)
    })

    test("ciphertext does not leak plaintext", () => {
      const sensitive = "super-secret-plain-api-key"
      const encrypted = encryptSecret(sensitive)
      expect(encrypted.includes(sensitive)).toBe(false)
    })

    test("tampering a character in ciphertext data throws", () => {
      const encrypted = encryptSecret("sk-sensitive-123")
      const parts = encrypted.split(":")
      // Mutate one character of the base64 data
      const data = parts[3]
      const mutatedChar = data[0] === "A" ? "B" : "A"
      const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${mutatedChar}${data.slice(1)}`

      expect(() => decryptSecret(tampered)).toThrow()
    })

    test("tampering with auth tag throws", () => {
      const encrypted = encryptSecret("sk-sensitive-123")
      const parts = encrypted.split(":")
      const tag = parts[2]
      const mutatedTag = tag[0] === "A" ? "B" : "A"
      const tampered = `${parts[0]}:${parts[1]}:${mutatedTag}${tag.slice(1)}:${parts[3]}`

      expect(() => decryptSecret(tampered)).toThrow()
    })

    test("tampering with IV throws", () => {
      const encrypted = encryptSecret("sk-sensitive-123")
      const parts = encrypted.split(":")
      const iv = parts[1]
      const mutatedIv = iv[0] === "A" ? "B" : "A"
      const tampered = `${parts[0]}:${mutatedIv}${iv.slice(1)}:${parts[2]}:${parts[3]}`

      expect(() => decryptSecret(tampered)).toThrow()
    })

    test("invalid ciphertext format throws without exposing key", () => {
      const invalidFormats = [
        "",
        "v2:abc:def:ghi",
        "v1:only-two-parts",
        "v1:part1:part2",
        "random-string-not-formatted",
        "v1:" + Buffer.alloc(8).toString("base64") + ":" + Buffer.alloc(16).toString("base64") + ":data", // iv != 12 bytes
        "v1:" + Buffer.alloc(12).toString("base64") + ":" + Buffer.alloc(8).toString("base64") + ":data", // tag != 16 bytes
      ]

      for (const bad of invalidFormats) {
        expect(() => decryptSecret(bad)).toThrow()
      }
    })
  })

  describe("STUDIO_SECRET_KEY validation", () => {
    test("throws STUDIO_SECRET_KEY_MISSING when env is unset", () => {
      delete process.env.STUDIO_SECRET_KEY
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")
      expect(() => decryptSecret("v1:a:b:c")).toThrow("STUDIO_SECRET_KEY_MISSING")
    })

    test("throws STUDIO_SECRET_KEY_MISSING when env is empty or whitespace", () => {
      process.env.STUDIO_SECRET_KEY = ""
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")

      process.env.STUDIO_SECRET_KEY = "   "
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")
    })

    test("throws STUDIO_SECRET_KEY_MISSING when env key is not 32 bytes (decoded length)", () => {
      // 16 bytes (128 bits)
      process.env.STUDIO_SECRET_KEY = randomBytes(16).toString("base64")
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")

      // 31 bytes
      process.env.STUDIO_SECRET_KEY = randomBytes(31).toString("base64")
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")

      // 33 bytes
      process.env.STUDIO_SECRET_KEY = randomBytes(33).toString("base64")
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")
    })

    test("throws STUDIO_SECRET_KEY_MISSING when env key is invalid base64", () => {
      process.env.STUDIO_SECRET_KEY = "not-valid-base64!@#$%^&*()_+"
      expect(() => encryptSecret("key")).toThrow("STUDIO_SECRET_KEY_MISSING")
    })

    test("error message does not contain secret key or env value", () => {
      const weirdKey = "short_invalid_secret_content_987654321"
      process.env.STUDIO_SECRET_KEY = weirdKey
      try {
        encryptSecret("key")
        expect.unreachable("should have thrown")
      } catch (err: unknown) {
        expect((err as Error).message).toBe("STUDIO_SECRET_KEY_MISSING")
        expect((err as Error).message.includes(weirdKey)).toBe(false)
      }
    })
  })

  describe("last4", () => {
    test("returns last 4 characters when string is longer than 4 chars", () => {
      expect(last4("sk-abcd1234")).toBe("1234")
      expect(last4("1234567890")).toBe("7890")
      expect(last4("abcdef")).toBe("cdef")
    })

    test("returns entire string when length is 4 or less", () => {
      expect(last4("1234")).toBe("1234")
      expect(last4("123")).toBe("123")
      expect(last4("12")).toBe("12")
      expect(last4("1")).toBe("1")
      expect(last4("")).toBe("")
    })

    test("returns empty string when input is not a string", () => {
      expect(last4(null as unknown as string)).toBe("")
      expect(last4(undefined as unknown as string)).toBe("")
    })
  })
})
