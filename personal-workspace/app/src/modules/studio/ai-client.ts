export type ChatMessage = {
  role: "system" | "user" | "assistant"
  content: string
}

export type AiCredentials = {
  baseUrl: string
  model: string
  apiKey: string
}

export class AiError extends Error {
  code: string

  constructor(code: string, message?: string) {
    super(message ?? code)
    this.name = "AiError"
    this.code = code
  }
}

/**
 * Trích xuất JSON object từ văn bản phản hồi của AI.
 * Xử lý được các trường hợp bọc trong ```json ... ```, văn bản trước/sau,
 * và dấu ngoặc nhọn nằm bên trong chuỗi chuỗi ký tự.
 */
export function extractJson(text: string): unknown {
  if (typeof text !== "string") {
    throw new AiError("AI_BAD_JSON")
  }

  let cleaned = text.trim()
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim()
  }

  // Quét tìm các khối ngoặc nhọn cân bằng { ... }
  let searchPos = 0
  while (searchPos < cleaned.length) {
    const firstBrace = cleaned.indexOf("{", searchPos)
    if (firstBrace === -1) {
      break
    }

    let depth = 0
    let inString = false
    let escape = false
    let endBrace = -1

    for (let i = firstBrace; i < cleaned.length; i++) {
      const char = cleaned[i]

      if (inString) {
        if (escape) {
          escape = false
        } else if (char === "\\") {
          escape = true
        } else if (char === '"') {
          inString = false
        }
        continue
      }

      if (char === '"') {
        inString = true
        continue
      }

      if (char === "{") {
        depth++
      } else if (char === "}") {
        depth--
        if (depth === 0) {
          endBrace = i
          break
        }
      }
    }

    if (endBrace !== -1 && depth === 0) {
      const candidate = cleaned.slice(firstBrace, endBrace + 1)
      try {
        return JSON.parse(candidate)
      } catch {
        // Cú pháp không hợp lệ, tiếp tục tìm từ vị trí sau firstBrace
        searchPos = firstBrace + 1
        continue
      }
    }

    searchPos = firstBrace + 1
  }

  throw new AiError("AI_BAD_JSON")
}

/**
 * Gọi chat completions tới endpoint tương thích OpenAI.
 * Không bao giờ để lộ apiKey trong thông điệp lỗi hay response body.
 */
export type ChatCompletionOptions = {
  responseFormat?: { name: string; schema: Record<string, unknown> }
}

const CHAT_TIMEOUT_MS = 300_000

/** Đọc luồng SSE của chat completions và gộp về dạng phản hồi không stream. */
async function readSseCompletion(res: Response): Promise<unknown> {
  if (!res.body) throw new AiError("AI_EMPTY_RESPONSE")
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ""
  let content = ""
  let usage: unknown
  const handle = (line: string) => {
    if (!line.startsWith("data:")) return
    const payload = line.slice(5).trim()
    if (!payload || payload === "[DONE]") return
    try {
      const chunk = JSON.parse(payload) as {
        choices?: Array<{ delta?: { content?: unknown } }>
        usage?: unknown
      }
      const piece = chunk.choices?.[0]?.delta?.content
      if (typeof piece === "string") content += piece
      if (chunk.usage) usage = chunk.usage
    } catch {
      // dòng keep-alive hoặc chunk hỏng: bỏ qua
    }
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += value
    const lines = buf.split("\n")
    buf = lines.pop() ?? ""
    lines.forEach(handle)
  }
  handle(buf)
  return { choices: [{ message: { content } }], usage }
}

export async function chatCompletion(
  cred: AiCredentials,
  messages: ChatMessage[],
  fetchImpl: typeof fetch = fetch,
  options?: ChatCompletionOptions
): Promise<{
  content: string
  usage?: { prompt_tokens: number; completion_tokens: number }
}> {
  const endpoint = `${cred.baseUrl.replace(/\/+$/, "")}/chat/completions`

  const send = async (responseFormat?: Record<string, unknown>): Promise<Response> => {
    try {
      return await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cred.apiKey}`,
        },
        body: JSON.stringify({
          model: cred.model,
          messages,
          stream: true,
          stream_options: { include_usage: true },
          ...(responseFormat ? { response_format: responseFormat } : {}),
        }),
        // Hạn chót cho cả lúc chờ phản hồi lẫn lúc đọc hết luồng.
        signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
      })
    } catch (err) {
      if (err instanceof AiError) {
        throw err
      }
      const rawMsg = err instanceof Error ? err.message : String(err)
      const sanitized = cred.apiKey ? rawMsg.split(cred.apiKey).join("***") : rawMsg
      throw new AiError("AI_NETWORK_ERROR", sanitized)
    }
  }

  const rf = options?.responseFormat
  let res = await send(
    rf
      ? { type: "json_schema", json_schema: { name: rf.name, schema: rf.schema, strict: true } }
      : undefined
  )
  // Provider không hỗ trợ json_schema (vd. DeepSeek) trả 400: thử đúng một lần với json_object.
  if (rf && res.status === 400) {
    res = await send({ type: "json_object" })
  }

  if (!res.ok) {
    throw new AiError(`AI_HTTP_${res.status}`)
  }

  let data: unknown
  try {
    data = res.headers?.get?.("content-type")?.includes("text/event-stream")
      ? await readSseCompletion(res)
      : await res.json()
  } catch (err) {
    if (err instanceof AiError) throw err
    const rawMsg = err instanceof Error ? err.message : String(err)
    // Luồng bị ngắt giữa chừng (timeout/hủy) là lỗi mạng; thân rỗng/sai định dạng là phản hồi rỗng.
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError" || err.name === "TypeError")) {
      const sanitized = cred.apiKey ? rawMsg.split(cred.apiKey).join("***") : rawMsg
      throw new AiError("AI_NETWORK_ERROR", sanitized)
    }
    throw new AiError("AI_EMPTY_RESPONSE")
  }

  const choices = (
    data as { choices?: Array<{ message?: { content?: unknown } }> }
  )?.choices
  const content = choices?.[0]?.message?.content
  if (typeof content !== "string" || !content.trim()) {
    throw new AiError("AI_EMPTY_RESPONSE")
  }

  const usageRaw = (
    data as {
      usage?: { prompt_tokens?: unknown; completion_tokens?: unknown }
    }
  )?.usage
  const usage =
    typeof usageRaw?.prompt_tokens === "number" &&
    typeof usageRaw?.completion_tokens === "number"
      ? {
          prompt_tokens: usageRaw.prompt_tokens,
          completion_tokens: usageRaw.completion_tokens,
        }
      : undefined

  return {
    content,
    ...(usage ? { usage } : {}),
  }
}

/**
 * Lấy danh sách ID các model từ GET /models.
 */
export async function listModels(
  cred: AiCredentials,
  fetchImpl: typeof fetch = fetch
): Promise<string[]> {
  const endpoint = `${cred.baseUrl.replace(/\/+$/, "")}/models`

  let res: Response
  try {
    res = await fetchImpl(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${cred.apiKey}`,
      },
      signal: AbortSignal.timeout(30_000),
    })
  } catch (err) {
    if (err instanceof AiError) {
      throw err
    }
    const rawMsg = err instanceof Error ? err.message : String(err)
    const sanitized = cred.apiKey ? rawMsg.split(cred.apiKey).join("***") : rawMsg
    throw new AiError("AI_NETWORK_ERROR", sanitized)
  }

  if (!res.ok) {
    throw new AiError(`AI_HTTP_${res.status}`)
  }

  let data: unknown
  try {
    data = await res.json()
  } catch {
    return []
  }

  const modelData = (data as { data?: Array<{ id?: unknown }> })?.data
  if (!modelData || !Array.isArray(modelData)) {
    return []
  }

  return modelData
    .map((m) => m?.id)
    .filter((id: unknown): id is string => typeof id === "string")
}
