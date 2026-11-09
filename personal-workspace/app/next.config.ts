import type { NextConfig } from "next"

// Dời biểu tượng dev của Next sang phải để không che nút đổi ngôn ngữ ở chân sidebar.
const nextConfig: NextConfig = {
  devIndicators: { position: "bottom-right" },
  serverExternalPackages: ["pg"],
}

export default nextConfig
