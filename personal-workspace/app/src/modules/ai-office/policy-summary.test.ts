import { describe, expect, it } from "vitest"
import { summarizePolicySnapshot } from "@/modules/ai-office/policy"
import { listRuleFiles } from "./policy"
import path from "node:path"
import os from "node:os"
import fs from "node:fs/promises"

describe("Policy Snapshot Summary and Rule Files", () => {
  it("summarizePolicySnapshot strips text but preserves source, sha256 and layer", () => {
    const fullSnapshot = {
      sha256: "policy-sha-12345",
      layers: [
        {
          layer: "global",
          source: "global.md",
          sha256: "sha-global-111",
          text: "# Massive global rules text that should not leak in summary",
        },
        {
          layer: "role",
          source: "coding.md",
          sha256: "sha-coding-222",
          text: "# Massive coding rules text that should not leak in summary",
        },
      ],
    }

    const summary = summarizePolicySnapshot(fullSnapshot) as typeof fullSnapshot

    expect(summary.sha256).toBe("policy-sha-12345")
    expect(summary.layers).toHaveLength(2)
    expect(summary.layers[0].source).toBe("global.md")
    expect(summary.layers[0].sha256).toBe("sha-global-111")
    expect(summary.layers[0].layer).toBe("global")
    // text must be stripped in summary
    expect("text" in summary.layers[0]).toBe(false)
    expect("text" in summary.layers[1]).toBe(false)
  })

  it("summarizePolicySnapshot handles null, undefined, and non-object inputs safely", () => {
    expect(summarizePolicySnapshot(null)).toBeNull()
    expect(summarizePolicySnapshot(undefined)).toBeUndefined()
    expect(summarizePolicySnapshot("not-an-object")).toBe("not-an-object")
  })

  it("listRuleFiles includes content only when requested via options", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rules-test-"))
    try {
      for (const name of ["global", "architecture", "coding", "testing", "security", "deployment", "browser-qa"]) {
        await fs.writeFile(path.join(dir, `${name}.md`), `# ${name} rule content`)
      }

      const filesWithoutContent = await listRuleFiles(dir)
      expect(filesWithoutContent).toHaveLength(7)
      expect(filesWithoutContent[0].content).toBeUndefined()

      const filesWithContent = await listRuleFiles(dir, { includeContent: true })
      expect(filesWithContent).toHaveLength(7)
      expect(filesWithContent[0].content).toBe("# global rule content")
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})
