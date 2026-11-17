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

/**
 * Xây dựng prompt system và user gửi cho mô hình AI để sinh kịch bản.
 */
export function buildScriptMessages(
  video: {
    idea: string
    style: string
    aspect: string
    language: string
    characterIds?: string[]
    settingIds?: string[]
    targetSeconds?: number | null
    sourceKind?: string
  },
  library: Array<{ id?: string; kind: string; slug: string; name: string; description: string }>
): ChatMessage[] {
  const characters = library.filter((item) => item.kind === "character")
  const settings = library.filter((item) => item.kind === "setting")

  const selectedChars = characters.filter(
    (c) =>
      video.characterIds?.includes(c.id ?? "") ||
      video.characterIds?.includes(c.slug)
  )
  const selectedSettings = settings.filter(
    (s) =>
      video.settingIds?.includes(s.id ?? "") ||
      video.settingIds?.includes(s.slug)
  )

  const charListText =
    characters.length > 0
      ? characters
          .map(
            (c) =>
              `- slug: "${c.slug}" | Tên: ${c.name} | Mô tả: ${c.description}${
                selectedChars.some((sc) => sc.slug === c.slug)
                  ? " [★ NHÂN VẬT CHÍNH CỦA VIDEO]"
                  : ""
              }`
          )
          .join("\n")
      : "(Chưa có nhân vật nào trong thư viện)"

  const settingListText =
    settings.length > 0
      ? settings
          .map(
            (s) =>
              `- slug: "${s.slug}" | Tên: ${s.name} | Mô tả: ${s.description}${
                selectedSettings.some((ss) => ss.slug === s.slug)
                  ? " [★ BỐI CẢNH CHÍNH CỦA VIDEO]"
                  : ""
              }`
          )
          .join("\n")
      : "(Chưa có bối cảnh nào trong thư viện)"

  const systemContent = `Bạn là biên kịch video AI chuyên nghiệp. Nhiệm vụ của bạn là phân tích ý tưởng video và tạo ra danh sách các phân cảnh (scenes) theo cấu trúc schema AiScript.

YÊU CẦU BẮT BUỘC:
1. CHỈ TRẢ VỀ DUY NHẤT MỘT JSON OBJECT HỢP LỆ, KHÔNG KÈM BẤT KỲ VĂN BẢN HAY GIẢI THÍCH NÀO NGOÀI JSON. Cấu trúc JSON:
{
  "scenes": [
    {
      "action": "Mô tả hành động sinh động bằng tiếng Việt...",
      "characters": ["slug-nhan-vat-1"],
      "setting": "slug-boi-canh" | null,
      "duration": 10,
      "dialogue": [
        {
          "speaker": "Tên nhân vật",
          "text": "Câu thoại...",
          "start": 0,
          "end": 3.5
        }
      ]
    }
  ]
}

2. VỀ NHÂN VẬT VÀ BỐI CẢNH:
- Trong mảng "characters": CHỈ sử dụng các "slug" nhân vật có trong danh sách được cung cấp. Nếu nhân vật không có trong thư viện, không tự ý bịa slug lạ.
- Trong trường "setting": CHỈ sử dụng "slug" bối cảnh có trong danh sách. Nếu không có bối cảnh phù hợp thì đặt là null.

3. VỀ PHÂN CẢNH VÀ THỜI LƯỢNG:
- Mỗi cảnh là một clip video; trường "duration" chỉ được là 5, 10 hoặc 15 (giây). Từ 1 đến 120 cảnh.
- Trường "action" LUÔN LUÔN viết bằng tiếng Việt, miêu tả hành động rõ ràng, trực quan, sinh động như chỉ dẫn đạo diễn phim.

4. VỀ LỜI THOẠI (DIALOGUE):
- Mỗi cảnh có từ 0 đến 2 câu thoại ngắn. Mỗi câu thoại tối đa 200 ký tự.
- Ngôn ngữ câu thoại phải theo đúng ngôn ngữ của video (${
    video.language === "en" ? "Tiếng Anh (en)" : "Tiếng Việt (vi)"
  }).
- Mốc giây start và end: 0 <= start < end <= duration của cảnh đó, tối đa 1 chữ số thập phân (ví dụ: 0, 1.5, 3.2).
- Các câu thoại trong cùng một cảnh tuyệt đối KHÔNG được chồng chéo mốc thời gian (câu sau start >= câu trước end).`

  let castEmphasis = ""
  if (selectedChars.length > 0) {
    castEmphasis += `\nNHÂN VẬT CHÍNH ĐÃ CHỌN CHO VIDEO (ƯU TIÊN XUYÊN SUỐT CÁC CẢNH ĐỂ ĐẢM BẢO NHẤT QUÁN):\n${selectedChars
      .map((c) => `- slug: "${c.slug}" (${c.name}): ${c.description}`)
      .join("\n")}\n`
  }
  if (selectedSettings.length > 0) {
    castEmphasis += `\nBỐI CẢNH CHÍNH ĐÃ CHỌN CHO VIDEO (ƯU TIÊN DÙNG):\n${selectedSettings
      .map((s) => `- slug: "${s.slug}" (${s.name}): ${s.description}`)
      .join("\n")}\n`
  }

  const isScript = video.sourceKind === "script"
  const target = video.targetSeconds
  const targetLine = target
    ? `\n- Tổng thời lượng mong muốn: ${target} giây. Chọn số cảnh và duration (5/10/15) sao cho tổng duration các cảnh xấp xỉ ${target} giây (lệch tối đa 5 giây).`
    : ""
  const sourceBlock = isScript
    ? `- Kịch bản chi tiết của người dùng (chuyển thành JSON, GIỮ NGUYÊN nội dung, thứ tự và lời thoại; chỉ chia cảnh, gán nhân vật/bối cảnh và tính mốc giây. Nếu một đoạn có hơn 2 câu thoại hoặc câu quá dài, TÁCH thành nhiều cảnh liên tiếp (vẫn giữ nguyên chữ), không gộp, không cắt bớt):\n"""\n${video.idea}\n"""`
    : `- Ý tưởng: ${video.idea}`

  const userContent = `THÔNG TIN VIDEO:
${sourceBlock}${targetLine}
- Phong cách chung: ${video.style || "Tự nhiên, điện ảnh"}
- Tỷ lệ khung hình: ${video.aspect}
- Ngôn ngữ thoại: ${video.language === "en" ? "Tiếng Anh (en)" : "Tiếng Việt (vi)"}${castEmphasis}

DANH SÁCH NHÂN VẬT TRONG THƯ VIỆN (CHỈ DÙNG SLUG DƯỚI ĐÂY):
${charListText}

DANH SÁCH BỐI CẢNH TRONG THƯ VIỆN (CHỈ DÙNG SLUG DƯỚI ĐÂY, HOẶC NULL NẾU KHÔNG CÓ):
${settingListText}

${
    isScript
      ? "Hãy chuyển kịch bản trên thành"
      : "Hãy viết kịch bản chi tiết và xuất ra"
  } duy nhất một khối JSON hợp lệ theo định dạng đã quy định.`

  return [
    { role: "system", content: systemContent },
    { role: "user", content: userContent },
  ]
}
