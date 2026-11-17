import { describe, expect, it } from "vitest"
import { generateImageBytes, imageSize } from "./image-client"

const cred = { baseUrl: "https://api.example.com/v1/", model: "gpt-image-1", apiKey: "sk-secret" }
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64")

describe("image-client", () => {
  it("picks size by model family and aspect", () => {
    expect(imageSize("gpt-image-1", "9:16")).toBe("1024x1536")
    expect(imageSize("gpt-image-1", "16:9")).toBe("1536x1024")
    expect(imageSize("dall-e-3", "9:16")).toBe("1024x1792")
  })

  it("posts to /images/generations and decodes b64_json", async () => {
    let seen: { url: string; body: Record<string, unknown> } | null = null
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, body: JSON.parse(String(init.body)) }
      return new Response(JSON.stringify({ data: [{ b64_json: png }] }))
    }) as unknown as typeof fetch
    const bytes = await generateImageBytes(cred, { prompt: "p", aspect: "9:16" }, f)
    expect(Array.from(bytes)).toEqual([0x89, 0x50, 0x4e, 0x47])
    expect(seen!.url).toBe("https://api.example.com/v1/images/generations")
    expect(seen!.body.response_format).toBeUndefined()
  })

  it("maps HTTP errors to a code without the key", async () => {
    const f = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch
    await expect(generateImageBytes(cred, { prompt: "p", aspect: "9:16" }, f)).rejects.toMatchObject({
      code: "IMAGE_HTTP_401",
    })
  })

  it("fails on an empty response", async () => {
    const f = (async () => new Response(JSON.stringify({ data: [] }))) as unknown as typeof fetch
    await expect(generateImageBytes(cred, { prompt: "p", aspect: "9:16" }, f)).rejects.toMatchObject({
      code: "IMAGE_EMPTY_RESPONSE",
    })
  })
})
