import "dotenv/config"
import { fileURLToPath } from "node:url"
import path from "node:path"
import {
  AiError,
  chatCompletion,
  extractJson,
  listModels,
  type AiCredentials,
  type ChatMessage,
} from "../src/modules/studio/ai-client"
import { DEFAULT_AI_SETTINGS } from "../src/modules/studio/ai-settings"
import { buildScriptPrompt, SCRIPT_PROMPT_TEMPLATE } from "../src/modules/studio/script-prompt"
import { AiScript } from "../src/modules/studio/script-schema"
import { last4 } from "../src/modules/studio/secret"

export type TestAiKeyArgs = {
  email?: string
  apiKey?: string
  baseUrl?: string
  model?: string
  testScript: boolean
  saveKey: boolean
}

export function parseTestAiArgs(args: string[]): TestAiKeyArgs {
  let email: string | undefined
  let apiKey: string | undefined
  let baseUrl: string | undefined
  let model: string | undefined
  let testScript = false
  let saveKey = false

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === "--email" && i + 1 < args.length) {
      email = args[++i]
    } else if (arg.startsWith("--email=")) {
      email = arg.slice("--email=".length)
    } else if ((arg === "--key" || arg === "--api-key") && i + 1 < args.length) {
      apiKey = args[++i]
    } else if (arg.startsWith("--key=")) {
      apiKey = arg.slice("--key=".length)
    } else if (arg.startsWith("--api-key=")) {
      apiKey = arg.slice("--api-key=".length)
    } else if (arg === "--base-url" && i + 1 < args.length) {
      baseUrl = args[++i]
    } else if (arg.startsWith("--base-url=")) {
      baseUrl = arg.slice("--base-url=".length)
    } else if (arg === "--model" && i + 1 < args.length) {
      model = args[++i]
    } else if (arg.startsWith("--model=")) {
      model = arg.slice("--model=".length)
    } else if (arg === "--script") {
      testScript = true
    } else if (arg === "--save") {
      saveKey = true
    }
  }

  return {
    email: email?.trim(),
    apiKey: apiKey?.trim(),
    baseUrl: baseUrl?.trim(),
    model: model?.trim(),
    testScript,
    saveKey,
  }
}

async function resolveCredentials(parsed: TestAiKeyArgs): Promise<{
  cred: AiCredentials
  source: string
}> {
  const envKey = process.env.STUDIO_AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim()
  const directKey = parsed.apiKey || envKey

  if (parsed.email) {
    const { config } = await import("dotenv")
    config({ quiet: true })
    const { prisma } = await import("../src/server/db")
    const { getAiCredentials } = await import("../src/modules/studio/ai-settings")
    const { encryptSecret } = await import("../src/modules/studio/secret")

    const user = await prisma.user.findUnique({
      where: { email: parsed.email.toLowerCase() },
      select: { id: true, email: true },
    })

    if (!user) {
      throw new Error(`Không tìm thấy người dùng với email: ${parsed.email}`)
    }

    if (parsed.saveKey && directKey) {
      const nextBaseUrl = parsed.baseUrl || DEFAULT_AI_SETTINGS.baseUrl
      const nextModel = parsed.model || DEFAULT_AI_SETTINGS.model
      const encrypted = encryptSecret(directKey)
      const keyLast4 = last4(directKey)
      await prisma.studioAiSettings.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          baseUrl: nextBaseUrl,
          model: nextModel,
          apiKeyEnc: encrypted,
          apiKeyLast4: keyLast4,
        },
        update: {
          baseUrl: nextBaseUrl,
          model: nextModel,
          apiKeyEnc: encrypted,
          apiKeyLast4: keyLast4,
        },
      })
      console.log(`✓ Đã mã hóa và lưu API key (••••${keyLast4}) cho ${user.email}`)
    }

    const dbCred = await getAiCredentials(user.id)
    if (directKey) {
      return {
        cred: {
          baseUrl: parsed.baseUrl || dbCred?.baseUrl || DEFAULT_AI_SETTINGS.baseUrl,
          model: parsed.model || dbCred?.model || DEFAULT_AI_SETTINGS.model,
          apiKey: directKey,
        },
        source: `CLI/Env (kết hợp tài khoản ${user.email})`,
      }
    }

    if (!dbCred) {
      throw new Error(
        `Tài khoản ${user.email} chưa lưu API key trong DB. Hãy nhập trên web /youtube/settings hoặc truyền --key <sk-...> [--save].`
      )
    }

    return {
      cred: {
        baseUrl: parsed.baseUrl || dbCred.baseUrl,
        model: parsed.model || dbCred.model,
        apiKey: dbCred.apiKey,
      },
      source: `Database (tài khoản ${user.email})`,
    }
  }

  if (!directKey) {
    throw new Error(
      "Thiếu thông tin API key. Cách dùng:\n" +
        "  1. Test key đã lưu trong DB của user:\n" +
        "     npm run studio:test-ai -- --email admin@personal-workspace.local [--script]\n" +
        "  2. Test trực tiếp một key:\n" +
        "     npm run studio:test-ai -- --key sk-... [--base-url https://api.shopaikey.com/v1] [--model gpt-5] [--script]\n" +
        "  3. Test và lưu luôn key vào DB cho user:\n" +
        "     npm run studio:test-ai -- --email admin@personal-workspace.local --key sk-... --save"
    )
  }

  return {
    cred: {
      baseUrl: parsed.baseUrl || DEFAULT_AI_SETTINGS.baseUrl,
      model: parsed.model || DEFAULT_AI_SETTINGS.model,
      apiKey: directKey,
    },
    source: parsed.apiKey ? "Tham số --key" : "Biến môi trường",
  }
}

export async function runTestAiKey(argv: string[] = process.argv.slice(2)): Promise<void> {
  const { config } = await import("dotenv")
  config({ quiet: true })

  const parsed = parseTestAiArgs(argv)
  const { cred, source } = await resolveCredentials(parsed)
  const masked = `••••••••••••${last4(cred.apiKey)}`

  console.log("=== KIỂM TRA KẾT NỐI AI STUDIO ===")
  console.log(`- Nguồn cấu hình : ${source}`)
  console.log(`- Base URL       : ${cred.baseUrl}`)
  console.log(`- Model          : ${cred.model}`)
  console.log(`- API Key        : ${masked}`)
  console.log("----------------------------------")

  // Bước 1: Kiểm tra GET /models
  const t0 = Date.now()
  console.log("\n[1] Đang gọi GET /models...")
  const models = await listModels(cred)
  const elapsedModels = Date.now() - t0
  const hasTargetModel = models.includes(cred.model)

  console.log(`✓ Thành công (${elapsedModels} ms) — Tìm thấy ${models.length} model.`)
  if (hasTargetModel) {
    console.log(`✓ Model "${cred.model}" CÓ trong danh sách hỗ trợ của endpoint.`)
  } else {
    const gptModels = models.filter((m) => m.toLowerCase().includes("gpt")).slice(0, 10)
    console.log(
      `! Cảnh báo: Không thấy "${cred.model}" trong danh sách trả về từ /models.` +
        (gptModels.length > 0 ? ` Gợi ý các model GPT có sẵn: ${gptModels.join(", ")}` : "")
    )
  }

  // Bước 2: Kiểm tra POST /chat/completions
  const t1 = Date.now()
  console.log(`\n[2] Đang gọi POST /chat/completions với model "${cred.model}"...`)
  const pingRes = await chatCompletion(cred, [
    {
      role: "system",
      content: 'You are a health check assistant. Reply only with valid JSON: {"ok":true}',
    },
    {
      role: "user",
      content: 'Return {"ok":true}',
    },
  ])
  const elapsedPing = Date.now() - t1
  console.log(`✓ Thành công (${elapsedPing} ms)`)
  console.log(`- Phản hồi : ${pingRes.content.trim().slice(0, 200)}`)
  if (pingRes.usage) {
    console.log(
      `- Token    : prompt=${pingRes.usage.prompt_tokens}, completion=${pingRes.usage.completion_tokens}`
    )
  }

  // Bước 3 (Tùy chọn): Kiểm tra sinh kịch bản AiScript thật
  if (parsed.testScript) {
    const t2 = Date.now()
    console.log("\n[3] Đang thử sinh kịch bản mẫu (AiScript schema)...")
    const messages: ChatMessage[] = [
      {
        role: "user",
        content: buildScriptPrompt({
          content: "Mèo đen con và thỏ nâu con chào buổi sáng trên đồng cỏ xanh.",
          sourceKind: "idea",
          style: "Hoạt hình 3D ấm áp",
          targetSeconds: null,
          aspect: "16:9",
          language: "vi",
          characters: [
            { slug: "fat-black-cat", name: "Mèo đen con", description: "Mèo đen con hoạt hình 3D lông mềm mắt vàng" },
            { slug: "fat-brown-rabbit", name: "Thỏ nâu con", description: "Thỏ nâu con hoạt hình 3D tai dài" },
          ],
          settings: [{ slug: "forest-meadow", name: "Đồng cỏ xanh", description: "Đồng cỏ xanh trong rừng nắng sớm" }],
        }, SCRIPT_PROMPT_TEMPLATE),
      },
    ]
    const scriptRes = await chatCompletion(cred, messages)
    const rawJson = extractJson(scriptRes.content)
    const validated = AiScript.parse(rawJson)
    const elapsedScript = Date.now() - t2
    console.log(
      `✓ Sinh và validate AiScript thành công (${elapsedScript} ms) — Số cảnh: ${validated.scenes.length}`
    )
    console.log(`- Cảnh 1   : ${validated.scenes[0]?.action}`)
  }

  console.log("\n==> KẾT LUẬN: API KEY HOẠT ĐỘNG TỐT!")
}

const isMain =
  Boolean(process.argv[1]) &&
  (fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) ||
    process.argv[1].replace(/\\/g, "/").endsWith("scripts/test-ai-key.ts"))

if (isMain) {
  runTestAiKey()
    .catch((err) => {
      if (err instanceof AiError) {
        console.error(`\n✗ Lỗi AI (${err.code}): ${err.message}`)
      } else {
        console.error(`\n✗ Lỗi: ${err instanceof Error ? err.message : String(err)}`)
      }
      process.exitCode = 1
    })
    .finally(async () => {
      try {
        const { prisma } = await import("../src/server/db")
        await prisma.$disconnect()
      } catch {
        // ignore
      }
    })
}
