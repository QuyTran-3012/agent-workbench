import { describe, expect, it } from "vitest"
import {
  defaultModel,
  effortsFor,
  isValidSelection,
  LEGACY_AGY_MODELS,
  modelsFor,
  resolveAgyModel,
  type ModelCli,
} from "./model-catalog"

describe("model-catalog", () => {
  it("luna has no ultra", () => {
    const lunaEfforts = effortsFor("codex", "gpt-6-luna")
    expect(lunaEfforts).not.toContain("ultra")
    expect(lunaEfforts).toEqual(["low", "medium", "high", "xhigh", "max"])

    const luna56Efforts = effortsFor("codex", "gpt-5.6-luna")
    expect(luna56Efforts).not.toContain("ultra")

    expect(isValidSelection("codex", "gpt-6-luna", "ultra")).toBe(false)
  })

  it("sol has ultra", () => {
    const solEfforts = effortsFor("codex", "gpt-6.2-sol")
    expect(solEfforts).toContain("ultra")
    expect(solEfforts).toEqual(["low", "medium", "high", "xhigh", "max", "ultra"])

    const sol61Efforts = effortsFor("codex", "gpt-6.1-sol")
    expect(sol61Efforts).toContain("ultra")

    expect(isValidSelection("codex", "gpt-6.2-sol", "ultra")).toBe(true)
    expect(isValidSelection("codex", "gpt-6.1-sol", "ultra")).toBe(true)
  })

  it("each default model is in its list", () => {
    const clis: ModelCli[] = ["claude", "agy", "codex"]
    for (const cli of clis) {
      const def = defaultModel(cli)
      expect(def).toBeDefined()
      expect(modelsFor(cli)).toContain(def!)
    }

    expect(defaultModel("claude")).toBe("opus")
    expect(defaultModel("codex")).toBe("gpt-6-luna")
    expect(defaultModel("agy")).toBe("gemini-4-hydrogen-medium")
  })

  it("agy catalog defaults to gemini-4-hydrogen-medium and lists no gemini-3.8", () => {
    expect(defaultModel("agy")).toBe("gemini-4-hydrogen-medium")
    const agyModels = modelsFor("agy")
    expect(agyModels).toEqual([
      "gemini-4-hydrogen-xhigh",
      "gemini-4-hydrogen-high",
      "gemini-4-hydrogen-medium",
      "gemini-4-hydrogen-low",
      "claude-sonnet-4-6",
      "claude-opus-4-6-thinking",
      "gpt-oss-120b-medium",
    ])
    expect(agyModels.some((m) => m.includes("gemini-3.8"))).toBe(false)
  })

  it("resolveAgyModel maps 3.8 flash ids to hydrogen and leaves others unchanged", () => {
    expect(LEGACY_AGY_MODELS).toEqual({
      "gemini-3.8-flash-low": "gemini-4-hydrogen-low",
      "gemini-3.8-flash-medium": "gemini-4-hydrogen-medium",
      "gemini-3.8-flash-high": "gemini-4-hydrogen-high",
    })
    expect(resolveAgyModel("gemini-3.8-flash-low")).toBe("gemini-4-hydrogen-low")
    expect(resolveAgyModel("gemini-3.8-flash-medium")).toBe("gemini-4-hydrogen-medium")
    expect(resolveAgyModel("gemini-3.8-flash-high")).toBe("gemini-4-hydrogen-high")
    expect(resolveAgyModel("gemini-4-hydrogen-xhigh")).toBe("gemini-4-hydrogen-xhigh")
    expect(resolveAgyModel("claude-sonnet-4-6")).toBe("claude-sonnet-4-6")
  })

  it("empty effort valid", () => {
    expect(isValidSelection("claude", "opus", "")).toBe(true)
    expect(isValidSelection("claude", "opus", undefined)).toBe(true)
    expect(isValidSelection("claude", "opus", null)).toBe(true)
    expect(isValidSelection("codex", "gpt-6-luna", "")).toBe(true)
    expect(isValidSelection("agy", "gemini-4-hydrogen-medium", "")).toBe(true)
  })

  it("unknown model invalid", () => {
    expect(isValidSelection("claude", "unknown-model", "medium")).toBe(false)
    expect(isValidSelection("claude", "unknown-model", "")).toBe(false)
    expect(isValidSelection("claude", "unknown-model")).toBe(false)
    expect(isValidSelection("agy", "gpt-4", "medium")).toBe(false)
    expect(isValidSelection("codex", "claude-opus", "medium")).toBe(false)
    expect(isValidSelection("claude", "", "medium")).toBe(false)
    expect(isValidSelection("claude", null, "medium")).toBe(false)
    expect(isValidSelection("unknown-cli", "opus", "medium")).toBe(false)
  })

  it("preserves validity of seeded profiles", () => {
    expect(isValidSelection("claude", "opus", "medium")).toBe(true)
    expect(isValidSelection("claude", "sonnet", "medium")).toBe(true)
    expect(isValidSelection("agy", "gemini-4-hydrogen-medium", "")).toBe(true)
    // agy effort lives in the model id; a separate effort is rejected by agy 1.5.13
    expect(isValidSelection("agy", "gemini-4-hydrogen-medium", "medium")).toBe(false)
    expect(isValidSelection("codex", "gpt-6-luna", "medium")).toBe(true)
    expect(isValidSelection("codex", "gpt-6-luna", "low")).toBe(true)
    expect(isValidSelection("codex", "gpt-6.1-sol", "medium")).toBe(true)
  })

  it("rejects ultra for claude and agy", () => {
    expect(isValidSelection("claude", "opus", "ultra")).toBe(false)
    expect(isValidSelection("agy", "gemini-4-hydrogen-medium", "ultra")).toBe(false)
  })
})
