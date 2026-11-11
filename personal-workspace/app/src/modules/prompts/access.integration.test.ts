import { randomUUID } from "node:crypto"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  notFound: vi.fn((): never => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/server/session", () => ({
  getSessionUser: mocks.getSessionUser,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}))

import type { PrismaClient } from "@/generated/prisma/client"
import type { SessionUser } from "@/server/auth"
import { prisma } from "@/server/db"

import {
  PROMPTS_MODULE_SLUG,
  authorizePersonalPromptStateAccess,
  authorizePromptsAdmin,
  authorizePromptsRead,
  authorizeViewerForAdminAction,
  authorizeViewerForCatalogRead,
  canAccessPersonalPromptState,
  canAccessPromptsCatalog,
  canManagePrompts,
  getPromptsAdmin,
  getPromptsReader,
  requirePromptsAdminPage,
  requirePromptsReaderPage,
  resolvePromptsViewerByUserId,
  type PromptsAccessViewer,
} from "./access"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `prompts-access-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

function makeViewer(
  overrides: Partial<PromptsAccessViewer> = {}
): PromptsAccessViewer {
  return {
    id: overrides.id ?? "user-1",
    name: overrides.name ?? "User One",
    email: overrides.email ?? "user-1@example.test",
    role: overrides.role ?? "user",
    banned: overrides.banned ?? false,
    image: overrides.image ?? null,
    modules: overrides.modules ?? [PROMPTS_MODULE_SLUG],
    isAdmin: overrides.isAdmin ?? false,
  }
}

describe("prompts access pure predicates", () => {
  it("uses resources as the prompts module slug", () => {
    expect(PROMPTS_MODULE_SLUG).toBe("resources")
  })

  it("enforces fail-closed catalog read rules", () => {
    expect(canAccessPromptsCatalog(null)).toBe(false)
    expect(
      canAccessPromptsCatalog({
        role: "user",
        modules: [PROMPTS_MODULE_SLUG],
      })
    ).toBe(true)
    expect(
      canAccessPromptsCatalog({
        role: "user",
        modules: ["youtube", "tasks"],
      })
    ).toBe(false)
    expect(
      canAccessPromptsCatalog({
        role: "user",
        modules: ["user-management", "knowledge-graph", "admin"],
      })
    ).toBe(false)
    expect(
      canAccessPromptsCatalog({
        role: "user",
        banned: true,
        modules: [PROMPTS_MODULE_SLUG],
      })
    ).toBe(false)
    expect(
      canAccessPromptsCatalog({
        role: "admin",
        banned: false,
        modules: [],
      })
    ).toBe(true)
    expect(
      canAccessPromptsCatalog({
        role: "admin",
        banned: null,
        modules: [],
      })
    ).toBe(true)
    expect(
      canAccessPromptsCatalog({
        role: "admin",
        banned: true,
        modules: [PROMPTS_MODULE_SLUG],
      })
    ).toBe(false)
    expect(
      canAccessPromptsCatalog({
        role: "moderator",
        modules: [PROMPTS_MODULE_SLUG],
      })
    ).toBe(false)
  })

  it("enforces admin-only prompt management rules", () => {
    expect(canManagePrompts(null)).toBe(false)
    expect(canManagePrompts({ role: "admin" })).toBe(true)
    expect(canManagePrompts({ role: "admin", banned: null })).toBe(true)
    expect(canManagePrompts({ role: "admin", banned: false })).toBe(true)
    expect(canManagePrompts({ role: "admin", banned: true })).toBe(false)
    expect(canManagePrompts({ role: "user", banned: false })).toBe(false)
    expect(canManagePrompts({ role: "superadmin", banned: false })).toBe(false)
  })

  it("enforces strict self-only personal prompt state access", () => {
    const owner = {
      id: "user-a",
      role: "user",
      banned: false,
      modules: [PROMPTS_MODULE_SLUG],
    }
    const other = {
      id: "user-b",
      role: "user",
      banned: false,
      modules: [PROMPTS_MODULE_SLUG],
    }
    const admin = {
      id: "admin-1",
      role: "admin",
      banned: false,
      modules: [],
    }

    expect(canAccessPersonalPromptState(null, owner.id)).toBe(false)
    expect(canAccessPersonalPromptState(owner, "")).toBe(false)
    expect(canAccessPersonalPromptState(owner, "   ")).toBe(false)
    expect(canAccessPersonalPromptState({ ...admin, id: "" }, "")).toBe(false)
    expect(canAccessPersonalPromptState(owner, owner.id)).toBe(true)
    expect(
      canAccessPersonalPromptState({ ...owner, modules: ["youtube"] }, owner.id)
    ).toBe(false)
    expect(
      canAccessPersonalPromptState({ ...owner, banned: true }, owner.id)
    ).toBe(false)
    expect(canAccessPersonalPromptState(other, owner.id)).toBe(false)
    expect(canAccessPersonalPromptState(admin, owner.id)).toBe(false)
    expect(canAccessPersonalPromptState(admin, admin.id)).toBe(true)
    expect(
      canAccessPersonalPromptState({ ...admin, banned: true }, admin.id)
    ).toBe(false)
  })

  it("authorizes pre-resolved viewers without trusting stale flags", () => {
    const reader = makeViewer()
    const admin = makeViewer({
      id: "admin-1",
      role: "admin",
      modules: [],
      isAdmin: true,
    })
    const tamperedNonAdmin = makeViewer({
      role: "user",
      modules: [PROMPTS_MODULE_SLUG],
      isAdmin: true,
    })

    expect(authorizeViewerForCatalogRead(null)).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(
      authorizeViewerForCatalogRead(makeViewer({ modules: ["tasks"] }))
    ).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(authorizeViewerForCatalogRead(reader)).toEqual({
      ok: true,
      viewer: reader,
    })
    expect(authorizeViewerForCatalogRead(admin)).toEqual({
      ok: true,
      viewer: admin,
    })

    expect(authorizeViewerForAdminAction(null)).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(authorizeViewerForAdminAction(tamperedNonAdmin)).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(
      authorizeViewerForAdminAction(
        makeViewer({ role: "admin", banned: true, isAdmin: true })
      )
    ).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(authorizeViewerForAdminAction(admin)).toEqual({
      ok: true,
      viewer: admin,
    })

    expect(authorizePersonalPromptStateAccess(null, reader.id)).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(authorizePersonalPromptStateAccess(reader, reader.id)).toEqual({
      ok: true,
      userId: reader.id,
    })
    expect(authorizePersonalPromptStateAccess(admin, reader.id)).toEqual({
      ok: false,
      code: "FORBIDDEN",
    })
  })
})

describe.skipIf(!enabled)(
  "prompts access integration (isolated test database)",
  () => {
    const createdEntryIds: string[] = []
    const createdSourceIds: string[] = []

    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
    })

    beforeEach(() => {
      vi.clearAllMocks()
      mocks.getSessionUser.mockResolvedValue(null)
    })

    afterEach(async () => {
      if (createdEntryIds.length > 0) {
        await prisma.promptEntry.deleteMany({
          where: { id: { in: createdEntryIds.splice(0) } },
        })
      }
      if (createdSourceIds.length > 0) {
        await prisma.promptSource.deleteMany({
          where: { id: { in: createdSourceIds.splice(0) } },
        })
      }
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    afterAll(async () => {
      await prisma.$disconnect()
    })

    async function createDbUser(options: {
      suffix: string
      role?: string
      banned?: boolean
      modules?: string[]
    }) {
      const user = await prisma.user.create({
        data: {
          id: randomUUID(),
          email: email(options.suffix),
          name: `User ${options.suffix}`,
          role: options.role ?? "user",
          banned: options.banned ?? false,
        },
      })

      if (options.modules && options.modules.length > 0) {
        await prisma.userModule.createMany({
          data: options.modules.map((mod) => ({
            userId: user.id,
            module: mod,
          })),
        })
      }

      return user
    }

    function toSessionUser(user: {
      id: string
      name: string
      email: string
      role: string
      banned: boolean | null
      image: string | null
    }): SessionUser {
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role === "admin" ? "admin" : "user",
        banned: user.banned,
        image: user.image,
      }
    }

    it("denies regular users without resources even when youtube and tasks are enabled", async () => {
      const user = await createDbUser({
        suffix: "no-resources",
        modules: ["youtube", "tasks"],
      })

      expect(await resolvePromptsViewerByUserId(prisma, user.id)).toBeNull()

      mocks.getSessionUser.mockResolvedValue(toSessionUser(user))

      expect(await getPromptsReader()).toBeNull()
      expect(await getPromptsAdmin()).toBeNull()
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      expect(await authorizePromptsAdmin()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      await expect(requirePromptsReaderPage()).rejects.toThrow("NEXT_NOT_FOUND")
      await expect(requirePromptsAdminPage()).rejects.toThrow("NEXT_NOT_FOUND")
      expect(mocks.notFound).toHaveBeenCalledTimes(2)
      expect(mocks.redirect).not.toHaveBeenCalled()
    })

    it("allows regular users with resources to read catalog but denies admin access", async () => {
      const user = await createDbUser({
        suffix: "reader",
        modules: ["resources", "tasks"],
      })

      const resolved = await resolvePromptsViewerByUserId(prisma, user.id)
      expect(resolved).not.toBeNull()
      expect(resolved?.id).toBe(user.id)
      expect(resolved?.isAdmin).toBe(false)
      expect(resolved?.banned).toBe(false)
      expect(resolved?.modules).toEqual(["resources", "tasks"])

      mocks.getSessionUser.mockResolvedValue(toSessionUser(user))

      const reader = await getPromptsReader()
      expect(reader?.id).toBe(user.id)
      expect(reader?.isAdmin).toBe(false)
      expect(reader?.modules).toEqual(["resources", "tasks"])

      const readAuth = await authorizePromptsRead()
      expect(readAuth).toEqual({
        ok: true,
        viewer: expect.objectContaining({
          id: user.id,
          role: "user",
          isAdmin: false,
          modules: ["resources", "tasks"],
        }),
      })

      const pageViewer = await requirePromptsReaderPage()
      expect(pageViewer.id).toBe(user.id)
      expect(pageViewer.isAdmin).toBe(false)

      expect(await getPromptsAdmin()).toBeNull()
      expect(await authorizePromptsAdmin()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      await expect(requirePromptsAdminPage()).rejects.toThrow("NEXT_NOT_FOUND")
      expect(mocks.notFound).toHaveBeenCalledTimes(1)
      expect(mocks.redirect).not.toHaveBeenCalled()
    })

    it("strips injected non-toggleable slugs from user_modules and still requires resources", async () => {
      const injectedOnly = await createDbUser({
        suffix: "injected-only",
        modules: ["user-management", "admin", "knowledge-graph", "settings"],
      })

      expect(
        await resolvePromptsViewerByUserId(prisma, injectedOnly.id)
      ).toBeNull()

      mocks.getSessionUser.mockResolvedValue(toSessionUser(injectedOnly))
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })

      const injectedWithResources = await createDbUser({
        suffix: "injected-with-resources",
        modules: ["user-management", "admin", "resources"],
      })

      const resolved = await resolvePromptsViewerByUserId(
        prisma,
        injectedWithResources.id
      )
      expect(resolved).not.toBeNull()
      expect(resolved?.isAdmin).toBe(false)
      expect(resolved?.modules).toEqual(["resources"])

      mocks.getSessionUser.mockResolvedValue(
        toSessionUser(injectedWithResources)
      )
      const auth = await authorizePromptsRead()
      expect(auth.ok).toBe(true)
      if (auth.ok) {
        expect(auth.viewer.modules).toEqual(["resources"])
      }
    })

    it("grants both reader and admin access to non-banned admin without resources row", async () => {
      const admin = await createDbUser({
        suffix: "admin",
        role: "admin",
        modules: [],
      })

      const resolved = await resolvePromptsViewerByUserId(prisma, admin.id)
      expect(resolved).not.toBeNull()
      expect(resolved?.id).toBe(admin.id)
      expect(resolved?.role).toBe("admin")
      expect(resolved?.isAdmin).toBe(true)
      expect(resolved?.modules).toEqual([])

      mocks.getSessionUser.mockResolvedValue(toSessionUser(admin))

      expect((await getPromptsReader())?.isAdmin).toBe(true)
      expect((await getPromptsAdmin())?.isAdmin).toBe(true)

      const readAuth = await authorizePromptsRead()
      expect(readAuth.ok).toBe(true)
      if (readAuth.ok) {
        expect(readAuth.viewer.isAdmin).toBe(true)
      }

      const adminAuth = await authorizePromptsAdmin()
      expect(adminAuth.ok).toBe(true)
      if (adminAuth.ok) {
        expect(adminAuth.viewer.isAdmin).toBe(true)
      }

      expect((await requirePromptsReaderPage()).isAdmin).toBe(true)
      expect((await requirePromptsAdminPage()).isAdmin).toBe(true)
      expect(mocks.notFound).not.toHaveBeenCalled()
      expect(mocks.redirect).not.toHaveBeenCalled()
    })

    it("fails closed for banned admin, banned user, unknown role, and missing user", async () => {
      const bannedAdmin = await createDbUser({
        suffix: "banned-admin",
        role: "admin",
        banned: true,
        modules: ["resources"],
      })
      const bannedUser = await createDbUser({
        suffix: "banned-user",
        role: "user",
        banned: true,
        modules: ["resources"],
      })

      expect(
        await resolvePromptsViewerByUserId(prisma, bannedAdmin.id)
      ).toBeNull()
      expect(
        await resolvePromptsViewerByUserId(prisma, bannedUser.id)
      ).toBeNull()
      expect(
        await resolvePromptsViewerByUserId(prisma, randomUUID())
      ).toBeNull()

      // DB enforces role CHECK ('admin', 'user'); verify defense-in-depth for unexpected role values.
      const unexpectedRoleDb = {
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: "unexpected-role-user",
            name: "Unexpected Role",
            email: email("unexpected-role"),
            role: "moderator",
            banned: false,
            image: null,
            modules: [{ module: "resources" }],
          }),
        },
      } as unknown as PrismaClient
      expect(
        await resolvePromptsViewerByUserId(
          unexpectedRoleDb,
          "unexpected-role-user"
        )
      ).toBeNull()

      // Even if a stale session object surfaces a banned admin, guards fail closed.
      mocks.getSessionUser.mockResolvedValue(toSessionUser(bannedAdmin))
      expect(await getPromptsReader()).toBeNull()
      expect(await getPromptsAdmin()).toBeNull()
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      expect(await authorizePromptsAdmin()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      await expect(requirePromptsReaderPage()).rejects.toThrow("NEXT_NOT_FOUND")
      await expect(requirePromptsAdminPage()).rejects.toThrow("NEXT_NOT_FOUND")

      mocks.getSessionUser.mockResolvedValue(toSessionUser(bannedUser))
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
    })

    it("handles unauthenticated sessions consistently", async () => {
      mocks.getSessionUser.mockResolvedValue(null)

      expect(await getPromptsReader()).toBeNull()
      expect(await getPromptsAdmin()).toBeNull()
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "UNAUTHENTICATED",
      })
      expect(await authorizePromptsAdmin()).toEqual({
        ok: false,
        code: "UNAUTHENTICATED",
      })

      await expect(requirePromptsReaderPage()).rejects.toThrow(
        "NEXT_REDIRECT:/sign-in"
      )
      await expect(requirePromptsAdminPage()).rejects.toThrow(
        "NEXT_REDIRECT:/sign-in"
      )
      expect(mocks.redirect).toHaveBeenNthCalledWith(1, "/sign-in")
      expect(mocks.redirect).toHaveBeenNthCalledWith(2, "/sign-in")
      expect(mocks.notFound).not.toHaveBeenCalled()
    })

    it("isolates personal prompt states across users and admins and revokes on module removal", async () => {
      const userA = await createDbUser({
        suffix: "state-a",
        modules: ["resources"],
      })
      const userB = await createDbUser({
        suffix: "state-b",
        modules: ["resources"],
      })
      const admin = await createDbUser({
        suffix: "state-admin",
        role: "admin",
        modules: [],
      })

      const existingSource = await prisma.promptSource.findUnique({
        where: { key: "meigen" },
      })
      const source =
        existingSource ??
        (await prisma.promptSource.create({
          data: {
            key: "meigen",
            name: "Meigen Test Source",
            baseUrl: "https://example.test/meigen",
          },
        }))
      if (!existingSource) {
        createdSourceIds.push(source.id)
      }

      const entry = await prisma.promptEntry.create({
        data: {
          sourceId: source.id,
          sourceIdentity: `${prefix}-item-1`,
          identityKind: "site_id",
          canonicalUrl: `https://example.test/prompts/${prefix}-item-1`,
          slug: `${prefix}-item-1`,
          rawTitle: "Test Prompt",
          displayTitle: "Test Prompt",
          sourceType: "text",
          autoNormalizedType: "text",
          normalizedType: "text",
        },
      })
      createdEntryIds.push(entry.id)

      const stateA = await prisma.promptUserState.create({
        data: {
          userId: userA.id,
          promptId: entry.id,
          isFavorite: true,
          favoritedAt: new Date(),
          note: "User A private note",
          noteUpdatedAt: new Date(),
        },
      })

      const stateB = await prisma.promptUserState.create({
        data: {
          userId: userB.id,
          promptId: entry.id,
          isFavorite: false,
          note: "User B private note",
          noteUpdatedAt: new Date(),
        },
      })

      const viewerA = await resolvePromptsViewerByUserId(prisma, userA.id)
      const viewerB = await resolvePromptsViewerByUserId(prisma, userB.id)
      const adminViewer = await resolvePromptsViewerByUserId(prisma, admin.id)

      expect(viewerA).not.toBeNull()
      expect(viewerB).not.toBeNull()
      expect(adminViewer).not.toBeNull()

      const selfAuthA = authorizePersonalPromptStateAccess(
        viewerA,
        stateA.userId
      )
      expect(selfAuthA).toEqual({ ok: true, userId: userA.id })

      if (selfAuthA.ok) {
        const ownRow = await prisma.promptUserState.findUnique({
          where: {
            userId_promptId: {
              userId: selfAuthA.userId,
              promptId: entry.id,
            },
          },
        })
        expect(ownRow?.note).toBe("User A private note")
        expect(ownRow?.isFavorite).toBe(true)
      }

      // User B and Admin must never access User A's personal state.
      expect(
        authorizePersonalPromptStateAccess(viewerB, stateA.userId)
      ).toEqual({ ok: false, code: "FORBIDDEN" })
      expect(
        authorizePersonalPromptStateAccess(adminViewer, stateA.userId)
      ).toEqual({ ok: false, code: "FORBIDDEN" })
      expect(
        authorizePersonalPromptStateAccess(viewerA, stateB.userId)
      ).toEqual({ ok: false, code: "FORBIDDEN" })

      // Verify actor helpers against resolved DB viewers.
      expect(authorizeViewerForCatalogRead(viewerA).ok).toBe(true)
      expect(authorizeViewerForAdminAction(viewerA)).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      expect(authorizeViewerForAdminAction(adminViewer).ok).toBe(true)

      // Revoking resources from User A blocks viewer resolution, session read, and personal state access.
      await prisma.userModule.deleteMany({
        where: { userId: userA.id, module: PROMPTS_MODULE_SLUG },
      })

      expect(await resolvePromptsViewerByUserId(prisma, userA.id)).toBeNull()
      mocks.getSessionUser.mockResolvedValue(toSessionUser(userA))
      expect(await authorizePromptsRead()).toEqual({
        ok: false,
        code: "FORBIDDEN",
      })
      const viewerAWithoutResources = makeViewer({
        id: userA.id,
        email: userA.email,
        name: userA.name,
        modules: [],
        isAdmin: false,
      })
      expect(
        authorizePersonalPromptStateAccess(
          viewerAWithoutResources,
          stateA.userId
        )
      ).toEqual({ ok: false, code: "FORBIDDEN" })
    })
  }
)
