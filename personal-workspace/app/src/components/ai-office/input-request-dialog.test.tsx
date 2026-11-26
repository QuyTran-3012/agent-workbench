import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import {
  InputRequestDialog,
  parseInputRequestHtml,
  submitInputRequest,
} from "./input-request-dialog"

describe("InputRequestDialog", () => {
  it("dialog renders sandboxed iframe without allow-scripts", () => {
    const html = renderToString(
      <InputRequestDialog
        taskId="task-42"
        open={true}
        onOpenChange={() => {}}
        inputKind="missing_env"
        itemLabels={["STRIPE_SECRET_KEY", "RESEND_API_KEY"]}
      />
    )

    expect(html).toContain("<iframe")
    expect(html).toContain('sandbox=""')
    expect(html).not.toContain("allow-scripts")
    expect(html).not.toContain('src="/api/ai-office')
    expect(html).toContain("srcDoc=")
    expect(html).toContain('type="password"')
    expect(html).toContain("STRIPE_SECRET_KEY")
    expect(html).toContain("RESEND_API_KEY")
    expect(html).toContain("Lưu và chạy tiếp")
  })

  it("renders null when open is false", () => {
    const html = renderToString(
      <InputRequestDialog
        taskId="task-42"
        open={false}
        onOpenChange={() => {}}
        inputKind="missing_env"
        itemLabels={["STRIPE_SECRET_KEY"]}
      />
    )
    expect(html).toBe("")
  })

  it("renders approve_db_delete buttons and optional note", () => {
    const html = renderToString(
      <InputRequestDialog
        taskId="task-99"
        open={true}
        onOpenChange={() => {}}
        inputKind="approve_db_delete"
        itemLabels={["20261126_drop_legacy"]}
      />
    )

    expect(html).toContain("Duyệt")
    expect(html).toContain("Từ chối")
    expect(html).toContain("<textarea")
    expect(html).not.toContain('type="password"')
  })

  it("missing_env form posts values and closes", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: { requeued: true, nextState: "QUEUED" } }),
    })
    const onOpenChange = vi.fn()
    const onResolved = vi.fn()

    await submitInputRequest(
      "task-42",
      { kind: "missing_env", values: { STRIPE_SECRET_KEY: "sk_test_123" } },
      { fetchFn: fetchMock as unknown as typeof fetch, onOpenChange, onResolved }
    )

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ai-office/tasks/task-42/input-request",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "missing_env",
          values: { STRIPE_SECRET_KEY: "sk_test_123" },
        }),
      })
    )
    expect(onResolved).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("approve_db_delete posts approve=true / false", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: { requeued: true, nextState: "QUEUED" } }),
    })
    const onOpenChange = vi.fn()

    await submitInputRequest(
      "task-99",
      { kind: "approve_db_delete", approve: true },
      { fetchFn: fetchMock as unknown as typeof fetch, onOpenChange }
    )

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/ai-office/tasks/task-99/input-request",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ kind: "approve_db_delete", approve: true }),
      })
    )

    await submitInputRequest(
      "task-99",
      { kind: "approve_db_delete", approve: false, note: "Giữ lại cột cũ" },
      { fetchFn: fetchMock as unknown as typeof fetch, onOpenChange }
    )

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/ai-office/tasks/task-99/input-request",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          kind: "approve_db_delete",
          approve: false,
          note: "Giữ lại cột cũ",
        }),
      })
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("parseInputRequestHtml detects missing_env keys and approve_db_delete", () => {
    const envHtml = `<ul><li><code>API_KEY</code><div class="desc">Key</div></li><li><code>SECRET_TOKEN</code></li></ul><p>bấm <strong>Lưu và chạy tiếp</strong></p>`
    expect(parseInputRequestHtml(envHtml)).toEqual({
      kind: "missing_env",
      itemLabels: ["API_KEY", "SECRET_TOKEN"],
    })

    const dbHtml = `<ul><li><strong>2026_drop</strong><div class="sql"><code>DROP TABLE foo</code></div></li></ul><p>bấm <strong>Duyệt</strong> hoặc <strong>Từ chối</strong></p>`
    expect(parseInputRequestHtml(dbHtml)).toEqual({
      kind: "approve_db_delete",
      itemLabels: ["2026_drop"],
    })
  })
})
