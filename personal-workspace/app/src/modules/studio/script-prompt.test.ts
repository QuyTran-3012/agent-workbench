import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { buildScenePrompt, samePromptIgnoringContinuity } from "./prompt"
import { AiScriptSchema } from "./script-schema"
import { buildScriptPrompt, SCRIPT_PROMPT_MAX_CHARS, SCRIPT_PROMPT_TEMPLATE, validateScriptPrompt } from "./script-prompt"

const base = {
  content: "A fox learns to fly",
  sourceKind: "idea" as const,
  style: "  soft   watercolor ",
  targetSeconds: 30,
  aspect: "9:16" as const,
  language: "vi" as const,
  characters: [{ slug: "fox", name: "Fox", description: "Red fox\nwith scarf" }],
  settings: [{ slug: "hill", name: "Hill", description: "Green hill" }],
}

describe("script prompt template", () => {
  it("matches the code block in the design doc", () => {
    const doc = readFileSync(
      join(process.cwd(), "..", "docs/youtube-studio/video-script-prompt-en.md"),
      "utf8"
    )
    const m = doc.match(/```text\r?\n([\s\S]*?)\r?\n```/)
    expect(m).not.toBeNull()
    expect(m![1].replace(/\r\n/g, "\n")).toBe(SCRIPT_PROMPT_TEMPLATE)
  })

  it("fills every variable and drops the ' or null' annotations", () => {
    const out = buildScriptPrompt(base, SCRIPT_PROMPT_TEMPLATE)
    expect(out).not.toMatch(/\{\{/)
    expect(out).toContain("A fox learns to fly")
    expect(out).toContain("Input type: idea")
    expect(out).toContain("Visual style and mood: soft watercolor")
    expect(out).toContain("Target duration in seconds: 30\n")
    expect(out).toContain("Aspect ratio: 9:16")
    expect(out).toContain("Output language for values: Vietnamese")
    expect(out).toContain("Create no more than 120 scenes")
    expect(out).toContain("fox | Fox | Red fox with scarf")
    expect(out).toContain("Selected setting (slug, name, description): hill | Hill | Green hill\n")
  })

  it("uses null when there is no duration or setting and never re-expands user text", () => {
    const out = buildScriptPrompt({
      ...base,
      content: "tricky {{aspect_ratio}} text",
      targetSeconds: null,
      settings: [],
      characters: [],
    }, SCRIPT_PROMPT_TEMPLATE)
    expect(out).toContain("tricky {{aspect_ratio}} text")
    expect(out).toContain("Target duration in seconds: null\n")
    expect(out).toContain("Selected setting (slug, name, description): null\n")
    expect(out).toContain("none (do not use any character slug)")
  })
})

describe("continuity and optional dialogue", () => {
  it("parses the template's JSON shape, treating missing dialogue as empty", () => {
    const parsed = AiScriptSchema.parse({
      title: "T",
      style: "S",
      scenes: [
        { id: "c01", characters: ["fox"], setting: "hill", action: "a", duration: 5, continuity: " keep scarf " },
        { id: "c02", characters: [], setting: null, action: "b", continuity: "" },
      ],
    })
    expect(parsed.scenes[0].dialogue).toEqual([])
    expect(parsed.scenes[0].continuity).toBe("keep scarf")
    expect(parsed.scenes[1].continuity).toBeNull()
  })

  it("adds the previous scene's continuity to the Muse prompt only when present", () => {
    const input = {
      action: "Fox jumps",
      characters: [],
      setting: null,
      dialogue: [],
      language: "en" as const,
      style: "",
      aspect: "16:9" as const,
    }
    expect(buildScenePrompt(input)).not.toContain("Continuity")
    expect(buildScenePrompt({ ...input, previousContinuity: "Scarf stays red" })).toContain(
      "Continuity from previous scene: Scarf stays red."
    )
  })

  it("treats prompts as equal when only the previous scene's continuity differs", () => {
    const input = {
      action: "Fox jumps",
      characters: [],
      setting: null,
      dialogue: [],
      language: "en" as const,
      style: "",
      aspect: "16:9" as const,
    }
    const a = buildScenePrompt({ ...input, previousContinuity: "Scarf stays red. Rain." })
    const b = buildScenePrompt({ ...input, previousContinuity: "Scarf is blue" })
    expect(samePromptIgnoringContinuity(a, b)).toBe(true)
    expect(samePromptIgnoringContinuity(a, buildScenePrompt({ ...input, action: "Fox runs" }))).toBe(false)
  })
})

describe("validateScriptPrompt", () => {
  it("accepts the built-in Muse template", () => {
    expect(validateScriptPrompt("muse_script", SCRIPT_PROMPT_TEMPLATE)).toEqual({ ok: true })
  })

  it("rejects a Muse template without any placeholder and names all 8", () => {
    const r = validateScriptPrompt("muse_script", "no placeholders")
    expect(r).toMatchObject({ ok: false, code: "MISSING_PLACEHOLDER" })
    expect(r.ok === false && r.missing).toHaveLength(8)
  })

  it("rejects a Muse template missing one placeholder", () => {
    const r = validateScriptPrompt("muse_script", SCRIPT_PROMPT_TEMPLATE.replaceAll("{{content}}", "x"))
    expect(r).toEqual({ ok: false, code: "MISSING_PLACEHOLDER", missing: ["content"] })
  })

  it("rejects empty and too long content for any key", () => {
    expect(validateScriptPrompt("philosophy_system", "   ")).toMatchObject({ ok: false, code: "EMPTY" })
    expect(validateScriptPrompt("philosophy_system", "a".repeat(SCRIPT_PROMPT_MAX_CHARS + 1))).toMatchObject({ ok: false, code: "TOO_LONG" })
  })

  it("has no required placeholder for the Philosophy system prompt", () => {
    expect(validateScriptPrompt("philosophy_system", "any text")).toEqual({ ok: true })
  })
})

describe("buildScriptPrompt với template tùy chỉnh", () => {
  it("điền biến vào template được truyền vào thay vì bản mặc định", () => {
    const out = buildScriptPrompt(
      { content: "ý tưởng X", sourceKind: "idea", style: "", targetSeconds: null, aspect: "16:9", language: "en", characters: [], settings: [] },
      "CUSTOM {{content}} / {{input_type}}"
    )
    expect(out).toBe("CUSTOM ý tưởng X / idea")
  })
})
