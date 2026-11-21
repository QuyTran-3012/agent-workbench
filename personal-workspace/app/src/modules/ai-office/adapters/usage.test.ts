import { describe, it, expect } from "vitest"
import { parseCliUsage } from "./usage"

describe("parseCliUsage", () => {
  it("claude: last result line, cache counted in input, cost kept", () => {
    const out = [
      "not json",
      JSON.stringify({ type: "result", total_cost_usd: 0.06, usage: { input_tokens: 2, cache_read_input_tokens: 100, cache_creation_input_tokens: 10, output_tokens: 4 } }),
    ].join("\n")
    expect(parseCliUsage("claude", out)).toEqual({ inputTokens: 112, outputTokens: 4, cachedTokens: 100, costUsd: 0.06 })
  })
  it("codex: sums turn.completed, no cost", () => {
    const t = JSON.stringify({ type: "turn.completed", usage: { input_tokens: 10, cached_input_tokens: 4, output_tokens: 2 } })
    expect(parseCliUsage("codex", `${t}\n${t}`)).toEqual({ inputTokens: 20, outputTokens: 4, cachedTokens: 8, costUsd: null })
  })
  it("agy: result event usage", () => {
    const out = JSON.stringify({ event: "result", result: { usage: { input_tokens: 9161, output_tokens: 34, cache_read_tokens: 0 } } })
    expect(parseCliUsage("agy", out)).toEqual({ inputTokens: 9161, outputTokens: 34, cachedTokens: 0, costUsd: null })
  })
  it("returns null without usage", () => {
    expect(parseCliUsage("claude", "{\"type\":\"assistant\"}")).toBeNull()
  })
})
