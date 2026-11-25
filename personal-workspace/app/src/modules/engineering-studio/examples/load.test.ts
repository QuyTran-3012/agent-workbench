import { describe, expect, it, vi } from "vitest"
import * as catalog from "@/modules/engineering-studio/catalog"
import { loadExamples } from "./load"

describe("loadExamples", () => {
  it("returns null when file does not exist (ENOENT)", async () => {
    const spy = vi.spyOn(catalog, "readContentFile").mockRejectedValue({
      code: "ENOENT",
      message: "File not found",
    })

    const result = await loadExamples("99", "/test/dir")
    expect(result).toBeNull()
    spy.mockRestore()
  })

  it("throws clear error on invalid JSON", async () => {
    const spy = vi.spyOn(catalog, "readContentFile").mockResolvedValue("invalid json content {")

    await expect(loadExamples("01", "/test/dir")).rejects.toThrow(
      'Invalid JSON in examples for lesson "01"'
    )
    spy.mockRestore()
  })

  it("throws clear error on schema violation", async () => {
    const spy = vi.spyOn(catalog, "readContentFile").mockResolvedValue(
      JSON.stringify({
        lessonId: "01",
        examples: [],
      })
    )

    await expect(loadExamples("01", "/test/dir")).rejects.toThrow(
      'Invalid examples schema for lesson "01"'
    )
    spy.mockRestore()
  })

  it("throws clear error on lessonId mismatch", async () => {
    const spy = vi.spyOn(catalog, "readContentFile").mockResolvedValue(
      JSON.stringify({
        lessonId: "02",
        examples: [
          {
            id: "ex-1",
            title: "Test",
            language: "javascript",
            code: "console.log(1)",
            expectedOutput: ["1"],
            flow: [{ note: "step 1" }],
          },
        ],
      })
    )

    await expect(loadExamples("01", "/test/dir")).rejects.toThrow(
      'Examples lessonId mismatch: expected "01", found "02"'
    )
    spy.mockRestore()
  })

  it("returns parsed examples file on success", async () => {
    const validData = {
      lessonId: "01",
      examples: [
        {
          id: "ex-1",
          title: "Test",
          language: "javascript" as const,
          code: "console.log(1)",
          expectedOutput: ["1"],
          flow: [{ line: 1, output: "1", note: "step 1" }],
        },
      ],
    }
    const spy = vi.spyOn(catalog, "readContentFile").mockResolvedValue(JSON.stringify(validData))

    const result = await loadExamples("01", "/test/dir")
    expect(result).toEqual(validData)
    spy.mockRestore()
  })
})
