import { describe, expect, it } from "vitest"
import { guardAdminEndpoint } from "./admin-guard"

describe("single-admin endpoint guard", () => {
  it("rejects role changes, including demotion", () => {
    expect(
      guardAdminEndpoint("/admin/set-role", { role: "user" }, "admin")
    ).toBe("ROLE_CHANGE_FORBIDDEN")
    expect(
      guardAdminEndpoint("/admin/set-role", { role: "admin" }, "user")
    ).toBe("ROLE_CHANGE_FORBIDDEN")
  })
  it("rejects role injection via create/update nested data and arrays", () => {
    for (const path of ["/admin/create-user", "/admin/update-user"]) {
      for (const body of [
        { role: "admin" },
        { role: ["admin"] },
        { data: { role: "admin" } },
      ]) {
        expect(guardAdminEndpoint(path, body, null)).toBe(
          "ROLE_CHANGE_FORBIDDEN"
        )
      }
    }
    expect(
      guardAdminEndpoint("/admin/create-user", { role: "user" }, null)
    ).toBe("OK")
  })
  it("protects administrator from every mutation supplied by the admin plugin", () => {
    for (const action of [
      "ban-user",
      "unban-user",
      "remove-user",
      "set-user-password",
      "impersonate-user",
      "revoke-user-session",
      "revoke-user-sessions",
      "update-user",
    ]) {
      expect(
        guardAdminEndpoint(`/admin/${action}`, { userId: "admin" }, "admin")
      ).toBe("ADMIN_PROTECTED")
    }
    expect(
      guardAdminEndpoint("/admin/ban-user", { userId: "user" }, "user")
    ).toBe("OK")
  })
  it("fails closed for newly introduced privileged endpoints", () => {
    expect(guardAdminEndpoint("/admin/future-mutating-action", {}, null)).toBe(
      "ROLE_CHANGE_FORBIDDEN"
    )
    expect(guardAdminEndpoint("/sign-in/email", {}, null)).toBe("OK")
  })
})
