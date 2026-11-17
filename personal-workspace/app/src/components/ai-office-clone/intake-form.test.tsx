import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { IntakeForm } from "./intake-form"

describe("IntakeForm Component", () => {
  const sampleProjects = [
    { id: "proj-1", key: "auth-svc", name: "Auth Service" },
    { id: "proj-2", key: "payment-svc", name: "Payment Service" },
  ]

  it("renders form fields, project options and workflow selections", () => {
    const html = renderToString(<IntakeForm projects={sampleProjects} />)

    expect(html).toContain("Tạo yêu cầu mới (Intake)")
    expect(html).toContain("Auth Service")
    expect(html).toContain("auth-svc")
    expect(html).toContain("Payment Service")
    expect(html).toContain("payment-svc")
    expect(html).toContain("Full SDLC")
    expect(html).toContain("Yêu cầu thiết kế giao diện (Requires UI)")
    expect(html).toContain("Tạo yêu cầu (Submit Request)")
  })
})
