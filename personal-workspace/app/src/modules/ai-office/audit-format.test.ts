import { describe, expect, it, test } from "vitest"
import { describeAuditEntry, sanitizeAuditData } from "./audit-format"

describe("audit-format", () => {
  const knownActions = [
    { action: "project.create", target: "proj-1", before: null, after: { name: "Web App" } },
    { action: "project.update", target: "proj-1", before: null, after: { name: "Web App Updated" } },
    { action: "project.delete", target: "proj-1", before: { name: "Old App" }, after: null },
    { action: "request.create", target: "req-1", before: null, after: { title: "New Feature" } },
    { action: "plan.submit", target: "plan-1", before: null, after: null },
    { action: "plan.approve", target: "plan-1", before: null, after: null },
    { action: "plan.revoke", target: "plan-1", before: null, after: null },
    { action: "design.approve", target: "des-1", before: null, after: null },
    { action: "design.revoke", target: "des-1", before: null, after: null },
    { action: "task.add_dependencies", target: "task-1", before: null, after: null },
    { action: "task.start", target: "task-1", before: null, after: null },
    { action: "task.retry", target: "task-1", before: null, after: null },
    { action: "task.retry_rejected", target: "task-1", before: null, after: null },
    { action: "task.blocked", target: "task-1", before: null, after: { reason: "Dependency failed" } },
    { action: "task.pause_requested", target: "task-1", before: null, after: null },
    { action: "task.resumed", target: "task-1", before: null, after: null },
    { action: "task.cancel_requested", target: "task-1", before: null, after: null },
    { action: "task.state_changed", target: "task-1", before: { state: "RUNNING" }, after: { state: "COMPLETED" } },
    { action: "task.completed", target: "task-1", before: null, after: null },
    { action: "task.push", target: "task-1", before: null, after: { branch: "feat/login" } },
    { action: "push.approve", target: "task-1", before: null, after: { branch: "feat/login" } },
    { action: "push.mismatch", target: "task-1", before: null, after: null },
    { action: "release.create", target: "rel-1", before: null, after: null },
    { action: "release.approve.production", target: "rel-1", before: null, after: null },
    { action: "release.approve", target: "rel-1", before: null, after: null },
    { action: "release.deploy", target: "rel-1", before: null, after: null },
    { action: "release.rollback", target: "rel-1", before: null, after: null },
    { action: "release.deploy.unknown", target: "rel-1", before: null, after: null },
    { action: "agent_profile.create", target: "prof-1", before: null, after: { role: "developer" } },
    { action: "agent_profile.update", target: "prof-1", before: null, after: { role: "developer" } },
    { action: "agent_profile.delete", target: "prof-1", before: { role: "developer" }, after: null },
    { action: "agent_profile.seed", target: "global", before: null, after: null },
    { action: "skills.rescan", target: "skills", before: null, after: null },
    { action: "maintenance.retention_dry_run", target: "retention", before: null, after: null },
    { action: "retention_dry_run", target: "retention", before: null, after: null },
    { action: "task.reaped_orphan", target: "task-1", before: null, after: null },
    { action: "telegram.unauthorized_access", target: "bot", before: null, after: null },
    { action: "telegram.deploy.rejected", target: "task-1", before: null, after: null },
    { action: "telegram.deploy.requested", target: "task-1", before: null, after: { targetEnv: "staging" } },
    { action: "telegram.callback.created", target: "cb-1", before: null, after: null },
    { action: "telegram.callback.consumed", target: "cb-1", before: null, after: null },
  ]

  test.each(knownActions)("describes known action: $action", ({ action, target, before, after }) => {
    const sentence = describeAuditEntry({ action, target, before, after })
    expect(sentence).toBeTypeOf("string")
    expect(sentence.length).toBeGreaterThan(5)
    // Should not fall back to generic "<action> trên <target>"
    expect(sentence).not.toBe(`${action} trên ${target}`)
  })

  test("uses fallback '<action> trên <target>' for unknown actions", () => {
    const fallback = describeAuditEntry({
      action: "custom.unrecognized_action",
      target: "my-resource-123",
      before: null,
      after: null,
    })
    expect(fallback).toBe("custom.unrecognized_action trên my-resource-123")
  })

  test("never shows secret key values (apiToken, password, secret, cookie, key)", () => {
    const secretPayload = {
      apiToken: "super-secret-token-value-123",
      password: "my-super-secret-password-456",
      secretKey: "secret-key-value-789",
      sessionCookie: "cookie-value-abc",
      apiKey: "api-key-xyz",
      role: "developer",
      reason: "Build failed on step 3",
    }

    const desc = describeAuditEntry({
      action: "task.blocked",
      target: "task-1",
      before: {
        password: "old-password-should-not-leak",
      },
      after: secretPayload,
    })

    expect(desc).not.toContain("super-secret-token-value-123")
    expect(desc).not.toContain("my-super-secret-password-456")
    expect(desc).not.toContain("secret-key-value-789")
    expect(desc).not.toContain("cookie-value-abc")
    expect(desc).not.toContain("api-key-xyz")
    expect(desc).not.toContain("old-password-should-not-leak")

    // sanitizeAuditData also strips them completely from json
    const sanitized = sanitizeAuditData(secretPayload) as Record<string, unknown>
    expect(sanitized.apiToken).toBeUndefined()
    expect(sanitized.password).toBeUndefined()
    expect(sanitized.secretKey).toBeUndefined()
    expect(sanitized.sessionCookie).toBeUndefined()
    expect(sanitized.apiKey).toBeUndefined()
    expect(sanitized.role).toBe("developer")
    expect(sanitized.reason).toBe("Build failed on step 3")
  })
})

describe("describeAuditEntry locales", () => {
  const diacritics = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i
  const samples: Array<{ action: string; before?: unknown; after?: unknown }> = [
    { action: "project.create", after: { name: "Demo" } },
    { action: "plan.approve" },
    { action: "task.add_dependencies" },
    { action: "task.remove_dependency" },
    { action: "task.state_changed", before: { state: "QUEUED" }, after: { state: "RUNNING" } },
    { action: "task.push", after: { branch: "main" } },
    { action: "release.approve.production" },
    { action: "telegram.deploy.requested", after: { targetEnv: "staging" } },
    { action: "something.unknown" },
  ]

  it("English output has no Vietnamese diacritics and keeps the values", () => {
    for (const sample of samples) {
      const text = describeAuditEntry({ target: "t-1", before: null, after: null, ...sample }, "en")
      expect(text).not.toMatch(diacritics)
    }
    expect(describeAuditEntry({ action: "task.state_changed", target: null, before: { state: "QUEUED" }, after: { state: "RUNNING" } }, "en")).toBe(
      "Task state changed from QUEUED to RUNNING."
    )
  })

  it("Vietnamese stays the default", () => {
    expect(describeAuditEntry({ action: "plan.approve", target: null, before: null, after: null })).toBe("Phê duyệt kế hoạch thực thi.")
    expect(describeAuditEntry({ action: "task.remove_dependency", target: null, before: null, after: null })).toBe("Gỡ một phụ thuộc của tác vụ.")
  })
})
