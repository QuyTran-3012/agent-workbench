import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { IntakeForm, createIntakeRequest } from "./intake-form"

describe("IntakeForm Component", () => {
  const sampleProjects = [
    { id: "proj-1", key: "auth-svc", name: "Auth Service" },
    { id: "proj-2", key: "payment-svc", name: "Payment Service" },
  ]

  it("renders form fields and project options without workflow select", () => {
    const html = renderToString(<IntakeForm projects={sampleProjects} />)

    expect(html).toContain("Tạo yêu cầu mới (Intake)")
    expect(html).toContain("Auth Service")
    expect(html).toContain("auth-svc")
    expect(html).toContain("Payment Service")
    expect(html).toContain("payment-svc")
    expect(html).not.toContain("Quy trình phát triển (Workflow)")
    expect(html).not.toContain("Full SDLC")
    expect(html).not.toContain("Small Change")
    expect(html).toContain("Yêu cầu thiết kế giao diện (Requires UI)")
    expect(html).toContain("Tạo yêu cầu (Submit Request)")
    expect(html).not.toContain("release_requested")
  })

  it("does not call /api/ai-office/workflows", () => {
    const fetchMock = vi.fn()
    const originalFetch = globalThis.fetch
    globalThis.fetch = fetchMock as unknown as typeof fetch

    try {
      renderToString(<IntakeForm projects={sampleProjects} />)
      expect(fetchMock).not.toHaveBeenCalledWith(
        expect.stringContaining("/api/ai-office/workflows")
      )
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it("submits request body without workflowId", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: { id: "req-1", title: "New Feature", state: "DRAFT" },
      }),
    })
    const originalFetch = globalThis.fetch
    globalThis.fetch = fetchMock as unknown as typeof fetch

    try {
      const data = await createIntakeRequest({
        projectId: "proj-1",
        title: "New Feature",
        body: "Feature details",
        requiresUi: true,
      })

      expect(fetchMock).toHaveBeenCalledWith("/api/ai-office/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "proj-1",
          title: "New Feature",
          body: "Feature details",
          requiresUi: true,
        }),
      })

      const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body as string)
      expect(requestBody).not.toHaveProperty("workflowId")
      expect(data.id).toBe("req-1")
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
