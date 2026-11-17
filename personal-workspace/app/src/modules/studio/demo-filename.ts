/**
 * Chuẩn hóa tên file và tạo giá trị Content-Disposition an toàn theo chuẩn RFC 6266 / RFC 5987:
 * - Hỗ trợ cả xem (inline) và tải (attachment)
 * - Tên Unicode an toàn được mã hóa UTF-8 (filename*=UTF-8''...) cho các trình duyệt hiện đại
 * - Tên ASCII dự phòng (filename="...") loại bỏ dấu tiếng Việt và ký tự đặc biệt, chống header injection
 */
export function formatContentDisposition(
  type: "inline" | "attachment",
  videoName: string,
  version: number
): string {
  const raw = (videoName || "video").trim()

  // 1. Unicode: loại bỏ ký tự điều khiển (0x00-0x1F, 0x7F) và ký tự cấm trong header/filename (\ / : * ? " < > | ;)
  const cleanUnicode = raw
    .replace(/[\x00-\x1f\x7f\\/:*?"<>|;]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^[\s-]+|[\s-]+$/g, "")
    .trim()
  const stripped = cleanUnicode.replace(/[\s-]+/g, "")
  const unicodeName = stripped.length > 0 ? cleanUnicode : "video"
  const unicodeFilename = `demo-${unicodeName}-v${version}.mp4`

  // 2. ASCII fallback: bỏ dấu tiếng Việt (NFD), chuyển đ/Đ -> d/D, chỉ giữ ký tự an toàn [a-zA-Z0-9_.-]
  const cleanAscii = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, (m) => (m === "đ" ? "d" : "D"))
    .replace(/[^a-zA-Z0-9_.-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .trim()
  const asciiName = cleanAscii.length > 0 ? cleanAscii : "video"
  const asciiFilename = `demo-${asciiName}-v${version}.mp4`

  // RFC 5987 attr-char encoding
  const encodedUnicode = encodeURIComponent(unicodeFilename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  )

  return `${type}; filename="${asciiFilename}"; filename*=UTF-8''${encodedUnicode}`
}
