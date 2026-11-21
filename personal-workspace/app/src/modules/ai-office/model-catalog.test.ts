import { describe, expect, it } from "vitest"
import {
  defaultModel,
  effortsFor,
  isValidSelection,
  modelsFor,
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
    expect(defaultModel("agy")).toBe("gemini-3.8-flash-medium")
  })

  it("empty effort valid", () => {
    expect(isValidSelection("claude", "opus", "")).toBe(true)
    expect(isValidSelection("claude", "opus", undefined)).toBe(true)
    expect(isValidSelection("claude", "opus", null)).toBe(true)
    expect(isValidSelection("codex", "gpt-6-luna", "")).toBe(true)
    expect(isValidSelection("agy", "gemini-3.8-flash-medium", "")).toBe(true)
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
    expect(isValidSelection("agy", "gemini-3.8-flash-medium", "")).toBe(true)
    // agy effort lives in the model id; a separate effort is rejected by agy 1.5.13
    expect(isValidSelection("agy", "gemini-3.8-flash-medium", "medium")).toBe(false)
    expect(isValidSelection("codex", "gpt-6-luna", "medium")).toBe(true)
    expect(isValidSelection("codex", "gpt-6-luna", "low")).toBe(true)
    expect(isValidSelection("codex", "gpt-6.1-sol", "medium")).toBe(true)
  })

  it("rejects ultra for claude and agy", () => {
    expect(isValidSelection("claude", "opus", "ultra")).toBe(false)
    expect(isValidSelection("agy", "gemini-3.8-flash-medium", "ultra")).toBe(false)
  })
})
