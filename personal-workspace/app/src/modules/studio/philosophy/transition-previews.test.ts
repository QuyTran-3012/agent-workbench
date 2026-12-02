import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { transitionPreviewDir, transitionPreviewPath } from "./transition-previews"

describe("transition-previews", () => {
  const originalStorageDir = process.env.STUDIO_STORAGE_DIR

  afterEach(() => {
    if (originalStorageDir === undefined) {
      delete process.env.STUDIO_STORAGE_DIR
    } else {
      process.env.STUDIO_STORAGE_DIR = originalStorageDir
    }
  })

  it("returns previews/transitions/<id>.mp4 under storageRoot() for a valid id", () => {
    process.env.STUDIO_STORAGE_DIR = "/tmp/studio-storage-test"
    expect(transitionPreviewDir()).toBe(path.join("/tmp/studio-storage-test", "previews", "transitions"))
    expect(transitionPreviewPath("iris")).toBe(
      path.join("/tmp/studio-storage-test", "previews", "transitions", "iris.mp4")
    )
    expect(transitionPreviewPath("dissolve")).toBe(
      path.join("/tmp/studio-storage-test", "previews", "transitions", "dissolve.mp4")
    )
  })

  it("returns null for invalid, empty, or path-traversal ids", () => {
    expect(transitionPreviewPath("../etc/passwd")).toBeNull()
    expect(transitionPreviewPath("bogus")).toBeNull()
    expect(transitionPreviewPath("")).toBeNull()
    expect(transitionPreviewPath("iris/../../secret")).toBeNull()
    expect(transitionPreviewPath("constructor")).toBeNull()
  })
})
