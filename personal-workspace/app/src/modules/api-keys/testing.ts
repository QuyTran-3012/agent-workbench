import type { ProviderCredentials, ProviderType, TestConnectionResult } from "./registry"
import { safeOutboundFetch } from "./validation"

/**
 * Adapter kiểm tra kết nối YouTube Data API v3.
 * Chỉ gọi endpoint Google chính thức, chống SSRF và không tự follow redirect.
 */
export async function testYouTubeConnection(
  credentials: ProviderCredentials
): Promise<TestConnectionResult> {
  const { apiKey } = credentials
  if (!apiKey || apiKey.trim() === "") {
    return { ok: false, message: "Thiếu API key để kiểm tra kết nối." }
  }

  // Khóa cố định endpoint chính thức của Google, không dùng baseUrl từ bên ngoài
  const endpoint = `https://www.googleapis.com/youtube/v3/videoCategories?part=snippet&regionCode=US&key=${encodeURIComponent(
    apiKey.trim()
  )}`

  try {
    const response = await safeOutboundFetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      timeoutMs: 10000,
    })

    if (response.ok) {
      return {
        ok: true,
        message: "Kết nối thành công! YouTube Data API v3 đang hoạt động bình thường.",
      }
    }

    let detail = ""
    try {
      const body = (await response.json()) as {
        error?: { message?: string; errors?: Array<{ reason?: string }> }
      }
      if (body?.error?.message) {
        detail = body.error.message
      }
    } catch {
      // Bỏ qua nếu response không phải JSON
    }

    if (response.status === 400) {
      return {
        ok: false,
        message: detail || "API key không hợp lệ hoặc định dạng khóa bị sai.",
      }
    }

    if (response.status === 403) {
      return {
        ok: false,
        message:
          detail ||
          "Bị từ chối truy cập (403): Chưa kích hoạt YouTube Data API v3 trên Google Cloud hoặc đã vượt hạn ngạch (quota).",
      }
    }

    return {
      ok: false,
      message:
        detail ||
        `Máy chủ YouTube Data API phản hồi lỗi với mã HTTP ${response.status}.`,
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        ok: false,
        message: "Hết thời gian chờ kết nối (timeout sau 10 giây).",
      }
    }
    const msg = error instanceof Error ? error.message : "Lỗi kết nối"
    return {
      ok: false,
      message: `Không thể kết nối đến máy chủ YouTube Data API: ${msg}`,
    }
  }
}

/**
 * Adapter kiểm tra kết nối DeepSeek API qua endpoint /models an toàn.
 */
export async function testDeepSeekConnection(
  credentials: ProviderCredentials
): Promise<TestConnectionResult> {
  const { apiKey, baseUrl } = credentials
  if (!apiKey || apiKey.trim() === "") {
    return { ok: false, message: "Thiếu API key để kiểm tra kết nối." }
  }

  const cleanBase = (baseUrl || "https://api.deepseek.com").replace(/\/+$/, "")
  const endpoint = cleanBase.endsWith("/v1")
    ? `${cleanBase}/models`
    : `${cleanBase}/v1/models`

  try {
    const response = await safeOutboundFetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      timeoutMs: 10000,
    })

    if (response.ok) {
      return {
        ok: true,
        message: "Kết nối thành công! DeepSeek API đang hoạt động bình thường.",
      }
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        message: "API key DeepSeek không hợp lệ hoặc đã hết hạn (HTTP " + response.status + ").",
      }
    }

    if (response.status === 429) {
      return {
        ok: false,
        message: "Vượt quá giới hạn gọi DeepSeek API (rate limit / quota).",
      }
    }

    return {
      ok: false,
      message: `DeepSeek API phản hồi lỗi với mã trạng thái HTTP ${response.status}.`,
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        ok: false,
        message: "Hết thời gian chờ kết nối (timeout sau 10 giây).",
      }
    }
    const msg = error instanceof Error ? error.message : "Lỗi kết nối"
    return {
      ok: false,
      message: `Không thể kết nối đến máy chủ DeepSeek API: ${msg}`,
    }
  }
}

/**
 * Adapter kiểm tra kết nối OpenAI-compatible API qua endpoint /models an toàn.
 */
export async function testOpenAiCompatibleConnection(
  credentials: ProviderCredentials
): Promise<TestConnectionResult> {
  const { apiKey, baseUrl } = credentials
  if (!apiKey || apiKey.trim() === "") {
    return { ok: false, message: "Thiếu API key để kiểm tra kết nối." }
  }

  const cleanBase = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "")
  const endpoint = `${cleanBase}/models`

  try {
    const response = await safeOutboundFetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      timeoutMs: 10000,
    })

    if (response.ok) {
      return {
        ok: true,
        message: "Kết nối thành công! Endpoint tương thích OpenAI phản hồi bình thường.",
      }
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        message: "API key không hợp lệ hoặc bị từ chối truy cập (HTTP " + response.status + ").",
      }
    }

    if (response.status === 429) {
      return {
        ok: false,
        message: "Vượt quá giới hạn tần suất yêu cầu (rate limit).",
      }
    }

    return {
      ok: false,
      message: `Máy chủ phản hồi mã lỗi HTTP ${response.status}.`,
    }
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      return {
        ok: false,
        message: "Hết thời gian chờ kết nối (timeout sau 10 giây).",
      }
    }
    const msg = error instanceof Error ? error.message : "Lỗi kết nối"
    return {
      ok: false,
      message: `Không thể kết nối đến máy chủ: ${msg}`,
    }
  }
}

export async function testProviderConnection(
  type: ProviderType,
  credentials: ProviderCredentials
): Promise<TestConnectionResult> {
  switch (type) {
    case "youtube":
      return testYouTubeConnection(credentials)
    case "deepseek":
      return testDeepSeekConnection(credentials)
    case "openai_compatible":
      return testOpenAiCompatibleConnection(credentials)
    default:
      return {
        ok: false,
        message: "Loại nhà cung cấp này không hỗ trợ kiểm tra kết nối tự động.",
      }
  }
}
