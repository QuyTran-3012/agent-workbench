import { describe, expect, it } from "vitest"
import { parseTestAiArgs } from "./test-ai-key"

describe("parseTestAiArgs", () => {
  it("parses --email, --key, --base-url, --model, --script, and --save flags", () => {
    const res = parseTestAiArgs([
      "--email",
      "admin@personal-workspace.local",
      "--key",
      "sk-test-12345678",
      "--base-url",
      "https://api.shopaikey.com/v1",
      "--model",
      "gpt-5",
      "--script",
      "--save",
    ])
    expect(res).toEqual({
      email: "admin@personal-workspace.local",
      apiKey: "sk-test-12345678",
      baseUrl: "https://api.shopaikey.com/v1",
      model: "gpt-5",
      testScript: true,
      saveKey: true,
    })
  })

  it("supports --key= and --email= syntax", () => {
    const res = parseTestAiArgs([
      "--email=user@example.test",
      "--api-key=sk-abc9999",
      "--model=gpt-5-mini",
    ])
    expect(res).toEqual({
      email: "user@example.test",
      apiKey: "sk-abc9999",
      baseUrl: undefined,
      model: "gpt-5-mini",
      testScript: false,
      saveKey: false,
    })
  })
})
