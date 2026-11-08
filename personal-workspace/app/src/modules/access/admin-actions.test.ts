import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  findUser: vi.fn(),
  setModule: vi.fn(),
  banUser: vi.fn(),
  unbanUser: vi.fn(),
  setUserPassword: vi.fn(),
  headers: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/server/session", () => ({ getSessionUser: mocks.getSessionUser }))
vi.mock("@/server/db", () => ({
  prisma: { user: { findUnique: mocks.findUser } },
}))
vi.mock("@/modules/access/user-modules", () => ({ setModule: mocks.setModule }))
vi.mock("@/modules/access/modules", () => ({
  isToggleable: (slug: string) =>
    ["ai-engineer", "youtube", "ai-studio", "calendar", "resources"].includes(
      slug
    ),
}))
vi.mock("@/server/auth", () => ({
  auth: {
    api: {
      banUser: mocks.banUser,
      unbanUser: mocks.unbanUser,
      setUserPassword: mocks.setUserPassword,
    },
  },
}))
vi.mock("next/headers", () => ({ headers: mocks.headers }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))

import {
  banUser,
  setUserPassword,
  toggleModule,
  unbanUser,
} from "./admin-actions"

const actions = [
  () => toggleModule("target", "youtube", true),
  () => banUser("target"),
  () => unbanUser("target"),
  () => setUserPassword("target", "new-password-123"),
]

describe("admin server actions", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.getSessionUser.mockResolvedValue({
      id: "admin",
      role: "admin",
      banned: false,
    })
    mocks.findUser.mockResolvedValue({ id: "target", role: "user" })
    mocks.headers.mockResolvedValue(new Headers({ cookie: "session=test" }))
  })

  it.each(actions.map((action, index) => ({ action, index })))(
    "từ chối user thường trước mọi truy vấn/ghi ($index)",
    async ({ action }) => {
      mocks.getSessionUser.mockResolvedValue({
        id: "user",
        role: "user",
        banned: false,
      })
      expect(await action()).toEqual({ ok: false, code: "FORBIDDEN" })
      expect(mocks.findUser).not.toHaveBeenCalled()
      expect(mocks.setModule).not.toHaveBeenCalled()
      expect(mocks.banUser).not.toHaveBeenCalled()
      expect(mocks.unbanUser).not.toHaveBeenCalled()
      expect(mocks.setUserPassword).not.toHaveBeenCalled()
    }
  )

  it("từ chối khi chưa đăng nhập", async () => {
    mocks.getSessionUser.mockResolvedValue(null)
    expect(await banUser("target")).toEqual({ ok: false, code: "FORBIDDEN" })
    expect(mocks.findUser).not.toHaveBeenCalled()
  })

  it("từ chối phiên admin bị khóa", async () => {
    mocks.getSessionUser.mockResolvedValue({
      id: "admin",
      role: "admin",
      banned: true,
    })
    expect(await toggleModule("target", "youtube", true)).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(mocks.setModule).not.toHaveBeenCalled()
  })

  it.each(["", "settings", "admin", "user-management", "unknown"])(
    "không ghi module bất hợp lệ %s",
    async (slug) => {
      expect(await toggleModule("target", slug, false)).toEqual({
        ok: false,
        code: "INVALID_MODULE",
      })
      expect(mocks.setModule).not.toHaveBeenCalled()
    }
  )

  it("không nhận giá trị boolean giả từ client", async () => {
    expect(
      await toggleModule("target", "youtube", "false" as unknown as boolean)
    ).toEqual({ ok: false, code: "ERROR" })
    expect(mocks.setModule).not.toHaveBeenCalled()
  })

  it.each(actions.map((action, index) => ({ action, index })))(
    "bảo vệ tài khoản admin ($index)",
    async ({ action }) => {
      mocks.findUser.mockResolvedValue({ id: "target", role: "admin" })
      expect(await action()).toEqual({ ok: false, code: "ADMIN_PROTECTED" })
      expect(mocks.setModule).not.toHaveBeenCalled()
      expect(mocks.banUser).not.toHaveBeenCalled()
      expect(mocks.unbanUser).not.toHaveBeenCalled()
      expect(mocks.setUserPassword).not.toHaveBeenCalled()
    }
  )

  it("từ chối ID user trống trước khi đọc DB", async () => {
    expect(await banUser(" ")).toEqual({ ok: false, code: "ERROR" })
    expect(mocks.findUser).not.toHaveBeenCalled()
  })

  it("từ chối khi user đích không tồn tại", async () => {
    mocks.findUser.mockResolvedValue(null)
    expect(await banUser("missing")).toEqual({ ok: false, code: "ERROR" })
    expect(mocks.banUser).not.toHaveBeenCalled()
  })

  it("bật module hợp lệ và revalidate danh sách", async () => {
    expect(await toggleModule("target", "youtube", true)).toEqual({ ok: true })
    expect(mocks.setModule).toHaveBeenCalledWith("target", "youtube", true)
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/user-management")
  })

  it("gọi Better Auth ban bằng cookie hiện tại", async () => {
    expect(await banUser("target")).toEqual({ ok: true })
    expect(mocks.banUser).toHaveBeenCalledWith({
      body: { userId: "target" },
      headers: expect.any(Headers),
    })
  })

  it("gọi Better Auth unban thay vì tự sửa DB", async () => {
    expect(await unbanUser("target")).toEqual({ ok: true })
    expect(mocks.unbanUser).toHaveBeenCalledWith({
      body: { userId: "target" },
      headers: expect.any(Headers),
    })
  })

  it("từ chối mật khẩu mới ngắn", async () => {
    expect(await setUserPassword("target", "short")).toEqual({
      ok: false,
      code: "ERROR",
    })
    expect(mocks.setUserPassword).not.toHaveBeenCalled()
  })

  it("đặt mật khẩu qua API Better Auth", async () => {
    expect(await setUserPassword("target", "new-password-123")).toEqual({
      ok: true,
    })
    expect(mocks.setUserPassword).toHaveBeenCalledWith({
      body: { userId: "target", newPassword: "new-password-123" },
      headers: expect.any(Headers),
    })
  })

  it("không trả lỗi nội bộ hoặc dữ liệu nhạy cảm cho client", async () => {
    mocks.banUser.mockRejectedValue(new Error("internal-database-credential"))
    expect(await banUser("target")).toEqual({ ok: false, code: "ERROR" })
  })

  it("giữ mã bảo vệ admin từ hook khi thông báo đã dịch", async () => {
    mocks.banUser.mockRejectedValue({
      body: {
        code: "ADMIN_PROTECTED",
        message: "Tài khoản quản trị được bảo vệ",
      },
    })
    expect(await banUser("target")).toEqual({
      ok: false,
      code: "ADMIN_PROTECTED",
    })
  })

  it("giữ mã kiểm tra module từ tầng dữ liệu", async () => {
    mocks.setModule.mockRejectedValue(new Error("INVALID_MODULE"))
    expect(await toggleModule("target", "youtube", true)).toEqual({
      ok: false,
      code: "INVALID_MODULE",
    })
  })
})
