import { describe, expect, it } from "vitest"
import { ExamplesFileSchema, RunnableExampleSchema } from "./schema"

describe("Examples schema", () => {
  const validExample = {
    id: "ex-event-loop-1",
    title: "Macro vs Micro task",
    description: "Quan sát thứ tự chạy giữa setTimeout và Promise",
    language: "javascript" as const,
    code: `console.log("Start");\nsetTimeout(() => console.log("Timeout"), 0);\nPromise.resolve().then(() => console.log("Promise"));\nconsole.log("End");`,
    expectedOutput: ["Start", "End", "Promise", "Timeout"],
    flow: [
      { line: 1, output: "Start", note: "Chạy console.log đồng bộ đầu tiên" },
      { line: 2, note: "Đăng ký callback setTimeout vào Macrotask queue" },
      { line: 3, note: "Đăng ký Promise callback vào Microtask queue" },
      { line: 4, output: "End", note: "Chạy console.log đồng bộ cuối" },
      { output: "Promise", note: "Event loop vét Microtask queue trước" },
      { output: "Timeout", note: "Event loop lấy callback từ Macrotask queue" },
    ],
  }

  it("validates a well-formed examples file", () => {
    const data = {
      lessonId: "01",
      examples: [validExample],
    }
    const result = ExamplesFileSchema.safeParse(data)
    expect(result.success).toBe(true)
  })

  it("fails if lessonId is not 2 digits", () => {
    const result = ExamplesFileSchema.safeParse({
      lessonId: "1",
      examples: [validExample],
    })
    expect(result.success).toBe(false)
  })

  it("fails if examples array is empty", () => {
    const result = ExamplesFileSchema.safeParse({
      lessonId: "01",
      examples: [],
    })
    expect(result.success).toBe(false)
  })

  it("fails if duplicate example ids exist", () => {
    const result = ExamplesFileSchema.safeParse({
      lessonId: "01",
      examples: [validExample, { ...validExample, title: "Other title" }],
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("unique")
    }
  })

  it("fails if code exceeds 8000 characters", () => {
    const longCode = "a".repeat(8001)
    const result = RunnableExampleSchema.safeParse({
      ...validExample,
      code: longCode,
    })
    expect(result.success).toBe(false)
  })

  it("fails if flow step line is less than 1 or not integer", () => {
    const result = RunnableExampleSchema.safeParse({
      ...validExample,
      flow: [{ line: 0, note: "invalid" }],
    })
    expect(result.success).toBe(false)

    const floatResult = RunnableExampleSchema.safeParse({
      ...validExample,
      flow: [{ line: 1.5, note: "invalid" }],
    })
    expect(floatResult.success).toBe(false)
  })

  it("fails if language is not javascript", () => {
    const result = RunnableExampleSchema.safeParse({
      ...validExample,
      language: "typescript",
    })
    expect(result.success).toBe(false)
  })
})
