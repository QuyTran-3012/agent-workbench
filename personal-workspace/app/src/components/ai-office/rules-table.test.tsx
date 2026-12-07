import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { RulesTable, type RuleFileItem } from "./rules-table"

describe("RulesTable Component", () => {
  const sampleFiles: RuleFileItem[] = [
    {
      file: "global.md",
      roles: ["*"],
      sha256: "global-sha-1234567890abcdef",
      content: "# Global Rules\n\n- Do not commit secrets\n- Write unit tests",
    },
    {
      file: "coding.md",
      roles: ["developer"],
      sha256: "coding-sha-abcdef1234567890",
      content: "# Coding Rules\n\n- Clean code standards",
    },
  ]

  it("renders file, role, and sha256 columns", () => {
    const html = renderToString(<RulesTable files={sampleFiles} locale="vi" />)

    expect(html).toContain("global.md")
    expect(html).toContain("coding.md")
    expect(html).toContain("Mọi vai trò")
    expect(html).toContain("developer")
    expect(html).toContain("global-sha-1")
    expect(html).toContain("coding-sha-a")
  })

  it("renders expanded markdown content inside pre when expanded", () => {
    const html = renderToString(
      <RulesTable files={sampleFiles} locale="vi" defaultExpandedAll={true} />
    )

    expect(html).toContain("# Global Rules")
    expect(html).toContain("- Do not commit secrets")
    expect(html).toContain("# Coding Rules")
    expect(html).toContain("- Clean code standards")
  })

  it("renders English locale headers correctly", () => {
    const html = renderToString(<RulesTable files={sampleFiles} locale="en" />)

    expect(html).toContain("File")
    expect(html).toContain("Roles")
    expect(html).toContain("All roles")
  })
})

import { RulesCatalogue, loadRulesCatalogue, type CatalogueState } from "./rules-table"

const catalogueData = {
  entries: [
    { file: "core.md", sha256: "a".repeat(64), roles: ["*"], id: "core", version: 2, layer: "core", required: true, stages: ["implement"], summary: "Core rules" },
    { file: "dev.md", sha256: "b".repeat(64), roles: ["developer"], id: "dev", layer: "role", required: false },
  ],
  total: 2,
  truncated: false,
}

function res(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

describe("loadRulesCatalogue (logic, fake fetcher)", () => {
  it("returns ready with entries on success", async () => {
    const s = await loadRulesCatalogue(async () => res(200, { ok: true, data: catalogueData }))
    expect(s.status).toBe("ready")
    if (s.status === "ready") expect(s.data.entries).toHaveLength(2)
  })
  it("returns empty when no entries", async () => {
    const s = await loadRulesCatalogue(async () => res(200, { ok: true, data: { entries: [], total: 0, truncated: false } }))
    expect(s.status).toBe("empty")
  })
  it("maps 403 to denied and 500 to error", async () => {
    expect((await loadRulesCatalogue(async () => res(403, { ok: false }))).status).toBe("denied")
    expect((await loadRulesCatalogue(async () => res(500, { ok: false }))).status).toBe("error")
  })
  it("returns error on network failure or malformed body", async () => {
    expect((await loadRulesCatalogue(async () => { throw new Error("x") })).status).toBe("error")
    expect((await loadRulesCatalogue(async () => res(200, { ok: true, data: [] }))).status).toBe("error")
  })
})

describe("RulesCatalogue static render (does not prove keyboard behavior; browser check is T15)", () => {
  const render = (state: CatalogueState, locale = "vi") =>
    renderToString(<RulesCatalogue state={state} locale={locale} />)

  it("renders metadata per rule without calling it loaded by the agent", () => {
    const html = render({ status: "ready", data: catalogueData })
    expect(html).toContain("core")
    expect(html).toContain("implement")
    expect(html).toContain("Core rules")
    expect(html).toContain("role")
    expect(html).not.toMatch(/đã nạp|loaded by the agent|read by the agent/i)
  })
  it("renders loading, empty, error and denied states with role semantics", () => {
    expect(render({ status: "loading" })).toContain("aria-busy")
    expect(render({ status: "empty" })).toContain("Chưa có")
    expect(render({ status: "error" })).toContain('role="alert"')
    expect(render({ status: "denied" }, "en")).toContain("permission")
  })
  it("shows truncated notice", () => {
    expect(render({ status: "ready", data: { ...catalogueData, total: 900, truncated: true } }, "en")).toContain("900")
  })
  it("RulesTable keeps default table when catalogue is unavailable", () => {
    const html = renderToString(<RulesTable files={sampleFilesForCatalogue} locale="en" catalogueState={{ status: "error" }} />)
    expect(html).toContain("global.md")
  })
})

const sampleFilesForCatalogue: RuleFileItem[] = [
  { file: "global.md", roles: ["*"], sha256: "global-sha-1234567890abcdef" },
]
