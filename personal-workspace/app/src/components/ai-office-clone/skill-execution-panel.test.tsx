import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SkillExecutionPanel } from "./skill-execution-panel"

const labels = { loadVerified: "đã báo cáo", loadUnverified: "không xác minh được" }
const skills = [{ id: "grilling", version: "1", sha256: "abcdef0123456789" }]

describe("SkillExecutionPanel", () => {
  it("shows 'không xác minh được' when the CLI does not report skill loading", () => {
    const html = renderToString(
      <SkillExecutionPanel title="Skills" cli="claude" skills={skills} loadReported={false} labels={labels} />
    )
    expect(html).toContain("không xác minh được")
    expect(html).toContain("abcdef01")
  })
  it("shows the verified label when reported", () => {
    const html = renderToString(<SkillExecutionPanel title="Skills" cli="claude" skills={skills} loadReported labels={labels} />)
    expect(html).toContain("đã báo cáo")
    expect(html).not.toContain("không xác minh được")
  })
})
