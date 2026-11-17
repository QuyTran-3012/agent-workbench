export type ImageCredentials = { baseUrl: string; model: string; apiKey: string }

export class ImageGenError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.name = "ImageGenError"
    this.code = code
  }
}

/** Kích thước theo họ model: dall-e-3 và gpt-image dùng khổ khác nhau. */
export function imageSize(model: string, aspect: "16:9" | "9:16"): string {
  const wide = aspect === "16:9"
  if (/dall-e-2/i.test(model)) return "1024x1024"
  if (/dall-e-3/i.test(model)) return wide ? "1792x1024" : "1024x1792"
  return wide ? "1536x1024" : "1024x1536"
}

/** OpenAI-compatible POST {baseUrl}/images/generations. Trả về byte ảnh; lỗi không chứa apiKey. */
export async function generateImageBytes(
  cred: ImageCredentials,
  input: { prompt: string; aspect: "16:9" | "9:16" },
  fetchImpl: typeof fetch = fetch
): Promise<Uint8Array> {
  const base = cred.baseUrl.replace(/\/+$/, "")
  let res: Response
  try {
    res = await fetchImpl(`${base}/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cred.apiKey}` },
      body: JSON.stringify({
        model: cred.model,
        prompt: input.prompt,
        n: 1,
        size: imageSize(cred.model, input.aspect),
        // gpt-image-* luôn trả b64 và từ chối tham số này; dall-e cần nó để khỏi nhận URL.
        ...(/dall-e/i.test(cred.model) ? { response_format: "b64_json" } : {}),
      }),
      signal: AbortSignal.timeout(180_000),
    })
  } catch {
    throw new ImageGenError("IMAGE_NETWORK_ERROR")
  }
  if (!res.ok) throw new ImageGenError(`IMAGE_HTTP_${res.status}`)

  const body = (await res.json().catch(() => null)) as { data?: Array<{ b64_json?: unknown; url?: unknown }> } | null
  const item = body?.data?.[0]
  if (typeof item?.b64_json === "string" && item.b64_json) {
    return new Uint8Array(Buffer.from(item.b64_json, "base64"))
  }
  if (typeof item?.url === "string" && /^https:\/\//.test(item.url)) {
    try {
      const img = await fetchImpl(item.url, { signal: AbortSignal.timeout(60_000) })
      if (img.ok) return new Uint8Array(await img.arrayBuffer())
    } catch {
      // rơi xuống lỗi chung bên dưới
    }
  }
  throw new ImageGenError("IMAGE_EMPTY_RESPONSE")
}
