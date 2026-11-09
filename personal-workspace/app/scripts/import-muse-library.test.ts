import { describe, expect, it } from "vitest"
import { parseArgs, parseLabItem } from "./import-muse-library"

describe("parseLabItem", () => {
  it("parses fat-black-cat with commas and newlines per Step 1 spec", () => {
    const parsed = parseLabItem(
      "fat-black-cat.txt",
      "Mèo đen béo,  lông mượt\n mắt vàng"
    )
    expect(parsed).toEqual({
      slug: "fat-black-cat",
      name: "Mèo đen béo",
      description: "Mèo đen béo, lông mượt mắt vàng",
    })
  })

  it("handles description without comma", () => {
    const parsed = parseLabItem(
      "forest-meadow.txt",
      "Đồng cỏ xanh trong rừng kiểu tranh hoạt hình 2D"
    )
    expect(parsed).toEqual({
      slug: "forest-meadow",
      name: "Đồng cỏ xanh trong rừng kiểu tranh hoạt hình 2D",
      description: "Đồng cỏ xanh trong rừng kiểu tranh hoạt hình 2D",
    })
  })

  it("handles multiple whitespaces, tabs and newlines cleanly", () => {
    const parsed = parseLabItem(
      "hamster.txt",
      "  Chuột hamster trắng,   tai hồng\t\n  mắt đen láy   "
    )
    expect(parsed).toEqual({
      slug: "hamster",
      name: "Chuột hamster trắng",
      description: "Chuột hamster trắng, tai hồng mắt đen láy",
    })
  })

  it("handles fileName without .txt extension and case-insensitive .TXT", () => {
    const parsed1 = parseLabItem("simple-hero", "Người hùng áo đỏ, dũng cảm")
    expect(parsed1.slug).toBe("simple-hero")
    expect(parsed1.name).toBe("Người hùng áo đỏ")

    const parsed2 = parseLabItem("hero-caps.TXT", "Hiệp sĩ áo giáp, kiên cường")
    expect(parsed2.slug).toBe("hero-caps")
  })

  it("truncates name to 120 chars if longer than 120 chars without comma", () => {
    const longText = "A".repeat(150)
    const parsed = parseLabItem("long-item.txt", longText)
    expect(parsed.name.length).toBe(120)
    expect(parsed.name).toBe("A".repeat(120))
    expect(parsed.description.length).toBe(150)
  })
})

describe("parseArgs", () => {
  it("parses --email <email>", () => {
    expect(parseArgs(["--email", "test@example.com"])).toEqual({
      email: "test@example.com",
    })
  })

  it("parses --email=<email>", () => {
    expect(parseArgs(["--email=user@domain.vn"])).toEqual({
      email: "user@domain.vn",
    })
  })

  it("parses positional email argument", () => {
    expect(parseArgs(["admin@site.org"])).toEqual({
      email: "admin@site.org",
    })
  })

  it("returns undefined when no email provided", () => {
    expect(parseArgs([])).toEqual({
      email: undefined,
    })
    expect(parseArgs(["--other-flag"])).toEqual({
      email: undefined,
    })
  })
})
