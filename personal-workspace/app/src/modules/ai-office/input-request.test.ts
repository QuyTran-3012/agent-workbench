import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"

vi.mock("@/server/db", () => ({ prisma: {} }))
vi.mock("./events", () => ({ recordEvent: vi.fn() }))
vi.mock("./audit", () => ({ recordAuditLog: vi.fn().mockResolvedValue({}) }))

import { loadProjectSecrets } from "./env-writer"
import {
  computeInputDigest,
  getOpenInputRequest,
  renderInputRequestHtml,
  resolveInputRequest,
  writeInputRequestArtifact,
  type InputRequest,
} from "./input-request"

let tmp: string

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-input-"))
})

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe("renderInputRequestHtml", () => {
  it("escapes item text", () => {
    const html = renderInputRequestHtml({
      taskKey: "TASK-10",
      taskTitle: "Check <script>alert(1)</script>",
      stage: "preflight",
      request: {
        kind: "approve_db_delete",
        items: [
          {
            label: "<img src=x onerror=alert(1)>",
            detail: ['DROP TABLE "<img src=x onerror=alert(1)>";'],
          },
        ],
        migrations: ["m1"],
        dumpPath: "/tmp/dumps/m1.sql",
      },
    })
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;")
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;")
    expect(html).not.toContain("<img src=x")
    expect(html).not.toContain("<script>")
  })

  it("html carries its own CSP so it is safe when shown through srcDoc", () => {
    const html = renderInputRequestHtml({
      taskKey: "TASK-1",
      taskTitle: "t",
      stage: "preflight",
      request: { kind: "missing_env", items: [{ key: "FOO", comment: "" }] },
    })
    expect(html).toContain(`http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"`)
  })

  it("html never contains env values", () => {
    const secretVal = "super-secret-token-value-999"
    const html = renderInputRequestHtml({
      taskKey: "TASK-11",
      taskTitle: "Env check",
      stage: "preflight",
      request: {
        kind: "missing_env",
        items: [
          { key: "STRIPE_API_KEY", comment: "Key thanh toán" },
          { key: "AUTH_SECRET", comment: "Khóa phiên" },
        ],
      },
    })
    expect(html).toContain("STRIPE_API_KEY")
    expect(html).toContain("AUTH_SECRET")
    expect(html).not.toContain(secretVal)
    expect(html).not.toContain("STRIPE_API_KEY=")
    expect(html).not.toContain("AUTH_SECRET=")
  })

  it("html lists task, stage, Vietnamese reason, what the user does and what AI Office does next", () => {
    const envHtml = renderInputRequestHtml({
      taskKey: "TASK-12",
      taskTitle: "Setup env",
      stage: "preflight",
      request: {
        kind: "missing_env",
        items: [{ key: "RESEND_KEY", comment: "Gửi email thông báo" }],
      },
    })
    expect(envHtml).toContain("TASK-12: Setup env")
    expect(envHtml).toContain("preflight")
    expect(envHtml).toContain("Lý do")
    expect(envHtml).toContain("Việc bạn cần làm")
    expect(envHtml).toContain("AI Office sẽ làm gì tiếp theo")
    expect(envHtml).toContain("RESEND_KEY")
    expect(envHtml).toContain("Gửi email thông báo")

    const dbHtml = renderInputRequestHtml({
      taskKey: "TASK-13",
      taskTitle: "Migrate dev DB",
      stage: "preflight",
      request: {
        kind: "approve_db_delete",
        items: [
          {
            label: "20261126_drop_old",
            detail: ['DROP TABLE "OldSession";'],
          },
        ],
        migrations: ["20261126_drop_old"],
        dumpPath: "/storage/db-dumps/proj/2026-11-26.sql",
      },
    })
    expect(dbHtml).toContain("TASK-13: Migrate dev DB")
    expect(dbHtml).toContain("preflight")
    expect(dbHtml).toContain("20261126_drop_old")
    expect(dbHtml).toContain("DROP TABLE &quot;OldSession&quot;;")
    expect(dbHtml).toContain("/storage/db-dumps/proj/2026-11-26.sql")
    expect(dbHtml).toContain("Việc bạn cần làm")
    expect(dbHtml).toContain("AI Office sẽ làm gì tiếp theo")
  })
})

describe("resolveInputRequest", () => {
  function makeMockDb(request: InputRequest) {
    const approvals: Record<string, unknown>[] = []
    const task = {
      id: "t1",
      projectId: "p1",
      key: "TASK-1",
      title: "Test task",
      state: "NEEDS_INPUT",
      version: 3,
      project: { id: "p1", key: "mekong-contractors" },
    }
    const ev = {
      id: BigInt(1),
      taskId: "t1",
      type: "task.needs_input",
      payload: {
        inputKind: request.kind,
        itemLabels:
          request.kind === "missing_env"
            ? request.items.map((i) => i.key)
            : request.items.map((i) => i.label),
        htmlPath: "t1/input/input-request.html",
      },
    }
    const db = {
      aiOfficeTask: {
        findUnique: async () => task,
      },
      aiOfficeEvent: {
        findFirst: async () => ev,
      },
      aiOfficeApproval: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          approvals.push(data)
          return { id: "app-1", ...data }
        },
      },
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>) => cb(db),
    }
    return { db: db as unknown as PrismaClient, approvals }
  }

  it("resolve missing_env saves secrets and requeues", async () => {
    const artifactsRoot = path.join(tmp, "art")
    const storageRoot = path.join(tmp, "storage")
    const request: InputRequest = {
      kind: "missing_env",
      items: [{ key: "MY_API_KEY", comment: "API key" }],
    }
    await writeInputRequestArtifact({
      artifactsRoot,
      taskId: "t1",
      taskKey: "TASK-1",
      taskTitle: "Test task",
      stage: "preflight",
      request,
    })

    const { db } = makeMockDb(request)
    const open = await getOpenInputRequest(db, "t1", artifactsRoot)
    expect(open?.kind).toBe("missing_env")

    const requeue = vi.fn().mockResolvedValue({ run: { id: "run-2", attempt: 2 } })
    const res = await resolveInputRequest(
      db,
      {
        taskId: "t1",
        actorId: "user-1",
        action: { kind: "missing_env", values: { MY_API_KEY: "secret-abc" } },
      },
      { artifactsRoot, storageRoot, requeue }
    )

    expect(res).toEqual({
      requeued: true,
      nextState: "QUEUED",
      run: { id: "run-2", attempt: 2 },
    })
    expect(requeue).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: "t1",
        expectedVersion: 3,
        actorId: "user-1",
      })
    )
    const secrets = await loadProjectSecrets("mekong-contractors", storageRoot)
    expect(secrets).toEqual({ MY_API_KEY: "secret-abc" })
  })

  it("resolve approve_db_delete records approval digest and requeues", async () => {
    const artifactsRoot = path.join(tmp, "art")
    const storageRoot = path.join(tmp, "storage")
    const items = [{ label: "20261126_drop", detail: ['DROP TABLE "Legacy";'] }]
    const request: InputRequest = {
      kind: "approve_db_delete",
      items,
      migrations: ["20261126_drop"],
    }
    await writeInputRequestArtifact({
      artifactsRoot,
      taskId: "t1",
      taskKey: "TASK-1",
      taskTitle: "Test task",
      stage: "preflight",
      request,
    })

    const { db, approvals } = makeMockDb(request)
    const requeue = vi.fn().mockResolvedValue({ run: { id: "run-3", attempt: 2 } })
    const res = await resolveInputRequest(
      db,
      {
        taskId: "t1",
        actorId: "user-1",
        action: { kind: "approve_db_delete", approve: true },
      },
      { artifactsRoot, storageRoot, requeue }
    )

    expect(res.requeued).toBe(true)
    expect(approvals).toHaveLength(1)
    expect(approvals[0]).toMatchObject({
      scope: "db_delete",
      targetId: "t1",
      digest: computeInputDigest(items),
      action: "approve",
    })
    expect(requeue).toHaveBeenCalledTimes(1)
  })
})
