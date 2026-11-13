import type { NextConfig } from "next"

// Dời biểu tượng dev của Next sang phải để không che nút đổi ngôn ngữ ở chân sidebar.
const nextConfig: NextConfig = {
  // Allows isolated QA builds without replacing a running development server's output.
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  devIndicators: { position: "bottom-right" },
  serverExternalPackages: ["pg", "@remotion/renderer", "@remotion/bundler"],
}

export default nextConfig
