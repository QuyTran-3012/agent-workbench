import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findUser: vi.fn(),
  headers: vi.fn(() => new Headers()),
  redirect: vi.fn((destination: string) => {
    throw new Error(`REDIRECT:${destination}`)
  }),
}))

vi.mock("@/server/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}))
vi.mock("@/server/db", () => ({
  prisma: { user: { findUnique: mocks.findUser } },
}))
vi.mock("next/headers", () => ({ headers: mocks.headers }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))

import { getSessionUser, requireUser } from "@/server/session"

describe("server session checks", () => {
  beforeEach(() => vi.clearAllMocks())

  test("missing or revoked sessions cannot enter the app", async () => {
    mocks.getSession.mockResolvedValue(null)
    expect(await getSessionUser()).toBeNull()
    expect(mocks.findUser).not.toHaveBeenCalled()
    await expect(requireUser()).rejects.toThrow("REDIRECT:/sign-in")
  })

  test("a currently banned account is rejected even if the session had old user data", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "u1", banned: false } })
    mocks.findUser.mockResolvedValue({ id: "u1", role: "user", banned: true })
    expect(await getSessionUser()).toBeNull()
    expect(mocks.getSession).toHaveBeenCalledWith({
      headers: expect.any(Headers),
      query: { disableCookieCache: true },
    })
  })

  test("a deleted account or unknown database role fails closed", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "u1" } })
    mocks.findUser.mockResolvedValueOnce(null)
    expect(await getSessionUser()).toBeNull()
    mocks.findUser.mockResolvedValueOnce({
      id: "u1",
      role: "owner",
      banned: false,
    })
    expect(await getSessionUser()).toBeNull()
  })

  test("returns only current safe account properties", async () => {
    const user = {
      id: "u1",
      name: "Test",
      email: "user@example.test",
      role: "user",
      banned: false,
      image: null,
    }
    mocks.getSession.mockResolvedValue({ user: { id: "u1", role: "admin" } })
    mocks.findUser.mockResolvedValue(user)
    expect(await requireUser()).toEqual(user)
  })
})
