import type { ProviderCredentials } from "./registry"
import type { ActionResult } from "./types"
import { safeOutboundFetch, validateAndNormalizeBaseUrl } from "./validation"

export async function discoverModels(
  credentials: ProviderCredentials
): Promise<ActionResult<string[]>> {
  const base = validateAndNormalizeBaseUrl(credentials.baseUrl)
  if (!base.ok || !base.url) {
    return { ok: false, code: "INVALID_BASE_URL", message: "Base URL không hợp lệ." }
  }
  const url = new URL(base.url)
  if (url.search || url.hash) {
    return { ok: false, code: "INVALID_BASE_URL", message: "Base URL không được chứa query hoặc fragment." }
  }
  url.pathname = `${url.pathname.replace(/\/+$/, "") || "/v1"}/models`
  try {
    const response = await safeOutboundFetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json", Authorization: `Bearer ${credentials.apiKey}` },
      cache: "no-store",
      timeoutMs: 10000,
    })
    if (!response.ok) {
      return { ok: false, code: "DISCOVERY_FAILED", message: `Không thể lấy danh sách model (HTTP ${response.status}). Kiểm tra URL, API key và hạn mức.` }
    }
    const body: unknown = await response.json()
    if (!body || typeof body !== "object" || !("data" in body) || !Array.isArray(body.data)) {
      return { ok: false, code: "INVALID_RESPONSE", message: "API không trả danh sách model theo định dạng OpenAI (data[].id)." }
    }
    const models = new Set<string>()
    for (const item of body.data) {
      if (item && typeof item === "object" && typeof item.id === "string") {
        const id = item.id.trim()
        if (id && id.length <= 120) models.add(id)
      }
    }
    return { ok: true, data: [...models].sort() }
  } catch {
    // Không trả raw error/body: nhà cung cấp có thể lặp lại key trong lỗi.
    return { ok: false, code: "DISCOVERY_FAILED", message: "Không thể lấy danh sách model. Kiểm tra kết nối và thử lại." }
  }
}
