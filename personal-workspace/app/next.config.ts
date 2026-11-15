import type { NextConfig } from "next"

// Dời biểu tượng dev của Next sang phải để không che nút đổi ngôn ngữ ở chân sidebar.
const nextConfig: NextConfig = {
  // Allows isolated QA builds without replacing a running development server's output.
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  // Lets the dev server (HMR) work when opened by LAN IP.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  devIndicators: { position: "bottom-right" },
  // Mặc định Server Action chỉ nhận 1 MB nên upload nhạc (tối đa 20 MB) và ảnh (5 MB) bị từ chối; chừa chỗ cho phần bao multipart.
  experimental: { serverActions: { bodySizeLimit: "22mb" } },
  serverExternalPackages: ["pg", "@remotion/renderer", "@remotion/bundler"],
}

export default nextConfig
