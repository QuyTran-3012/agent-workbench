import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { loadRuleIndex, parseRuleIndexYaml, sha256Lf } from "./rule-index"
import { resolveConfigPath } from "./skills"

let dir: string
let outsideDir: string

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "rule-index-"))
  outsideDir = await fs.mkdtemp(path.join(os.tmpdir(), "rule-outside-"))
  await fs.writeFile(path.join(dir, "global.md"), "# global\n")
  await fs.writeFile(path.join(dir, "coding.md"), "# coding\n")
  await fs.writeFile(path.join(dir, "testing.md"), "# testing\n")
  await fs.writeFile(path.join(outsideDir, "secret.md"), "# secret\n")
})

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
  await fs.rm(outsideDir, { recursive: true, force: true })
})

describe("rule-index", () => {
  it("loads the repository rule catalogue index.yaml cleanly", async () => {
    const realRulesDir = path.dirname(resolveConfigPath("rules/index.yaml"))
    const loaded = await loadRuleIndex(realRulesDir)

    expect(loaded.version).toBe(1)
    expect(loaded.indexDigest).toMatch(/^[a-f0-9]{64}$/)
    expect(loaded.entries.length).toBeGreaterThanOrEqual(20)
    expect(loaded.entries.every((e) => e.status === "ok")).toBe(true)
    expect(loaded.entries.find((e) => e.id === "core")?.always).toBe(true)
  })

  it("normalizes CRLF and LF to the same sha256 and indexDigest", async () => {
    const lfYaml = [
      "version: 1",
      "rules:",
      "  - id: core",
      "    version: 1",
      "    path: global.md",
      "    summary: Core rules",
      "    layer: core",
      "    priority: 100",
      "    always: true",
      "    required: true",
      "",
    ].join("\n")
    const crlfYaml = lfYaml.replace(/\n/g, "\r\n")

    await fs.writeFile(path.join(dir, "index.yaml"), lfYaml)
    await fs.writeFile(path.join(dir, "global.md"), "line1\nline2\n")
    const lfLoaded = await loadRuleIndex(dir)

    await fs.writeFile(path.join(dir, "index.yaml"), crlfYaml)
    await fs.writeFile(path.join(dir, "global.md"), "line1\r\nline2\r\n")
    const crlfLoaded = await loadRuleIndex(dir)

    expect(crlfLoaded.indexDigest).toBe(lfLoaded.indexDigest)
    expect(crlfLoaded.entries[0].sha256).toBe(lfLoaded.entries[0].sha256)
    expect(crlfLoaded.entries[0].sha256).toBe(sha256Lf("line1\nline2\n"))
  })

  it("rejects unknown schema version, unknown keys, and malformed YAML", () => {
    expect(() =>
      parseRuleIndexYaml(`
version: 2
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
`)
    ).toThrow()

    expect(() =>
      parseRuleIndexYaml(`
version: 1
extraTopKey: true
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
`)
    ).toThrow()

    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
    unknownEntryField: 123
`)
    ).toThrow()

    expect(() => parseRuleIndexYaml("version: [unclosed")).toThrow(
      /Malformed rule index YAML/
    )
  })

  it("rejects duplicate rule IDs, missing core rule, and optional core/baseline rule", () => {
    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: core
    version: 1
    path: global.md
    summary: Duplicate core
    layer: core
    priority: 100
`)
    ).toThrow(/Duplicate rule id/)

    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: coding
    version: 1
    path: coding.md
    summary: Coding
    layer: workflow
    priority: 85
`)
    ).toThrow(/must declare required 'core' rule/)

    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
    required: false
`)
    ).toThrow(/Core rule entry/)

    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: coding
    version: 1
    path: coding.md
    summary: Coding
    layer: workflow
    priority: 85
    required: false
`)
    ).toThrow(/Baseline role rule cannot be marked optional/)
  })

  it("rejects duplicate rule paths, colliding reserved IDs, and required priority >= core", () => {
    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: global-alias
    version: 1
    path: global.md
    summary: Duplicate path
    layer: workflow
    priority: 80
`)
    ).toThrow(/Duplicate rule path/)

    for (const reservedId of ["project", "project-acme", "task-rules"]) {
      expect(() =>
        parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: ${reservedId}
    version: 1
    path: coding.md
    summary: Colliding id
    layer: project
    priority: 10
`)
      ).toThrow(/Reserved rule id/)
    }

    expect(() =>
      parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: high-pri-required
    version: 1
    path: coding.md
    summary: Conflict priority
    layer: workflow
    priority: 100
    required: true
`)
    ).toThrow(/cannot be >= core priority/)
  })

  it("allows a symlink that stays inside rules root", async () => {
    await fs.mkdir(path.join(dir, "nested"))
    await fs.writeFile(path.join(dir, "nested/target.md"), "# inside target\n")
    await fs.symlink(
      path.join(dir, "nested/target.md"),
      path.join(dir, "alias.md")
    )
    await fs.writeFile(
      path.join(dir, "index.yaml"),
      `
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: inside-symlink
    version: 1
    path: alias.md
    summary: Internal symlink
    layer: stack
    priority: 50
    required: true
`
    )

    const loaded = await loadRuleIndex(dir)
    const entry = loaded.entries.find((e) => e.id === "inside-symlink")
    expect(entry?.status).toBe("ok")
    expect(entry?.text).toBe("# inside target\n")
    expect(entry?.sha256).toBe(sha256Lf("# inside target\n"))
  })

  it("rejects path traversal and absolute paths in index entries", () => {
    for (const badPath of [
      "../secret.md",
      "sub/../../secret.md",
      "/etc/passwd",
      "sub\\file.md",
    ]) {
      expect(() =>
        parseRuleIndexYaml(`
version: 1
rules:
  - id: core
    version: 1
    path: "${badPath.replace(/\\/g, "\\\\")}"
    summary: Core
    layer: core
    priority: 100
`)
      ).toThrow()
    }
  })

  it("fails closed when a rule path or index.yaml is a symlink escaping rules root", async () => {
    await fs.symlink(
      path.join(outsideDir, "secret.md"),
      path.join(dir, "escape.md")
    )
    await fs.writeFile(
      path.join(dir, "index.yaml"),
      `
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: escape-opt
    version: 1
    path: escape.md
    summary: Optional rule pointing outside root
    layer: stack
    priority: 50
    required: false
`
    )

    await expect(loadRuleIndex(dir)).rejects.toThrow(/escapes rules root/)

    await fs.rm(path.join(dir, "index.yaml"))
    await fs.writeFile(
      path.join(outsideDir, "outside-index.yaml"),
      `
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
`
    )
    await fs.symlink(
      path.join(outsideDir, "outside-index.yaml"),
      path.join(dir, "index.yaml")
    )
    await expect(loadRuleIndex(dir)).rejects.toThrow(/escapes rules root/)
  })

  it("fails closed when a required rule file is missing, while recording missing optional rules", async () => {
    await fs.writeFile(
      path.join(dir, "index.yaml"),
      `
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: missing-required
    version: 1
    path: does-not-exist.md
    summary: Required
    layer: workflow
    priority: 80
    required: true
`
    )
    await expect(loadRuleIndex(dir)).rejects.toThrow(
      /Required rule file missing/
    )

    await fs.writeFile(
      path.join(dir, "index.yaml"),
      `
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
  - id: optional-topic
    version: 1
    path: topics/missing.md
    summary: Optional
    layer: stack
    priority: 50
    required: false
`
    )
    const loaded = await loadRuleIndex(dir)
    const opt = loaded.entries.find((e) => e.id === "optional-topic")
    expect(opt?.status).toBe("missing")
    expect(opt?.issue).toBe("optional_file_missing")
  })
})
