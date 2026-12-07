import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { ApprovalDialog } from "./approval-dialog"
import { IntakeForm } from "./intake-form"

const diacritics = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i

describe("IntakeForm and ApprovalDialog follow the locale", () => {
  const projects = [{ id: "p1", key: "demo", name: "Demo" }]
  const plan = { id: "plan-1", planVersion: 3, digest: "abc", tasks: [{ id: "t1", key: "TASK-1", title: "One", state: "WAITING_APPROVAL" }] }

  it("English renders without Vietnamese text", () => {
    const form = renderToString(<IntakeForm projects={projects} locale="en" />)
    expect(form).toContain("Create a new request")
    expect(form).not.toMatch(diacritics)
    const dialog = renderToString(<ApprovalDialog isOpen onClose={() => {}} plan={plan} locale="en" />)
    expect(dialog).toContain("Approve plan")
    expect(dialog).not.toMatch(diacritics)
  })

  it("Vietnamese is the default", () => {
    expect(renderToString(<IntakeForm projects={projects} />)).toContain("Tạo yêu cầu mới")
    expect(renderToString(<ApprovalDialog isOpen onClose={() => {}} plan={plan} />)).toContain("Phê duyệt kế hoạch")
  })
})
