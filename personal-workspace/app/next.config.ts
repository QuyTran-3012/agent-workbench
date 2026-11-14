import type { NextConfig } from "next"

// Dời biểu tượng dev của Next sang phải để không che nút đổi ngôn ngữ ở chân sidebar.
const nextConfig: NextConfig = {
  // Allows isolated QA builds without replacing a running development server's output.
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  // Lets the dev server (HMR) work when opened by LAN IP.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  devIndicators: { position: "bottom-right" },
  serverExternalPackages: ["pg", "@remotion/renderer", "@remotion/bundler"],
}

export default nextConfig
