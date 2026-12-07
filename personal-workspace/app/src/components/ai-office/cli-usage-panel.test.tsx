import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CliUsagePanel, usageBarColor } from "./cli-usage-panel"

const html = (el: React.ReactElement) => renderToString(el).replace(/<!-- -->/g, "")
const win = { key: "5h" as const, group: null, usedPercent: 42, resetsAt: null, resetsText: "3pm" }

describe("CliUsagePanel", () => {
  it("renders percent in both locales", () => {
    const usage = { claude: { cli: "claude" as const, windows: [win], error: null, checkedAt: "2026-11-30T01:00:00Z" }, agy: null, codex: null }
    expect(html(<CliUsagePanel initialUsage={usage} locale="vi" />)).toContain("42% đã dùng")
    expect(html(<CliUsagePanel initialUsage={usage} locale="en" />)).toContain("42% used")
  })
  it("colors by threshold", () => {
    expect(usageBarColor(10)).toBe("bg-emerald-500")
    expect(usageBarColor(75)).toBe("bg-amber-500")
    expect(usageBarColor(95)).toBe("bg-red-500")
  })
})
