import { describe, expect, it } from "vitest"
import { parseAgyUsage, parseClaudeUsage, parseCodexUsage } from "./cli-usage"

describe("parseClaudeUsage", () => {
  it("reads session and week lines", () => {
    const text = [
      "Current session: 18% used · resets Nov 30, 3:10pm (Asia/Ho_Chi_Minh)",
      "Current week (all models): 96% used · resets Dec 1, 12pm (Asia/Ho_Chi_Minh)",
    ].join("\n")
    expect(parseClaudeUsage(text)).toEqual([
      { key: "5h", group: null, usedPercent: 18, resetsAt: null, resetsText: "Nov 30, 3:10pm (Asia/Ho_Chi_Minh)" },
      { key: "week", group: "all models", usedPercent: 96, resetsAt: null, resetsText: "Dec 1, 12pm (Asia/Ho_Chi_Minh)" },
    ])
  })
  it("returns nothing for unrelated text", () => {
    expect(parseClaudeUsage("hello")).toEqual([])
  })
})

describe("parseAgyUsage", () => {
  it("turns remaining fraction into percent used", () => {
    const json = JSON.stringify({
      status: "SUCCESS",
      command: {
        name: "usage",
        data: {
          groups: [
            { name: "Gemini models", buckets: [{ window: "weekly", remaining_fraction: 0, reset_time: "2026-12-03T09:39:24Z" }, { window: "5h", remaining_fraction: 0.94 }] },
          ],
        },
      },
    })
    expect(parseAgyUsage(json)).toEqual([
      { key: "week", group: "Gemini", usedPercent: 100, resetsAt: "2026-12-03T09:39:24Z", resetsText: null },
      { key: "5h", group: "Gemini", usedPercent: 6, resetsAt: null, resetsText: null },
    ])
  })
  it("throws when agy treats /usage as a prompt", () => {
    expect(() => parseAgyUsage(JSON.stringify({ status: "SUCCESS" }))).toThrow()
  })
})

describe("parseCodexUsage", () => {
  it("maps primary to 5h and secondary to week", () => {
    const out = parseCodexUsage({
      rateLimits: {
        primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 1796028077 },
        secondary: { usedPercent: 19, windowDurationMins: 10080, resetsAt: 1796454901 },
      },
    })
    expect(out.map((w) => [w.key, w.usedPercent])).toEqual([["5h", 0], ["week", 19]])
    expect(out[0].resetsAt).toMatch(/^\d{4}-/)
  })
})
