import { describe, expect, it, vi } from "vitest"
import {
  AiError,
  buildScriptMessages,
  chatCompletion,
  extractJson,
  listModels,
  type AiCredentials,
  type ChatMessage,
} from "./ai-client"

describe("ai-client", () => {
  describe("extractJson", () => {
    it("trích xuất đúng JSON nằm trong code block ```json ... ```", () => {
      const text = "```json\n{\n  \"scenes\": [\n    {\"action\": \"Cảnh 1\"}\n  ]\n}\n```"
      const res = extractJson(text)
      expect(res).toEqual({
        scenes: [{ action: "Cảnh 1" }],
      })
    })

    it("trích xuất đúng JSON nằm trong code block ``` ... ```", () => {
      const text = "```\n{\n  \"key\": \"value\"\n}\n```"
      const res = extractJson(text)
      expect(res).toEqual({ key: "value" })
    })

    it("trích xuất đúng JSON có văn bản bao quanh 'Đây: {...} xong'", () => {
      const text = "Đây là kết quả của tôi:\n{\"scenes\": []}\nHy vọng bạn hài lòng!"
      const res = extractJson(text)
      expect(res).toEqual({ scenes: [] })
    })

    it("xử lý đúng chuỗi JSON chứa dấu ngoặc nhọn hoặc ký tự escape bên trong chuỗi", () => {
      const text = "Prefix {\"action\": \"Cô gái nói: \\\"{Xin chào}\\\" rồi cười\", \"count\": 2} Postfix"
      const res = extractJson(text)
      expect(res).toEqual({
        action: 'Cô gái nói: "{Xin chào}" rồi cười',
        count: 2,
      })
    })

    it("throw AI_BAD_JSON khi không tìm thấy cặp { ... }", () => {
      expect(() => extractJson("không có")).toThrowError(AiError)
      try {
        extractJson("không có")
      } catch (e) {
        expect((e as AiError).code).toBe("AI_BAD_JSON")
      }
    })

    it("throw AI_BAD_JSON khi chuỗi JSON bên trong bị lỗi cú pháp", () => {
      expect(() => extractJson("{ action: unquoted }")).toThrowError(AiError)
      try {
        extractJson("{ action: unquoted }")
      } catch (e) {
        expect((e as AiError).code).toBe("AI_BAD_JSON")
      }
    })

    it("throw AI_BAD_JSON khi đầu vào không phải là string", () => {
      expect(() => extractJson(null as unknown as string)).toThrowError(AiError)
      expect(() => extractJson(123 as unknown as string)).toThrowError(AiError)
    })
  })

  describe("chatCompletion", () => {
    const cred: AiCredentials = {
      baseUrl: "https://api.shopaikey.com/v1///",
      model: "gpt-5",
      apiKey: "sk-secret-test-key-12345",
    }

    const messages: ChatMessage[] = [
      { role: "system", content: "You are a helpful assistant" },
      { role: "user", content: "Write a script" },
    ]

    it("gộp các chunk SSE thành content và usage", async () => {
      const sse =
        'data: {"choices":[{"delta":{"content":"{\\"sce"}}]}\r\n\r\n' +
        'data: {"choices":[{"delta":{"content":"nes\\":[]}"}}]}\n\n' +
        'data: {"choices":[],"usage":{"prompt_tokens":7,"completion_tokens":3}}\n\n' +
        "data: [DONE]\n\n"
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(sse, { headers: { "content-type": "text/event-stream" } })
      )
      const res = await chatCompletion(cred, messages, mockFetch as unknown as typeof fetch)
      expect(res.content).toBe('{"scenes":[]}')
      expect(res.usage).toEqual({ prompt_tokens: 7, completion_tokens: 3 })
      expect(JSON.parse(mockFetch.mock.calls[0][1].body).stream).toBe(true)
    })

    it("gửi đúng URL, method, headers và body tới endpoint", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: "{\"scenes\": []}",
              },
            },
          ],
          usage: {
            prompt_tokens: 150,
            completion_tokens: 80,
          },
        }),
      })

      const res = await chatCompletion(cred, messages, mockFetch as unknown as typeof fetch)

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe("https://api.shopaikey.com/v1/chat/completions")
      expect(init.method).toBe("POST")
      expect(init.headers).toEqual({
        "Content-Type": "application/json",
        Authorization: "Bearer sk-secret-test-key-12345",
      })
      expect(JSON.parse(init.body)).toEqual({
        model: "gpt-5",
        messages,
        stream: true,
        stream_options: { include_usage: true },
      })

      expect(res).toEqual({
        content: "{\"scenes\": []}",
        usage: {
          prompt_tokens: 150,
          completion_tokens: 80,
        },
      })
    })

    describe("responseFormat", () => {
      const okRes = {
        ok: true,
        json: async () => ({ choices: [{ message: { content: "{}" } }] }),
      }
      const rf = { name: "script", schema: { type: "object" } }

      it("gửi response_format json_schema strict khi có responseFormat", async () => {
        const mockFetch = vi.fn().mockResolvedValue(okRes)
        await chatCompletion(cred, messages, mockFetch as unknown as typeof fetch, {
          responseFormat: rf,
        })
        expect(JSON.parse(mockFetch.mock.calls[0][1].body).response_format).toEqual({
          type: "json_schema",
          json_schema: { name: "script", schema: { type: "object" }, strict: true },
        })
      })

      it("HTTP 400 thì gửi lại đúng một lần với json_object", async () => {
        const mockFetch = vi
          .fn()
          .mockResolvedValueOnce({ ok: false, status: 400 })
          .mockResolvedValueOnce(okRes)
        const res = await chatCompletion(cred, messages, mockFetch as unknown as typeof fetch, {
          responseFormat: rf,
        })
        expect(mockFetch).toHaveBeenCalledTimes(2)
        expect(JSON.parse(mockFetch.mock.calls[1][1].body).response_format).toEqual({
          type: "json_object",
        })
        expect(res.content).toBe("{}")
      })

      it("400 lần hai vẫn ném AI_HTTP_400, không gọi lần ba", async () => {
        const mockFetch = vi.fn().mockResolvedValue({ ok: false, status: 400 })
        await expect(
          chatCompletion(cred, messages, mockFetch as unknown as typeof fetch, {
            responseFormat: rf,
          })
        ).rejects.toMatchObject({ code: "AI_HTTP_400" })
        expect(mockFetch).toHaveBeenCalledTimes(2)
      })

      it("không có responseFormat thì body không có response_format", async () => {
        const mockFetch = vi.fn().mockResolvedValue(okRes)
        await chatCompletion(cred, messages, mockFetch as unknown as typeof fetch)
        expect(JSON.parse(mockFetch.mock.calls[0][1].body)).not.toHaveProperty("response_format")
      })
    })

    it("throw AI_HTTP_401 khi HTTP lỗi và message KHÔNG chứa apiKey hoặc response body", async () => {
      const sensitiveResponseBody = JSON.stringify({
        error: { message: "Invalid API key sk-secret-test-key-12345" },
      })

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => sensitiveResponseBody,
        json: async () => JSON.parse(sensitiveResponseBody),
      })

      let thrown: unknown
      try {
        await chatCompletion(cred, messages, mockFetch as unknown as typeof fetch)
      } catch (err) {
        thrown = err
      }

      expect(thrown).toBeInstanceOf(AiError)
      const aiErr = thrown as AiError
      expect(aiErr.code).toBe("AI_HTTP_401")
      expect(aiErr.message).not.toContain("sk-secret-test-key-12345")
      expect(aiErr.message).not.toContain("Invalid API key")
    })

    it("throw AI_EMPTY_RESPONSE nếu response choices rỗng hoặc content không phải string", async () => {
      const mockFetchEmpty = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: "   " } }],
        }),
      })

      await expect(
        chatCompletion(cred, messages, mockFetchEmpty as unknown as typeof fetch)
      ).rejects.toThrowError(AiError)

      try {
        await chatCompletion(cred, messages, mockFetchEmpty as unknown as typeof fetch)
      } catch (e) {
        expect((e as AiError).code).toBe("AI_EMPTY_RESPONSE")
      }
    })
  })

  describe("listModels", () => {
    const cred: AiCredentials = {
      baseUrl: "https://api.shopaikey.com/v1",
      model: "gpt-5",
      apiKey: "sk-secret-test-key-12345",
    }

    it("gửi GET /models với header Authorization và trả về mảng model id", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [
            { id: "gpt-5" },
            { id: "gpt-4o" },
            { id: "claude-3-5-sonnet" },
          ],
        }),
      })

      const models = await listModels(cred, mockFetch as unknown as typeof fetch)

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe("https://api.shopaikey.com/v1/models")
      expect(init.method).toBe("GET")
      expect(init.headers).toEqual({
        Authorization: "Bearer sk-secret-test-key-12345",
      })
      expect(models).toEqual(["gpt-5", "gpt-4o", "claude-3-5-sonnet"])
    })

    it("throw AI_HTTP_403 khi HTTP lỗi và không rò rỉ apiKey trong message", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
      })

      let thrown: unknown
      try {
        await listModels(cred, mockFetch as unknown as typeof fetch)
      } catch (err) {
        thrown = err
      }

      expect(thrown).toBeInstanceOf(AiError)
      const aiErr = thrown as AiError
      expect(aiErr.code).toBe("AI_HTTP_403")
      expect(aiErr.message).not.toContain("sk-secret-test-key-12345")
    })
  })

  describe("buildScriptMessages", () => {
    it("tạo đúng 2 messages system và user với thông tin video và thư viện", () => {
      const video = {
        idea: "Một ngày làm việc vui vẻ của lập trình viên",
        style: "Hoạt hình 3D",
        aspect: "16:9",
        language: "vi",
      }
      const library = [
        {
          kind: "character",
          slug: "lap-trinh-vien-nam",
          name: "Lập trình viên Nam",
          description: "Nam thanh niên 25 tuổi, đeo kính cận, áo thun đen",
        },
        {
          kind: "setting",
          slug: "van-phong-cong-nghe",
          name: "Văn phòng công nghệ",
          description: "Văn phòng hiện đại với nhiều màn hình máy tính sáng",
        },
      ]

      const messages = buildScriptMessages(video, library)
      expect(messages).toHaveLength(2)
      expect(messages[0].role).toBe("system")
      expect(messages[0].content).toContain("AiScript")
      expect(messages[0].content).toContain("scenes")
      expect(messages[0].content).toContain("tiếng Việt")

      expect(messages[1].role).toBe("user")
      expect(messages[1].content).toContain(video.idea)
      expect(messages[1].content).toContain(video.style)
      expect(messages[1].content).toContain(video.aspect)
      expect(messages[1].content).toContain("lap-trinh-vien-nam")
      expect(messages[1].content).toContain("van-phong-cong-nghe")
    })

    it("sourceKind: 'script' thì chứa hướng dẫn TÁCH thành nhiều cảnh, sourceKind: 'idea' thì không", () => {
      const baseVideo = {
        idea: "Thoại dài cần chia cảnh",
        style: "Điện ảnh",
        aspect: "16:9",
        language: "vi",
      }
      const scriptMsgs = buildScriptMessages(
        { ...baseVideo, sourceKind: "script" },
        []
      )
      expect(scriptMsgs[1].content).toContain("TÁCH thành nhiều cảnh")

      const ideaMsgs = buildScriptMessages(
        { ...baseVideo, sourceKind: "idea" },
        []
      )
      expect(ideaMsgs[1].content).not.toContain("TÁCH thành nhiều cảnh")
    })
  })
})
