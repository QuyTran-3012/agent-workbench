import path from "node:path"

import { afterEach, beforeEach, describe, expect, test } from "vitest"

import {
  assetPath,
  clipPath,
  museProfileDir,
  storageRoot,
  videoDir,
} from "@/modules/studio/storage"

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

  test("museProfileDir builds path ending with muse-profiles/u1/a1", () => {
    const result = museProfileDir("u1", "a1")
    expect(result.endsWith(path.join("muse-profiles", "u1", "a1"))).toBe(true)
  })

  test("museProfileDir rejects traversal or invalid ids", () => {
    expect(() => museProfileDir("../x", "a1")).toThrow("INVALID_ID")
    expect(() => museProfileDir("u1", "../x")).toThrow("INVALID_ID")
    expect(() => museProfileDir("", "a1")).toThrow("INVALID_ID")
    expect(() => museProfileDir("u1", "")).toThrow("INVALID_ID")
  })

  test("clipPath builds path ending with studio/u1/videos/v1/clips/s1/2.mp4", () => {
    const result = clipPath("u1", "v1", "s1", 2)
    expect(
      result.endsWith(
        path.join("studio", "u1", "videos", "v1", "clips", "s1", "2.mp4"),
      ),
    ).toBe(true)
  })

  test("clipPath rejects traversal or invalid ids and invalid versions", () => {
    expect(() => clipPath("../x", "v1", "s1", 2)).toThrow("INVALID_ID")
    expect(() => clipPath("u1", "../x", "s1", 2)).toThrow("INVALID_ID")
    expect(() => clipPath("u1", "v1", "../x", 2)).toThrow("INVALID_ID")
    expect(() => clipPath("u1", "v1", "s1", 0)).toThrow("INVALID_ID")
    expect(() => clipPath("u1", "v1", "s1", 1.5)).toThrow("INVALID_ID")
    expect(() => clipPath("u1", "v1", "s1", -1)).toThrow("INVALID_ID")
    expect(() => clipPath("u1", "v1", "s1", Number.NaN)).toThrow("INVALID_ID")
  })

  test("videoDir builds path ending with studio/u1/videos/v1", () => {
    const result = videoDir("u1", "v1")
    expect(result.endsWith(path.join("studio", "u1", "videos", "v1"))).toBe(true)
  })

  test("videoDir rejects traversal or invalid ids", () => {
    expect(() => videoDir("../x", "v1")).toThrow("INVALID_ID")
    expect(() => videoDir("u1", "../x")).toThrow("INVALID_ID")
    expect(() => videoDir("", "v1")).toThrow("INVALID_ID")
    expect(() => videoDir("u1", "")).toThrow("INVALID_ID")
  })
})
