import { NextRequest } from "next/server"
import { describe, expect, test } from "vitest"

import { proxy } from "@/proxy"

describe("optimistic session redirects", () => {
  test("an anonymous app request goes to sign in", () => {
    const response = proxy(new NextRequest("http://localhost:3010/youtube"))
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe(
      "http://localhost:3010/sign-in"
    )
  })

  test.each(["sign-in", "sign-up"])(
    "a stale cookie can still reach %s for real server validation",
    (path) => {
      const response = proxy(
        new NextRequest(`http://localhost:3010/${path}`, {
          headers: { cookie: "better-auth.session_token=revoked-session" },
        })
      )
      expect(response.headers.get("location")).toBeNull()
      expect(response.headers.get("x-middleware-next")).toBe("1")
    }
  )

  test("a cookie is only a hint; server checks will validate it", () => {
    const response = proxy(
      new NextRequest("http://localhost:3010/youtube", {
        headers: { cookie: "better-auth.session_token=session" },
      })
    )
    expect(response.headers.get("location")).toBeNull()
  })
})
