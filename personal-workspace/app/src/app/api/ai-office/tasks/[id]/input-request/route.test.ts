import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { NextRequest } from "next/server"
import type { SessionUser } from "@/server/auth"

vi.mock("@/server/db", () => ({ prisma: {} }))

import * as accessModule from "@/modules/ai-office/access"
import * as inputRequestModule from "@/modules/ai-office/input-request"
import * as queueModule from "@/modules/ai-office/queue"
import { GET, POST } from "./route"

function mockUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "user-1",
    name: "User One",
    email: "user1@example.com",
    role: "admin",
    banned: false,
    image: null,
    ...overrides,
  }
}

let tmp: string

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-route-input-"))
  vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
    user: mockUser(),
  })
  vi.spyOn(accessModule, "verifyTaskAccess").mockResolvedValue({
    task: { id: "t1", version: 1 } as never,
    project: { id: "p1", ownerId: "user-1", key: "proj", name: "Proj" },
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe("/api/ai-office/tasks/[id]/input-request", () => {
  const context = { params: Promise.resolve({ id: "t1" }) }

  it("route GET sets CSP and nosniff; POST 409 when no request", async () => {
    const htmlPath = path.join(tmp, "t1", "input", "input-request.html")
    fs.mkdirSync(path.dirname(htmlPath), { recursive: true })
    fs.writeFileSync(htmlPath, "<!DOCTYPE html><html><body>ok</body></html>", "utf8")

    const origEnv = process.env.AI_OFFICE_DATA_DIR
    process.env.AI_OFFICE_DATA_DIR = tmp
    try {
      vi.resetModules()
      const accessFresh = await import("@/modules/ai-office/access")
      const inputFresh = await import("@/modules/ai-office/input-request")
      const routeFresh = await import("./route")

      vi.spyOn(accessFresh, "requireAiOfficeApiUser").mockResolvedValue({
        user: mockUser(),
      })
      vi.spyOn(accessFresh, "verifyTaskAccess").mockResolvedValue({
        task: { id: "t1", version: 1 } as never,
        project: { id: "p1", ownerId: "user-1", key: "proj", name: "Proj" },
      })
      vi.spyOn(inputFresh, "getOpenInputRequest").mockResolvedValue({
        kind: "missing_env",
        items: [{ key: "FOO", comment: "bar" }],
        htmlPath: "t1/input/input-request.html",
      })

      const getRes = await routeFresh.GET(
        new NextRequest("http://localhost/api/ai-office/tasks/t1/input-request"),
        context
      )
      expect(getRes.status).toBe(200)
      expect(getRes.headers.get("Content-Type")).toBe("text/html; charset=utf-8")
      expect(getRes.headers.get("Content-Security-Policy")).toBe(
        "default-src 'none'; style-src 'unsafe-inline'"
      )
      expect(getRes.headers.get("X-Content-Type-Options")).toBe("nosniff")
      expect(await getRes.text()).toContain("<body>ok</body>")
    } finally {
      if (origEnv === undefined) delete process.env.AI_OFFICE_DATA_DIR
      else process.env.AI_OFFICE_DATA_DIR = origEnv
    }

    vi.spyOn(inputRequestModule, "resolveInputRequest").mockRejectedValue(
      new inputRequestModule.NoInputRequestError()
    )
    const postRes = await POST(
      new NextRequest("http://localhost/api/ai-office/tasks/t1/input-request", {
        method: "POST",
        body: JSON.stringify({ kind: "missing_env", values: { FOO: "bar" } }),
      }),
      context
    )
    expect(postRes.status).toBe(409)
    const json = await postRes.json()
    expect(json.code).toBe("NO_INPUT_REQUEST")
  })

  it("GET ?format=json returns kind and labels only", async () => {
    vi.spyOn(inputRequestModule, "getOpenInputRequest").mockResolvedValue({
      kind: "missing_env",
      items: [{ key: "FOO", comment: "secret-ish note" }],
      htmlPath: "t1/input/input-request.html",
    })
    const res = await GET(
      new NextRequest("http://localhost/api/ai-office/tasks/t1/input-request?format=json"),
      context
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, data: { kind: "missing_env", itemLabels: ["FOO"] } })
  })

  it("GET returns 409 NO_INPUT_REQUEST when nothing is open", async () => {
    vi.spyOn(inputRequestModule, "getOpenInputRequest").mockResolvedValue(null)
    const res = await GET(
      new NextRequest("http://localhost/api/ai-office/tasks/t1/input-request"),
      context
    )
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.code).toBe("NO_INPUT_REQUEST")
  })

  it("POST returns 400 on invalid body and 200 on valid resolution", async () => {
    const badRes = await POST(
      new NextRequest("http://localhost/api/ai-office/tasks/t1/input-request", {
        method: "POST",
        body: JSON.stringify({ kind: "unknown" }),
      }),
      context
    )
    expect(badRes.status).toBe(400)

    vi.spyOn(inputRequestModule, "resolveInputRequest").mockResolvedValue({
      requeued: true,
      nextState: "QUEUED",
      run: { id: "run-2", attempt: 2 },
    })
    vi.spyOn(queueModule, "getAiOfficeBoss").mockResolvedValue({} as never)
    vi.spyOn(queueModule, "enqueueAiOfficeJob").mockResolvedValue({
      enqueued: true,
      jobId: "j-1",
    })

    const okRes = await POST(
      new NextRequest("http://localhost/api/ai-office/tasks/t1/input-request", {
        method: "POST",
        body: JSON.stringify({
          kind: "approve_db_delete",
          approve: true,
          note: "ok",
        }),
      }),
      context
    )
    expect(okRes.status).toBe(200)
    const json = await okRes.json()
    expect(json.ok).toBe(true)
    expect(json.data.nextState).toBe("QUEUED")
  })
})
