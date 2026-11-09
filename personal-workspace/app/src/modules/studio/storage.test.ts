import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { assetPath, storageRoot } from "@/modules/studio/storage"

describe("studio storage", () => {
  const originalEnv = process.env.STUDIO_STORAGE_DIR

  beforeEach(() => {
    delete process.env.STUDIO_STORAGE_DIR
  })

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.STUDIO_STORAGE_DIR = originalEnv
    } else {
      delete process.env.STUDIO_STORAGE_DIR
    }
  })

  test("storageRoot returns STUDIO_STORAGE_DIR when configured", () => {
    process.env.STUDIO_STORAGE_DIR = "D:/tmp-x"
    expect(storageRoot()).toBe("D:/tmp-x")
  })

  test("storageRoot falls back to claude-storage-local directory when env unset", () => {
    const root = storageRoot().replace(/\\/g, "/")
    expect(root).toMatch(/\/claude-storage-local$/)
  })

  test("assetPath builds path ending with studio/<userId>/library/<assetId>", () => {
    const path = assetPath("u1", "a1").replace(/\\/g, "/")
    expect(path.endsWith("studio/u1/library/a1")).toBe(true)
  })

  test("assetPath rejects traversal or invalid characters in userId and assetId", () => {
    expect(() => assetPath("../x", "a1")).toThrow("INVALID_ID")
    expect(() => assetPath("u1", "a/../b")).toThrow("INVALID_ID")
    expect(() => assetPath("u 1", "a1")).toThrow("INVALID_ID")
    expect(() => assetPath("", "a1")).toThrow("INVALID_ID")
    expect(() => assetPath("u1", "")).toThrow("INVALID_ID")
    expect(() => assetPath("u1", "a1$")).toThrow("INVALID_ID")
  })
})
