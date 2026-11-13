import { describe, expect, it } from "vitest"
import { validateAndNormalizeBaseUrl } from "./validation"

describe("validateAndNormalizeBaseUrl & SSRF Protection", () => {
  it("forces YouTube Data API base URL to official Google endpoint regardless of input", () => {
    const res1 = validateAndNormalizeBaseUrl("https://evil-server.com", "youtube")
    expect(res1.ok).toBe(true)
    expect(res1.url).toBe("https://www.googleapis.com/youtube/v3")

    const res2 = validateAndNormalizeBaseUrl("http://localhost:8080", "youtube")
    expect(res2.ok).toBe(true)
    expect(res2.url).toBe("https://www.googleapis.com/youtube/v3")

    const res3 = validateAndNormalizeBaseUrl("", "youtube")
    expect(res3.ok).toBe(true)
    expect(res3.url).toBe("https://www.googleapis.com/youtube/v3")
  })

  it("accepts valid public HTTPS URLs and trims trailing slashes", () => {
    const res1 = validateAndNormalizeBaseUrl("https://api.deepseek.com/v1/")
    expect(res1.ok).toBe(true)
    expect(res1.url).toBe("https://api.deepseek.com/v1")

    const res2 = validateAndNormalizeBaseUrl("https://api.openai.com/v1///")
    expect(res2.ok).toBe(true)
    expect(res2.url).toBe("https://api.openai.com/v1")

    const res3 = validateAndNormalizeBaseUrl("https://openrouter.ai/api/v1")
    expect(res3.ok).toBe(true)
    expect(res3.url).toBe("https://openrouter.ai/api/v1")
  })

  it("strictly rejects non-HTTPS protocols (HTTP, FTP, javascript, data)", () => {
    const res1 = validateAndNormalizeBaseUrl("http://api.deepseek.com/v1")
    expect(res1.ok).toBe(false)
    expect(res1.error).toContain("https://")

    const res2 = validateAndNormalizeBaseUrl("javascript:alert(1)")
    expect(res2.ok).toBe(false)

    const res3 = validateAndNormalizeBaseUrl("ftp://files.example.com")
    expect(res3.ok).toBe(false)
  })

  it("blocks localhost, loopback, and zero addresses", () => {
    const cases = [
      "https://localhost/v1",
      "https://127.0.0.1/v1",
      "https://0.0.0.0/v1",
      "https://[::1]/v1",
      "https://[::]/v1",
      "https://sub.localhost/v1",
    ]
    for (const url of cases) {
      const res = validateAndNormalizeBaseUrl(url)
      expect(res.ok).toBe(false)
      expect(res.error).toBeDefined()
    }
  })

  it("blocks private IPv4 ranges (10.x, 172.16-31.x, 192.168.x)", () => {
    const privateUrls = [
      "https://10.0.0.1/api",
      "https://10.255.255.255/api",
      "https://172.16.0.1/api",
      "https://172.25.0.1/api",
      "https://172.31.255.255/api",
      "https://192.168.1.1/api",
      "https://192.168.0.100/api",
      "https://100.64.0.1/api",
    ]
    for (const url of privateUrls) {
      const res = validateAndNormalizeBaseUrl(url)
      expect(res.ok).toBe(false)
      expect(res.error).toContain("nội bộ")
    }
  })

  it("blocks cloud metadata IPs and internal hostnames (AWS/GCP/Azure metadata)", () => {
    const metadataUrls = [
      "https://169.254.169.254/latest/meta-data/",
      "https://169.254.1.1/api",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://instance-data/latest/meta-data/",
      "https://server.internal/api",
      "https://nas.local/api",
      "https://router.lan/api",
    ]
    for (const url of metadataUrls) {
      const res = validateAndNormalizeBaseUrl(url)
      expect(res.ok).toBe(false)
      expect(res.error).toBeDefined()
    }
  })

  it("blocks private IPv6 ranges (fc00::/7, fe80::/10)", () => {
    const ipv6Cases = [
      "https://[fc00::1]/api",
      "https://[fd12:3456:789a::1]/api",
      "https://[fe80::1]/api",
    ]
    for (const url of ipv6Cases) {
      const res = validateAndNormalizeBaseUrl(url)
      expect(res.ok).toBe(false)
      expect(res.error).toContain("nội bộ")
    }
  })

  it("rejects URLs with credentials (username/password)", () => {
    const res1 = validateAndNormalizeBaseUrl("https://admin:secret123@api.example.com")
    expect(res1.ok).toBe(false)
    expect(res1.error).toContain("thông tin xác thực")

    const res2 = validateAndNormalizeBaseUrl("https://user@api.example.com")
    expect(res2.ok).toBe(false)
    expect(res2.error).toContain("thông tin xác thực")
  })

  it("rejects empty or whitespace-only strings", () => {
    const res = validateAndNormalizeBaseUrl("   ")
    expect(res.ok).toBe(false)
    expect(res.error).toContain("không được để trống")
  })

  it("rejects malformed non-URL strings", () => {
    const res = validateAndNormalizeBaseUrl("not-a-valid-url")
    expect(res.ok).toBe(false)
    expect(res.error).toContain("không hợp lệ")
  })
})
