import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { TaskDetail } from "./task-detail"

describe("TaskDetail Component", () => {
  const sampleTask = {
    id: "task-1",
    key: "TASK-1",
    title: "Implement database schema",
    phase: "implementation",
    assignedRole: "developer",
    priority: "high",
    state: "APPROVED",
    version: 2,
    plan: {
      id: "plan-1",
      planVersion: 1,
      digest: "digest-1",
    },
    dependencies: [
      {
        dependsOnTaskId: "dep-1",
        dependsOnTask: {
          id: "dep-1",
          key: "TASK-0",
          title: "Initial setup",
          state: "COMPLETED",
        },
      },
    ],
    runs: [
      {
        id: "run-1",
        attempt: 1,
        status: "COMPLETED",
        profileSnapshot: {
          permissions: {
            fs: "read_write",
            network: false,
          },
        },
        policySnapshot: {
          sha256: "policy-sha-123456",
          layers: [
            {
              layer: "global",
              source: "global.md",
              sha256: "global-sha-1111",
              text: "# Global Rules Content",
            },
            {
              layer: "role",
              source: "coding.md",
              sha256: "coding-sha-2222",
              text: "# Coding Rules Content",
            },
          ],
        },
        handoffs: [
          {
            id: "ho-1",
            fromRole: "developer",
            toRole: "qa-engineer",
            status: "accepted",
            validatedAt: "2026-11-20T10:00:00Z",
            artifacts: [
              {
                path: "implementation.md",
                sha256: "art-sha-abcdef123456",
              },
            ],
            claimedChecks: {
              tests: true,
              lint: false,
            },
          },
          {
            id: "ho-2",
            fromRole: "developer",
            toRole: "qa-engineer",
            status: "rejected",
            validatedAt: "2026-11-20T09:30:00Z",
            artifacts: [],
            claimedChecks: {
              rejectionReason: "hash_mismatch",
              detail: "implementation.md tampered",
            },
          },
        ],
      },
    ],
  }

  it("embeds the run context panel and keeps COMPLETED label with unreleased note", () => {
    const contextView = {
      run: { legacy: true, verification: "unknown/unverified", delivery: "unknown", schemaVersion: null, mode: null, baseCommit: null, inputTreeHash: null, rules: { selected: [], total: 0, truncated: false, stages: {} }, memory: null, permission: { allowedFiles: [], totalFiles: 0, enforcementMode: "unknown", reason: "legacy" }, contextEstimate: null, diagnostics: [] },
      permissions: { verification: "legacy-unverified", stages: {} },
      outcomes: { taskState: "COMPLETED", implementation: { status: "completed" }, verification: { status: "unknown/unverified" }, integration: { status: "failed", reason: "push failed" }, deployment: { status: "none" } },
      artifactLinks: [],
    } as const
    const html = renderToString(<TaskDetail task={{ ...sampleTask, state: "COMPLETED", contextView: contextView as never }} />)
    expect(html).toContain('data-testid="run-context-panel"')
    expect(html).toContain("COMPLETED")
    expect(html).toContain("Chưa phát hành")
  })

  it.each(["FAILED", "BLOCKED"])("shows Retry for %s even with no run history", (state) => {
    const html = renderToString(<TaskDetail task={{ ...sampleTask, state, runs: [] }} />)
    expect(html).toContain("Chạy lại (Retry)")
    expect(html).not.toContain("Bắt đầu thực thi (Start)")
  })

  it("shows 'Khôi phục và chạy lại' instead of 'Chạy lại (Retry)' for CANCELLED", () => {
    const html = renderToString(<TaskDetail task={{ ...sampleTask, state: "CANCELLED", runs: [] }} />)
    expect(html).toContain("Khôi phục và chạy lại")
    expect(html).not.toContain("Chạy lại (Retry)")
    expect(html).not.toContain("Bắt đầu thực thi (Start)")
  })

  it("renders task key, title, role, state, start button and dependencies", () => {
    const html = renderToString(<TaskDetail task={sampleTask} />)

    expect(html).toContain("TASK-1")
    expect(html).toContain("Implement database schema")
    expect(html).toContain("APPROVED")
    expect(html).toContain("Bắt đầu thực thi (Start)")
    expect(html).toContain("TASK-0")
    expect(html).toContain("Initial setup")
    expect(html).toContain("COMPLETED")
    expect(html).toContain("Lần chạy #")
  })

  it("renders expandable run section showing handoffs table, permissions, and rules", () => {
    const html = renderToString(<TaskDetail task={sampleTask} defaultExpandedAll={true} />)

    // (a) Handoffs table
    expect(html).toContain("Bàn giao (Handoffs)")
    expect(html).toContain("developer")
    expect(html).toContain("qa-engineer")
    expect(html).toContain("accepted")
    expect(html).toContain("rejected")
    expect(html).toContain("implementation.md")
    expect(html).toContain("art-sha-")
    // Claimed checks pass/fail list
    expect(html).toContain("tests")
    expect(html).toContain("lint")
    // Rejection reason when rejected
    expect(html).toContain("hash_mismatch")
    expect(html).toContain("Lý do từ chối")

    // (b) Permissions from profileSnapshot as badges
    expect(html).toContain("Quyền hạn (Permissions)")
    expect(html).toContain("fs")
    expect(html).toContain("read_write")
    expect(html).toContain("network")
    expect(html).toContain("false")

    // (c) Rules from policySnapshot
    expect(html).toContain("Quy tắc đã áp dụng (Policy snapshot)")
    expect(html).toContain("global.md")
    expect(html).toContain("coding.md")
    expect(html).toContain("global-s")
    expect(html).toContain("coding-s")
    // Content expanded
    expect(html).toContain("# Global Rules Content")
    expect(html).toContain("# Coding Rules Content")
  })

  it("task.workflowId wins over task.plan.request.workflowId", () => {
    const taskWithWorkflow = {
      ...sampleTask,
      workflowId: "small-change",
      plan: {
        ...sampleTask.plan,
        request: {
          id: "req-1",
          workflowId: "full-sdlc",
          requiresUi: false,
        },
      },
    }

    const html = renderToString(<TaskDetail task={taskWithWorkflow} />)
    expect(html).toContain("small-change")
    expect(html).not.toContain("full-sdlc")
  })

  it("falls back to task.plan.request.workflowId when task.workflowId is null or missing", () => {
    const taskWithRequestWorkflow = {
      ...sampleTask,
      workflowId: null,
      plan: {
        ...sampleTask.plan,
        request: {
          id: "req-1",
          workflowId: "frontend-feature",
          requiresUi: false,
        },
      },
    }

    const html = renderToString(<TaskDetail task={taskWithRequestWorkflow} />)
    expect(html).toContain("frontend-feature")
  })

  it("task.requiresUi and workflowReason are rendered correctly", () => {
    const taskWithUiAndReason = {
      ...sampleTask,
      requiresUi: true,
      workflowReason: "Đổi bởi người duyệt",
      plan: {
        ...sampleTask.plan,
        request: {
          id: "req-1",
          workflowId: "backend-feature",
          requiresUi: false,
        },
      },
    }

    const html = renderToString(<TaskDetail task={taskWithUiAndReason} />)
    expect(html).toContain("Requires UI")
    expect(html).toContain("Đổi bởi người duyệt")
  })

  it("renders input request action button for NEEDS_INPUT instead of legacy scope block", () => {
    const html = renderToString(
      <TaskDetail task={{ ...sampleTask, state: "NEEDS_INPUT", runs: [] }} />
    )
    expect(html).toContain("Xem cần làm gì")
    expect(html).not.toContain("Duyệt và chạy lại")
  })

  it("groups handoffs by pair with count badge and sorts rejected pairs first in red", () => {
    const taskWithGroupedHandoffs = {
      ...sampleTask,
      runs: [
        {
          id: "run-group",
          attempt: 1,
          status: "COMPLETED",
          handoffs: [
            {
              id: "g1",
              fromRole: "developer",
              toRole: "qa-engineer",
              status: "rejected",
              validatedAt: "2026-11-29T09:00:00Z",
              claimedChecks: { tests: false },
            },
            {
              id: "g2",
              fromRole: "developer",
              toRole: "qa-engineer",
              status: "rejected",
              validatedAt: "2026-11-29T09:05:00Z",
              claimedChecks: { tests: false },
            },
            {
              id: "g3",
              fromRole: "developer",
              toRole: "qa-engineer",
              status: "accepted",
              validatedAt: "2026-11-29T09:10:00Z",
              claimedChecks: { tests: true },
            },
            {
              id: "g4",
              fromRole: "security",
              toRole: "final-review",
              status: "rejected",
              validatedAt: "2026-11-29T09:15:00Z",
              rejectionReason: "missing audit",
              claimedChecks: { audit: false },
            },
          ],
        },
      ],
    }

    const html = renderToString(<TaskDetail task={taskWithGroupedHandoffs} defaultExpandedAll={true} />)
    expect(html).toContain("×3")
    expect(html).toContain('data-testid="handoff-toggle-developer-&gt;qa-engineer"')
    // Rejected pair appears before accepted pair
    const rejectedIdx = html.indexOf('data-testid="handoff-row-security-&gt;final-review"')
    const acceptedIdx = html.indexOf('data-testid="handoff-row-developer-&gt;qa-engineer"')
    expect(rejectedIdx).toBeGreaterThan(-1)
    expect(acceptedIdx).toBeGreaterThan(-1)
    expect(rejectedIdx).toBeLessThan(acceptedIdx)
    // Rejected row has red styling
    expect(html).toContain("bg-red-50/70")
  })
})
