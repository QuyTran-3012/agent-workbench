import { beforeEach, describe, expect, it, vi } from "vitest"

import { SCRIPT_PROMPT_TEMPLATE } from "./script-prompt"

const upsert = vi.fn()
const revalidatePath = vi.fn()
const getSessionUser = vi.fn()
const isAdmin = vi.fn()

vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }))
vi.mock("@/server/db", () => ({ prisma: { studioScriptPrompt: { upsert: (a: unknown) => upsert(a) } } }))
vi.mock("@/server/session", () => ({ getSessionUser: () => getSessionUser() }))
vi.mock("@/modules/access/is-admin", () => ({ isAdmin: (u: unknown) => isAdmin(u) }))

import { saveScriptPromptAction } from "./script-prompt-actions"

describe("saveScriptPromptAction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getSessionUser.mockResolvedValue({ id: "u1" })
    isAdmin.mockReturnValue(true)
  })

  it("không đăng nhập hoặc không phải admin thì FORBIDDEN, không ghi", async () => {
    getSessionUser.mockResolvedValue(null)
    isAdmin.mockReturnValue(false)
    expect(await saveScriptPromptAction("muse_script", SCRIPT_PROMPT_TEMPLATE)).toEqual({ ok: false, code: "FORBIDDEN" })
    expect(upsert).not.toHaveBeenCalled()
  })

  it("key lạ thì INVALID", async () => {
    expect(await saveScriptPromptAction("other", "x")).toEqual({ ok: false, code: "INVALID" })
    expect(upsert).not.toHaveBeenCalled()
  })

  it("thiếu biến thì MISSING_PLACEHOLDER, không ghi", async () => {
    const r = await saveScriptPromptAction("muse_script", "no vars")
    expect(r).toMatchObject({ ok: false, code: "MISSING_PLACEHOLDER" })
    expect(upsert).not.toHaveBeenCalled()
  })

  it("hợp lệ thì ghi một lần kèm updatedBy và làm mới hai trang", async () => {
    expect(await saveScriptPromptAction("philosophy_system", "new system")).toEqual({ ok: true })
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledWith({
      where: { key: "philosophy_system" },
      create: { key: "philosophy_system", content: "new system", updatedBy: "u1" },
      update: { content: "new system", updatedBy: "u1" },
    })
    expect(revalidatePath).toHaveBeenCalledWith("/youtube/settings")
    expect(revalidatePath).toHaveBeenCalledWith("/youtube/new")
  })
})
