import { describe, expect, it } from "vitest"
import { shortId, taskDisplayName } from "./display-name"

describe("shortId", () => {
  it("returns the first 8 characters of an id", () => {
    expect(shortId("a8e5ca23-1234-5678-9abc-def012345678")).toBe("a8e5ca23")
  })

  it("returns the full string when id has 8 or fewer characters", () => {
    expect(shortId("t1")).toBe("t1")
    expect(shortId("12345678")).toBe("12345678")
  })
})

describe("taskDisplayName", () => {
  it("returns 'KEY · title' when both key and title exist", () => {
    expect(
      taskDisplayName({
        id: "a8e5ca23-1234-5678-9abc-def012345678",
        key: "TASK-101",
        title: "P01-A · Khởi tạo app và cổng kiểm",
      })
    ).toBe("TASK-101 · P01-A · Khởi tạo app và cổng kiểm")
  })

  it("returns key alone when title is missing or blank", () => {
    expect(taskDisplayName({ id: "uuid-1", key: "TASK-101", title: null })).toBe("TASK-101")
    expect(taskDisplayName({ id: "uuid-1", key: "TASK-101", title: "   " })).toBe("TASK-101")
  })

  it("returns title alone when key is missing, blank, or equals id", () => {
    expect(taskDisplayName({ id: "uuid-1", key: null, title: "Setup Auth" })).toBe("Setup Auth")
    expect(taskDisplayName({ id: "uuid-1", key: "  ", title: "Setup Auth" })).toBe("Setup Auth")
    expect(
      taskDisplayName({
        id: "a8e5ca23-1234-5678-9abc-def012345678",
        key: "a8e5ca23-1234-5678-9abc-def012345678",
        title: "Setup Auth",
      })
    ).toBe("Setup Auth")
  })

  it("falls back to shortId when neither real key nor title exists", () => {
    expect(
      taskDisplayName({
        id: "a8e5ca23-1234-5678-9abc-def012345678",
        key: null,
        title: "",
      })
    ).toBe("a8e5ca23")
    expect(
      taskDisplayName({
        id: "a8e5ca23-1234-5678-9abc-def012345678",
        key: "a8e5ca23-1234-5678-9abc-def012345678",
        title: "",
      })
    ).toBe("a8e5ca23")
  })
})
