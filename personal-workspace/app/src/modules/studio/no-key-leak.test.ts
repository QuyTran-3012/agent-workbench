import { randomBytes } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getStudioUser: vi.fn(),
  revalidatePath: vi.fn(),
  findUniqueAiSettings: vi.fn(),
  upsertAiSettings: vi.fn(),
  findFirstApiProvider: vi.fn(),
  findManyApiProvider: vi.fn(),
}))

vi.mock("@/modules/studio/access", () => ({
  getStudioUser: mocks.getStudioUser,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("@/server/db", () => {
  const db = {
    studioAiSettings: {
      findUnique: mocks.findUniqueAiSettings,
      upsert: mocks.upsertAiSettings,
    },
    apiProvider: {
      findFirst: mocks.findFirstApiProvider,
      findMany: mocks.findManyApiProvider,
    },
    $transaction: vi.fn(async (arg) => {
      if (typeof arg === "function") return arg(db)
      return Promise.all(arg)
    }),
  }
  return { prisma: db }
})

import { getAiSettingsView } from "@/modules/studio/ai-settings"
import { saveAiSettings } from "@/modules/studio/ai-settings-actions"

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)))
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(full)
    }
  }
  return files
}

describe("Studio API key leak prevention", () => {
  const testSecretKey = randomBytes(32).toString("base64")

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.STUDIO_SECRET_KEY = testSecretKey
    mocks.getStudioUser.mockResolvedValue({
      id: "user-1",
      email: "user1@example.test",
      name: "User 1",
      role: "user",
      banned: false,
      image: null,
    })
    mocks.findFirstApiProvider.mockResolvedValue(null)
    mocks.findManyApiProvider.mockResolvedValue([])
  })

  it("ensures no file in src/app/** or src/components/** imports getAiCredentials or decryptSecret", async () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url))
    const srcDir = path.resolve(currentDir, "../..")
    const appDir = path.join(srcDir, "app")
    const componentsDir = path.join(srcDir, "components")

    const files = [
      ...(await collectFiles(appDir)),
      ...(await collectFiles(componentsDir)),
    ]

    expect(files.length).toBeGreaterThan(0)

    const violations: string[] = []
    for (const file of files) {
      const content = await fs.readFile(file, "utf-8")
      // Match any import or reference to getAiCredentials or decryptSecret
      if (
        /\bgetAiCredentials\b/.test(content) ||
        /\bdecryptSecret\b/.test(content)
      ) {
        violations.push(path.relative(srcDir, file))
      }
    }

    expect(violations).toEqual([])
  })

  it("ensures getAiSettingsView never exposes apiKeyEnc or apiKey", async () => {
    mocks.findUniqueAiSettings.mockResolvedValue({
      userId: "user-1",
      defaultLanguage: "vi",
      clipTimeoutSec: 180,
      museBrowserHidden: true,
      updatedAt: new Date(),
    })
    mocks.findFirstApiProvider.mockResolvedValue({
      id: "prov-1",
      userId: "user-1",
      type: "openai_compatible",
      name: "Default AI",
      baseUrl: "https://api.openai.com/v1",
      defaultModel: "gpt-4o",
      apiKeyEnc: "v1:secret-iv:secret-tag:secret-cipher",
      apiKeyLast4: "9999",
      isDefaultAi: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    const view = await getAiSettingsView("user-1")
    expect(view).toEqual({
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o",
      keyLast4: null,
      hasApiKey: true,
      defaultLanguage: "vi",
      clipTimeoutSec: 180,
      museBrowserHidden: true,
      selectedProviderId: "prov-1",
      selectedModelId: null,
      imageProviderId: null,
      imageModelId: null,
      activeProvider: {
        id: "prov-1",
        name: "Default AI",
        providerType: "custom",
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o",
        status: "configured",
      },
      activeModel: null,
    })
    expect("apiKeyEnc" in (view as Record<string, unknown>)).toBe(false)
    expect("apiKey" in (view as Record<string, unknown>)).toBe(false)
    expect(JSON.stringify(view)).not.toContain("v1:secret-iv")
  })

  it("ensures saveAiSettings returns strictly { ok: true } with no key fields", async () => {
    mocks.upsertAiSettings.mockResolvedValue({
      userId: "user-1",
      apiKeyEnc: "v1:encrypted",
      apiKeyLast4: "9876",
    })

    const result = await saveAiSettings({
      baseUrl: "https://api.shopaikey.com/v1",
      model: "gpt-5",
      apiKey: "sk-sensitive-plain-key-9876",
      defaultLanguage: "vi",
      clipTimeoutSec: 180,
    })

    expect(result).toEqual({ ok: true })
    expect(Object.keys(result)).toEqual(["ok"])
    expect(JSON.stringify(result)).not.toContain("sk-sensitive-plain-key-9876")
    expect(JSON.stringify(result)).not.toContain("9876")
  })
})
