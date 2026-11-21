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
