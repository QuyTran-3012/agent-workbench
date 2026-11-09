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
export async function chatCompletion(
  cred: AiCredentials,
  messages: ChatMessage[],
  fetchImpl: typeof fetch = fetch
): Promise<{
  content: string
  usage?: { prompt_tokens: number; completion_tokens: number }
}> {
  const endpoint = `${cred.baseUrl.replace(/\/+$/, "")}/chat/completions`

  let res: Response
  try {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cred.apiKey}`,
      },
      body: JSON.stringify({
        model: cred.model,
        messages,
      }),
      signal: AbortSignal.timeout(120_000),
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
  video: { idea: string; style: string; aspect: string; language: string },
  library: Array<{ kind: string; slug: string; name: string; description: string }>
): ChatMessage[] {
  const characters = library.filter((item) => item.kind === "character")
  const settings = library.filter((item) => item.kind === "setting")

  const charListText =
    characters.length > 0
      ? characters
          .map(
            (c) =>
              `- slug: "${c.slug}" | Tên: ${c.name} | Mô tả: ${c.description}`
          )
          .join("\n")
      : "(Chưa có nhân vật nào trong thư viện)"

  const settingListText =
    settings.length > 0
      ? settings
          .map(
            (s) =>
              `- slug: "${s.slug}" | Tên: ${s.name} | Mô tả: ${s.description}`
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
- Mỗi cảnh tương ứng một clip video dài đúng 10 giây (từ 1 đến 30 cảnh).
- Trường "action" LUÔN LUÔN viết bằng tiếng Việt, miêu tả hành động rõ ràng, trực quan, sinh động như chỉ dẫn đạo diễn phim.

4. VỀ LỜI THOẠI (DIALOGUE):
- Mỗi cảnh có từ 0 đến 2 câu thoại ngắn.
- Ngôn ngữ câu thoại phải theo đúng ngôn ngữ của video (${
    video.language === "en" ? "Tiếng Anh (en)" : "Tiếng Việt (vi)"
  }).
- Mốc giây start và end: 0 <= start < end <= 10, tối đa 1 chữ số thập phân (ví dụ: 0, 1.5, 3.2).
- Các câu thoại trong cùng một cảnh tuyệt đối KHÔNG được chồng chéo mốc thời gian (câu sau start >= câu trước end).`

  const userContent = `THÔNG TIN VIDEO:
- Ý tưởng: ${video.idea}
- Phong cách chung: ${video.style || "Tự nhiên, điện ảnh"}
- Tỷ lệ khung hình: ${video.aspect}
- Ngôn ngữ thoại: ${video.language === "en" ? "Tiếng Anh (en)" : "Tiếng Việt (vi)"}

DANH SÁCH NHÂN VẬT TRONG THƯ VIỆN (CHỈ DÙNG SLUG DƯỚI ĐÂY):
${charListText}

DANH SÁCH BỐI CẢNH TRONG THƯ VIỆN (CHỈ DÙNG SLUG DƯỚI ĐÂY, HOẶC NULL NẾU KHÔNG CÓ):
${settingListText}

Hãy viết kịch bản chi tiết và xuất ra duy nhất một khối JSON hợp lệ theo định dạng đã quy định.`

  return [
    { role: "system", content: systemContent },
    { role: "user", content: userContent },
  ]
}
