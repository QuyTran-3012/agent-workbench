import type { NextConfig } from "next"

import { legacyRedirects } from "./src/lib/legacy-redirects"

// Dời biểu tượng dev của Next sang phải để không che nút đổi ngôn ngữ ở chân sidebar.
const nextConfig: NextConfig = {
  // Allows isolated QA builds without replacing a running development server's output.
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  // Allow development assets over LAN and through the configured application hostname.
  allowedDevOrigins: [
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    ...(process.env.BETTER_AUTH_URL ? [new URL(process.env.BETTER_AUTH_URL).hostname] : []),
  ],
  devIndicators: { position: "bottom-right" },
  // Mặc định Server Action chỉ nhận 1 MB nên upload nhạc (tối đa 20 MB) và ảnh (5 MB) bị từ chối; chừa chỗ cho phần bao multipart.
  experimental: { serverActions: { bodySizeLimit: "22mb" } },
  serverExternalPackages: ["pg", "@remotion/renderer", "@remotion/bundler"],
  async redirects() {
    return [
      ...legacyRedirects,
      {
        source: "/roadmap",
        destination: "/engineering-studio",
        permanent: true,
      },
      {
        source: "/roadmap/:path*",
        destination: "/engineering-studio",
        permanent: true,
      },
    ]
  },
}

export default nextConfig

