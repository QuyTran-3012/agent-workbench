import { beforeEach, describe, expect, it, vi } from "vitest"

const service = vi.hoisted(() => ({
  createTaskForUser: vi.fn(),
  updateTaskForUser: vi.fn(),
  getTaskByIdForUser: vi.fn(),
  listTasksForUser: vi.fn(),
  getTaskByKeyForUser: vi.fn(),
  claimTaskForUser: vi.fn(),
  addTaskCommentForUser: vi.fn(),
}))
vi.mock("./service", () => service)
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

import {
  claimHttp,
  commentHttp,
  createHttp,
  detailHttp,
  keyHttp,
  listHttp,
  updateHttp,
} from "./http"

const url = "http://localhost:3010/api/tasks"
function request(value: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      Origin: "http://localhost:3010",
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(value),
  })
}

beforeEach(() => vi.resetAllMocks())

describe("Tasks HTTP boundary", () => {
  it("accepts bearer API requests without Origin while still rejecting a mismatched Origin", async () => {
    service.createTaskForUser.mockResolvedValue({
      ok: true,
      data: { id: "1", ticketKey: "TASK-001" },
    })
    const bearer = new Request(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer fixture",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title: "API" }),
    })
    expect((await createHttp(bearer)).status).toBe(201)
    expect(
      (
        await createHttp(
          request(
            { title: "API" },
            { Authorization: "Bearer fixture", Origin: "http://evil.test" }
          )
        )
      ).status
    ).toBe(403)
  })
  it("routes ticket-key reads through the owner-scoped service", async () => {
    service.getTaskByKeyForUser.mockResolvedValue({
      ok: false,
      code: "NOT_FOUND",
    })
    expect((await keyHttp("TASK-123")).status).toBe(404)
    expect(service.getTaskByKeyForUser).toHaveBeenCalledWith("TASK-123")
  })
  it("requires same-origin claims and preserves version conflicts", async () => {
    expect(
      (
        await claimHttp(
          request(
            { agent: "codex", expectedVersion: 1 },
            { Origin: "http://evil.test" }
          ),
          "1"
        )
      ).status
    ).toBe(403)
    expect(service.claimTaskForUser).not.toHaveBeenCalled()
    service.claimTaskForUser.mockResolvedValue({
      ok: false,
      code: "CONFLICT",
      reason: "NOT_READY",
    })
    expect(
      (await claimHttp(request({ agent: "codex", expectedVersion: 1 }), "1"))
        .status
    ).toBe(409)
  })
  it("does not allow reports to bypass service authorization", async () => {
    service.addTaskCommentForUser.mockResolvedValue({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(
      (await commentHttp(request({ body: "report", expectedVersion: 1 }), "1"))
        .status
    ).toBe(403)
  })
  it("rejects cross-origin and missing-origin writes before service mutation", async () => {
    for (const origin of ["http://evil.test", "null", ""]) {
      expect(
        (await createHttp(request({ title: "a" }, { Origin: origin }))).status
      ).toBe(403)
    }
    expect(service.createTaskForUser).not.toHaveBeenCalled()
  })
  it("rejects cross-site fetch metadata even with a matching Origin", async () => {
    expect(
      (
        await createHttp(
          request({ title: "a" }, { "Sec-Fetch-Site": "cross-site" })
        )
      ).status
    ).toBe(403)
  })
  it("rejects invalid content types and oversized body", async () => {
    expect(
      (await createHttp(request({}, { "Content-Type": "text/plain" }))).status
    ).toBe(415)
    expect(
      (await createHttp(request({ title: "x".repeat(140_000) }))).status
    ).toBe(413)
    expect(service.createTaskForUser).not.toHaveBeenCalled()
  })
  it("rejects malformed JSON and owner injection", async () => {
    expect(
      (
        await createHttp(
          new Request(url, {
            method: "POST",
            headers: {
              Origin: "http://localhost:3010",
              "Content-Type": "application/json",
            },
            body: "{",
          })
        )
      ).status
    ).toBe(400)
    expect(
      (await createHttp(request({ title: "a", ownerId: "another-user" })))
        .status
    ).toBe(400)
    expect(service.createTaskForUser).not.toHaveBeenCalled()
  })
  it("returns 201 with location and no-store for a service-authorized create", async () => {
    service.createTaskForUser.mockResolvedValue({
      ok: true,
      data: { id: "1", ticketKey: "TASK-1" },
    })
    const response = await createHttp(request({ title: "a" }))
    expect(response.status).toBe(201)
    expect(response.headers.get("location")).toBe("/api/tasks/1")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(service.createTaskForUser).toHaveBeenCalledWith(
      expect.objectContaining({ title: "a", status: "to_do" })
    )
  })
  it("preserves service authorization and ownership failures", async () => {
    service.createTaskForUser.mockResolvedValue({
      ok: false,
      code: "FORBIDDEN",
    })
    expect((await createHttp(request({ title: "a" }))).status).toBe(403)
    service.getTaskByIdForUser.mockResolvedValue({
      ok: false,
      code: "NOT_FOUND",
    })
    expect((await detailHttp("someone-elses-ticket")).status).toBe(404)
  })
  it("requires expectedVersion and fields; propagates conflict", async () => {
    expect((await updateHttp(request({ status: "done" }), "1")).status).toBe(
      400
    )
    expect(
      (await updateHttp(request({ expectedVersion: 1 }), "1")).status
    ).toBe(400)
    expect(service.updateTaskForUser).not.toHaveBeenCalled()
    service.updateTaskForUser.mockResolvedValue({
      ok: false,
      code: "CONFLICT",
      currentVersion: 2,
    })
    expect(
      (await updateHttp(request({ status: "done", expectedVersion: 1 }), "1"))
        .status
    ).toBe(409)
  })
  it("validates pagination and never allows owner filters", async () => {
    for (const query of ["page=NaN", "pageSize=999999", "ownerId=x"]) {
      expect((await listHttp(new Request(`${url}?${query}`))).status).toBe(400)
    }
    service.listTasksForUser.mockResolvedValue({
      ok: true,
      data: { items: [] },
    })
    expect(
      (await listHttp(new Request(`${url}?label=example&page=2&pageSize=10`)))
        .status
    ).toBe(200)
    expect(service.listTasksForUser).toHaveBeenCalledWith({
      label: "example",
      page: 2,
      pageSize: 10,
    })
  })
})
