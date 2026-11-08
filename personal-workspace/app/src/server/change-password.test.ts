import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { auth } from "@/server/auth"
import { prisma } from "@/server/db"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `auth-${randomUUID()}`
const originalPassword = "local-test-original-123"
const newPassword = "local-test-new-456"
const makeEmail = () => `${prefix}-${randomUUID()}@example.test`

async function signIn(email: string, password = originalPassword) {
  const result = await auth.api.signInEmail({
    body: { email, password },
    returnHeaders: true,
  })
  const cookie = result.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
  return {
    ...result,
    headers: new Headers({ cookie, origin: process.env.BETTER_AUTH_URL! }),
  }
}

describe.skipIf(!enabled)("Better Auth integration (isolated database)", () => {
  beforeAll(() => {
    if (
      new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test"
    )
      throw new Error("TEST_DATABASE_REQUIRED")
  })
  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
  })

  it("normalizes email on the server and prevents duplicate case variants", async () => {
    const email = makeEmail()
    await auth.api.signUpEmail({
      body: {
        email: ` ${email.toUpperCase()} `,
        password: originalPassword,
        name: "Test",
      },
    })
    const login = await signIn(` ${email.toUpperCase()} `)
    expect(login.response.user.email).toBe(email)
    await expect(
      auth.api.signUpEmail({
        body: {
          email: email.toUpperCase(),
          password: originalPassword,
          name: "Duplicate",
        },
      })
    ).rejects.toThrow()
    expect(await prisma.user.count({ where: { email } })).toBe(1)
  })

  it("rejects privilege fields supplied by a signup/update client", async () => {
    const email = makeEmail()
    const response = await auth.handler(
      new Request(`${process.env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: process.env.BETTER_AUTH_URL!,
        },
        body: JSON.stringify({
          email,
          password: originalPassword,
          name: "Test",
          role: "admin",
          banned: true,
        }),
      })
    )
    expect(response.status).toBe(400)
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull()
    await auth.api.signUpEmail({
      body: { email, password: originalPassword, name: "Test" },
    })
    const stored = await prisma.user.findUniqueOrThrow({ where: { email } })
    expect(stored.role).toBe("user")
    expect(stored.banned).toBe(false)
    const login = await signIn(email)
    const update = await auth.handler(
      new Request(`${process.env.BETTER_AUTH_URL}/api/auth/update-user`, {
        method: "POST",
        headers: {
          ...Object.fromEntries(login.headers),
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Updated", role: "admin" }),
      })
    )
    expect(update.status).toBe(400)
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: stored.id } })).role
    ).toBe("user")
  })

  it("wrong current password leaves the original credential valid", async () => {
    const email = makeEmail()
    await auth.api.signUpEmail({
      body: { email, password: originalPassword, name: "Test" },
    })
    const login = await signIn(email)
    await expect(
      auth.api.changePassword({
        headers: login.headers,
        body: { currentPassword: "incorrect-password", newPassword },
      })
    ).rejects.toThrow()
    await expect(signIn(email)).resolves.toBeTruthy()
  })

  it("changes password and rejects the old credential", async () => {
    const email = makeEmail()
    await auth.api.signUpEmail({
      body: { email, password: originalPassword, name: "Test" },
    })
    const login = await signIn(email)
    await auth.api.changePassword({
      headers: login.headers,
      body: {
        currentPassword: originalPassword,
        newPassword,
        revokeOtherSessions: true,
      },
    })
    await expect(signIn(email, newPassword)).resolves.toBeTruthy()
    await expect(signIn(email)).rejects.toThrow()
  })

  it("blocks privileged HTTP mutations against the sole administrator", async () => {
    const email = makeEmail()
    await auth.api.signUpEmail({
      body: { email, password: originalPassword, name: "Admin test" },
    })
    const administrator = await prisma.user.update({
      where: { email },
      data: { role: "admin" },
    })
    const login = await signIn(email)
    for (const [path, body] of [
      ["set-role", { userId: administrator.id, role: "user" }],
      [
        "create-user",
        {
          email: makeEmail(),
          name: "Another admin",
          password: originalPassword,
          role: "admin",
        },
      ],
      ["update-user", { userId: administrator.id, data: { role: "user" } }],
      ["ban-user", { userId: administrator.id }],
      ["remove-user", { userId: administrator.id }],
      ["set-user-password", { userId: administrator.id, newPassword }],
      ["revoke-user-session", { sessionToken: login.response.token }],
      [
        "revoke-user-session",
        { sessionToken: login.response.token, userId: "does-not-exist" },
      ],
    ] as const) {
      const response = await auth.handler(
        new Request(`${process.env.BETTER_AUTH_URL}/api/auth/admin/${path}`, {
          method: "POST",
          headers: {
            ...Object.fromEntries(login.headers),
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        })
      )
      expect(response.status, path).toBe(403)
    }
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: administrator.id } }))
        .role
    ).toBe("admin")
  })

  it("ban deletes existing sessions and prevents a new sign-in", async () => {
    const adminEmail = makeEmail()
    const userEmail = makeEmail()
    await auth.api.signUpEmail({
      body: {
        email: adminEmail,
        password: originalPassword,
        name: "Admin test",
      },
    })
    await auth.api.signUpEmail({
      body: { email: userEmail, password: originalPassword, name: "User test" },
    })
    await prisma.user.update({
      where: { email: adminEmail },
      data: { role: "admin" },
    })
    const administratorLogin = await signIn(adminEmail)
    const userLogin = await signIn(userEmail)
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: userEmail },
    })
    await auth.api.banUser({
      headers: administratorLogin.headers,
      body: { userId: user.id },
    })
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0)
    expect(
      await auth.api.getSession({
        headers: userLogin.headers,
        query: { disableCookieCache: true },
      })
    ).toBeNull()
    await expect(signIn(userEmail)).rejects.toThrow()
    await auth.api.unbanUser({
      headers: administratorLogin.headers,
      body: { userId: user.id },
    })
    await expect(signIn(userEmail)).resolves.toBeTruthy()
  })
})
