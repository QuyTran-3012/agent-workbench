import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(), findFirst: vi.fn(), decrypt: vi.fn(), discover: vi.fn(),
}))
vi.mock("@/server/session", () => ({ requireUser: mocks.requireUser }))
vi.mock("@/server/db", () => ({ prisma: { apiProvider: { findFirst: mocks.findFirst } } }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("./secret", () => ({ decryptSecret: mocks.decrypt, encryptSecret: vi.fn(), last4: vi.fn() }))
vi.mock("./model-discovery", () => ({ discoverModels: mocks.discover }))

import { listApiProviderModelsAction } from "./actions"

beforeEach(() => {
  vi.resetAllMocks()
  mocks.requireUser.mockResolvedValue({ id: "owner" })
})

describe("listApiProviderModelsAction", () => {
  it("requires authentication before querying or sending credentials", async () => {
    mocks.requireUser.mockRejectedValue(new Error("unauthorized"))
    await expect(listApiProviderModelsAction("provider")).rejects.toThrow("unauthorized")
    expect(mocks.findFirst).not.toHaveBeenCalled()
    expect(mocks.discover).not.toHaveBeenCalled()
  })

  it("scopes lookup to the current owner", async () => {
    mocks.findFirst.mockResolvedValue(null)
    expect(await listApiProviderModelsAction("other-provider")).toMatchObject({ ok: false, code: "NOT_FOUND" })
    expect(mocks.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "other-provider", userId: "owner" } }))
    expect(mocks.decrypt).not.toHaveBeenCalled()
  })

  it.each([
    [{ providerType: "youtube", apiKeyEnc: "encrypted" }, "NOT_SUPPORTED"],
    [{ providerType: "deepseek", apiKeyEnc: null }, "MISSING_KEY"],
  ])("rejects unavailable discovery", async (row, code) => {
    mocks.findFirst.mockResolvedValue(row)
    expect(await listApiProviderModelsAction("provider")).toMatchObject({ ok: false, code })
    expect(mocks.discover).not.toHaveBeenCalled()
  })

  it("keeps decrypted credentials on the server", async () => {
    mocks.findFirst.mockResolvedValue({ providerType: "openai_compatible", baseUrl: "https://api.example.com/v1", apiKeyEnc: "encrypted" })
    mocks.decrypt.mockReturnValue("secret")
    mocks.discover.mockResolvedValue({ ok: true, data: ["model-a"] })
    const result = await listApiProviderModelsAction("provider")
    expect(mocks.discover).toHaveBeenCalledWith({ baseUrl: "https://api.example.com/v1", apiKey: "secret" })
    expect(result).toEqual({ ok: true, data: ["model-a"] })
  })
})
