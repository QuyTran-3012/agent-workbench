import { describe, expect, test } from "vitest"

import { AVATAR_MAX_LENGTH, isValidAvatar } from "@/modules/account/avatar"

describe("isValidAvatar", () => {
  test("accepts null and small png/jpeg/webp data URLs", () => {
    expect(isValidAvatar(null)).toBe(true)
    expect(isValidAvatar("data:image/png;base64,iVBORw0KGgo=")).toBe(true)
    expect(isValidAvatar("data:image/jpeg;base64,/9j/4AAQ")).toBe(true)
    expect(isValidAvatar("data:image/webp;base64,UklGRg==")).toBe(true)
  })

  test("rejects external URLs, svg, scripts and oversized data", () => {
    expect(isValidAvatar("https://evil.example/pixel.png")).toBe(false)
    expect(isValidAvatar("javascript:alert(1)")).toBe(false)
    expect(isValidAvatar("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false)
    expect(isValidAvatar('data:image/png;base64,abc"onerror=x')).toBe(false)
    expect(isValidAvatar(undefined)).toBe(false)
    expect(isValidAvatar(42)).toBe(false)
    const big = "data:image/png;base64," + "A".repeat(AVATAR_MAX_LENGTH)
    expect(isValidAvatar(big)).toBe(false)
  })
})
