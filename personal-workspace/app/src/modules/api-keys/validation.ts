import dns from "node:dns/promises"
import type { ProviderType } from "./registry"

const GOOGLE_YOUTUBE_BASE_URL = "https://www.googleapis.com/youtube/v3"

// Danh sách domain/host nội bộ bị chặn
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "::",
  "[::1]",
  "[::]",
  "metadata",
  "metadata.google.internal",
  "instance-data",
])

const BLOCKED_DOMAIN_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".lan",
  ".localdomain",
  ".home.arpa",
]

/**
 * Kiểm tra xem một địa chỉ IP (IPv4 hoặc IPv6) có nằm trong dải IP riêng tư (private),
 * loopback, link-local, hoặc metadata của cloud hay không.
 */
function isPrivateOrRestrictedIp(hostname: string): boolean {
  // Loại bỏ dấu ngoặc vuông IPv6 nếu có: [::1] -> ::1
  let host = hostname.toLowerCase()
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1)
  }

  // Chặn localhost / 0.0.0.0
  if (host === "localhost" || host === "0.0.0.0" || host === "::" || host === "::1") {
    return true
  }

  // Chặn biểu diễn số nguyên / thập lục phân / bát phân lừa đảo (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^0x[0-9a-f]+$/i.test(host) || /^\d+$/.test(host)) {
    return true
  }

  // Kiểm tra IPv4 dạng 4 octets
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4Match) {
    const octets = [
      Number.parseInt(ipv4Match[1], 10),
      Number.parseInt(ipv4Match[2], 10),
      Number.parseInt(ipv4Match[3], 10),
      Number.parseInt(ipv4Match[4], 10),
    ]

    // Nếu bất kỳ octet nào > 255 -> IP không hợp lệ
    if (octets.some((o) => o > 255)) {
      return true
    }

    const [b0, b1] = octets

    // 0.0.0.0/8 (Current network)
    if (b0 === 0) return true
    // 10.0.0.0/8 (Private network)
    if (b0 === 10) return true
    // 127.0.0.0/8 (Loopback)
    if (b0 === 127) return true
    // 169.254.0.0/16 (Link-local & AWS/GCP/Azure Metadata 169.254.169.254)
    if (b0 === 169 && b1 === 254) return true
    // 172.16.0.0/12 (Private network: 172.16.x.x - 172.31.x.x)
    if (b0 === 172 && b1 >= 16 && b1 <= 31) return true
    // 192.168.0.0/16 (Private network)
    if (b0 === 192 && b1 === 168) return true
    // 100.64.0.0/10 (Shared address space / Carrier-grade NAT)
    if (b0 === 100 && b1 >= 64 && b1 <= 127) return true
    // 192.0.0.0/24 (IETF Protocol Assignments)
    if (b0 === 192 && b1 === 0 && octets[2] === 0) return true
    // 192.0.2.0/24 (TEST-NET-1)
    if (b0 === 192 && b1 === 0 && octets[2] === 2) return true
    // 198.51.100.0/24 (TEST-NET-2)
    if (b0 === 198 && b1 === 51 && octets[2] === 100) return true
    // 203.0.113.0/24 (TEST-NET-3)
    if (b0 === 203 && b1 === 0 && octets[2] === 113) return true
    // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved)
    if (b0 >= 224) return true

    return false
  }

  // Kiểm tra IPv6
  if (host.includes(":")) {
    // ::1 loopback
    if (host === "::1" || host === "::") return true
    // fc00::/7 (Unique local address: fc... hoặc fd...)
    if (/^f[cd][0-9a-f]{2}:/i.test(host)) return true
    // fe80::/10 (Link-local unicast: fe8..., fe9..., fea..., feb...)
    if (/^fe[89ab][0-9a-f]:/i.test(host)) return true
    // IPv4-mapped IPv6 (::ffff:127.0.0.1, v.v.)
    if (host.startsWith("::ffff:") || host.startsWith("0:0:0:0:0:ffff:")) {
      const parts = host.split(":")
      const lastPart = parts[parts.length - 1]
      if (lastPart && isPrivateOrRestrictedIp(lastPart)) {
        return true
      }
    }
  }

  return false
}

/**
 * Kiểm tra và chuẩn hóa Base URL.
 * Quy tắc:
 * 1. Với YouTube Data API: Cố định là endpoint Google chính thức, không cho phép thay đổi.
 * 2. Với OpenAI-compatible và Custom API:
 *    - Bắt buộc giao thức HTTPS public.
 *    - Chặn hoàn toàn: localhost, 127.0.0.1, ::1, private IP (10.x, 172.16-31.x, 192.168.x), link-local, cloud metadata IP.
 *    - Chặn thông tin xác thực nhúng trong URL (username/password).
 *    - Loại bỏ dấu gạch chéo cuối.
 */
export function validateAndNormalizeBaseUrl(
  urlInput: string | undefined | null,
  providerType?: ProviderType | string
): {
  ok: boolean
  url?: string
  error?: string
} {
  // Với YouTube Data API: Luôn khóa cố định endpoint chính thức của Google
  if (providerType === "youtube") {
    return { ok: true, url: GOOGLE_YOUTUBE_BASE_URL }
  }

  const trimmed = typeof urlInput === "string" ? urlInput.trim() : ""
  if (!trimmed) {
    return { ok: false, error: "Base URL không được để trống." }
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return {
      ok: false,
      error: "Định dạng Base URL không hợp lệ (cần bắt đầu bằng https://).",
    }
  }

  // Chỉ cho phép giao thức HTTPS ở phase này để chống SSRF
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "Base URL chỉ chấp nhận giao thức https:// công khai.",
    }
  }

  // Chặn thông tin nhạy cảm username/password trong URL
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: "Base URL không được chứa thông tin xác thực tài khoản (username/password).",
    }
  }

  const host = parsed.hostname.toLowerCase()

  // Chặn hostnames bị cấm rõ ràng
  if (BLOCKED_HOSTNAMES.has(host)) {
    return {
      ok: false,
      error: "Không được phép sử dụng địa chỉ nội bộ hoặc loopback (localhost/127.0.0.1).",
    }
  }

  // Chặn các đuôi tên miền nội bộ (.local, .internal, .lan, ...)
  for (const suffix of BLOCKED_DOMAIN_SUFFIXES) {
    if (host.endsWith(suffix)) {
      return {
        ok: false,
        error: `Không được phép sử dụng tên miền nội bộ (${suffix}).`,
      }
    }
  }

  // Chặn dải IP private/link-local/metadata
  if (isPrivateOrRestrictedIp(host)) {
    return {
      ok: false,
      error: "Địa chỉ IP Base URL thuộc dải mạng nội bộ (private IP/metadata), bị từ chối vì lý do bảo mật.",
    }
  }

  const normalized = trimmed.replace(/\/+$/, "")
  return { ok: true, url: normalized }
}

/**
 * Kiểm tra phân giải tên miền (DNS) trước khi thực hiện request outbound.
 * Đảm bảo hostname không trỏ về các địa chỉ IP nội bộ, loopback hay metadata (chống DNS rebinding / SSRF).
 */
export async function verifySafeOutboundHost(
  hostname: string
): Promise<{ ok: boolean; error?: string }> {
  const host = hostname.toLowerCase()

  if (isPrivateOrRestrictedIp(host)) {
    return {
      ok: false,
      error: "Địa chỉ đích thuộc dải mạng nội bộ hoặc bị hạn chế (SSRF risk).",
    }
  }

  try {
    const addresses = await dns.lookup(host, { all: true })
    if (!addresses || addresses.length === 0) {
      return { ok: false, error: "Không thể phân giải tên miền DNS." }
    }

    for (const addr of addresses) {
      if (isPrivateOrRestrictedIp(addr.address)) {
        return {
          ok: false,
          error: `Tên miền phân giải về địa chỉ IP nội bộ bị cấm (${addr.address}).`,
        }
      }
    }

    return { ok: true }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "DNS lookup failed"
    return { ok: false, error: `Lỗi kiểm tra DNS cho host ${hostname}: ${msg}` }
  }
}

/**
 * Lớp outbound fetch an toàn chống SSRF:
 * - Chỉ cho phép HTTPS public
 * - Kiểm tra DNS / IP public trước request
 * - Không follow redirect (redirect: "error")
 * - Timeout ngắn (mặc định 10 giây)
 * - Không log secret hay token nhạy cảm
 */
export async function safeOutboundFetch(
  urlInput: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<Response> {
  let parsed: URL
  try {
    parsed = new URL(urlInput)
  } catch {
    throw new Error("URL yêu cầu không hợp lệ.")
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Chỉ chấp nhận giao thức https:// cho các kết nối ra ngoài.")
  }

  const dnsCheck = await verifySafeOutboundHost(parsed.hostname)
  if (!dnsCheck.ok) {
    throw new Error(dnsCheck.error || "Host bị từ chối do chính sách bảo mật SSRF.")
  }

  const timeoutMs = init?.timeoutMs ?? 10000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(urlInput, {
      ...init,
      redirect: "error", // Tuyệt đối không tự động follow redirect
      signal: init?.signal ?? controller.signal,
    })
    return response
  } finally {
    clearTimeout(timer)
  }
}
