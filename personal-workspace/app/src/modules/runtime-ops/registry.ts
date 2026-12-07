import type { OpsAction, ServiceDef } from "./types"

export const COMPOSE_PROFILES = ["muse", "crawl", "tts", "prod"] as const

export const ALL_WORKERS_ID = "all-workers"
export const OPS_AGENT_ID = "ops-agent"

export const LOG_LINE_OPTIONS = [200, 500, 1000] as const
export const DEFAULT_LOG_LINES = 200

export const SERVICES: readonly ServiceDef[] = [
  {
    id: "db",
    kind: "docker",
    unit: "db",
    profile: null,
    port: 5433,
    description: {
      vi: "Cơ sở dữ liệu PostgreSQL chính",
      en: "Primary PostgreSQL database",
    },
    actions: ["logs"],
  },
  {
    id: "migrate",
    kind: "docker",
    unit: "migrate",
    profile: null,
    port: null,
    description: {
      vi: "Tiến trình chạy Prisma migration",
      en: "Prisma schema migration runner",
    },
    actions: ["logs"],
  },
  {
    id: "web",
    kind: "docker",
    unit: "web",
    profile: null,
    port: 3010,
    description: {
      vi: "Máy chủ phát triển Next.js",
      en: "Development Next.js web server",
    },
    actions: ["restart", "logs"],
    warning: "web-disconnect",
  },
  {
    id: "worker-studio-ai",
    kind: "docker",
    unit: "worker-studio-ai",
    profile: null,
    port: null,
    description: {
      vi: "Worker tạo kịch bản và xử lý AI studio",
      en: "Studio AI script and generation worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
  },
  {
    id: "worker-render",
    kind: "docker",
    unit: "worker-render",
    profile: null,
    port: null,
    description: {
      vi: "Worker render video bằng Remotion",
      en: "Remotion video render worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
  },
  {
    id: "worker-prompts",
    kind: "docker",
    unit: "worker-prompts",
    profile: "crawl",
    port: null,
    description: {
      vi: "Worker cào và đồng bộ dữ liệu prompt",
      en: "Prompt crawler and sync worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
  },
  {
    id: "cit-voice",
    kind: "docker",
    unit: "cit-voice",
    profile: "tts",
    port: 8001,
    description: {
      vi: "Dịch vụ CIT Voice TTS tổng hợp giọng nói",
      en: "CIT Voice text-to-speech service",
    },
    actions: ["restart", "stop", "start", "logs"],
  },
  {
    id: "worker-tts",
    kind: "docker",
    unit: "worker-tts",
    profile: "tts",
    port: null,
    description: {
      vi: "Worker điều phối tác vụ tạo giọng nói TTS",
      en: "TTS voice synthesis task worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
  },
  {
    id: "desktop",
    kind: "docker",
    unit: "desktop",
    profile: "muse",
    port: 6080,
    description: {
      vi: "Môi trường desktop noVNC cho Muse automation",
      en: "noVNC desktop container for Muse automation",
    },
    actions: ["restart", "stop", "start", "logs"],
  },
  {
    id: "vnc-gate",
    kind: "docker",
    unit: "vnc-gate",
    profile: "muse",
    port: 6081,
    description: {
      vi: "Cổng có mật khẩu trước noVNC, cho đăng nhập từ xa",
      en: "Password gate in front of noVNC for remote login",
    },
    actions: ["restart", "stop", "start", "logs"],
  },
  {
    id: "worker-muse-session",
    kind: "docker",
    unit: "worker-muse-session",
    profile: "muse",
    port: null,
    description: {
      vi: "Worker duy trì phiên đăng nhập Muse",
      en: "Muse session and auth maintenance worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
    warning: "muse-profile",
  },
  {
    id: "worker-muse-clips",
    kind: "docker",
    unit: "worker-muse-clips",
    profile: "muse",
    port: null,
    description: {
      vi: "Worker tải và xử lý video clip Muse",
      en: "Muse video clip downloader worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
    warning: "muse-profile",
  },
  {
    id: "worker-main",
    kind: "docker",
    unit: "worker-main",
    profile: "muse",
    port: null,
    description: {
      vi: "Worker điều phối chính quy trình Muse",
      en: "Main Muse automation orchestrator worker",
    },
    actions: ["restart", "stop", "start", "logs"],
    group: "worker",
    warning: "muse-profile",
  },
  {
    id: "web-prod",
    kind: "docker",
    unit: "web-prod",
    profile: "prod",
    port: 3000,
    description: {
      vi: "Máy chủ sản xuất Next.js",
      en: "Production Next.js web server",
    },
    actions: ["stop", "start", "logs"],
  },
  {
    id: "mekong-app",
    kind: "container",
    unit: "mekong-contractors-app",
    profile: null,
    port: 3200,
    description: {
      vi: "Server app Mekong (nhánh chung), dựng lại bởi stage Deployment",
      en: "Mekong app server (shared branch), rebuilt by the Deployment stage",
    },
    actions: ["restart", "stop", "start", "logs"],
  },
  {
    id: "mekong-db",
    kind: "container",
    unit: "mekong-contractors-db-db-1",
    profile: null,
    port: 5434,
    description: {
      vi: "Cơ sở dữ liệu riêng của Mekong (dev, test, shadow)",
      en: "Mekong's own database (dev, test, shadow)",
    },
    actions: ["restart", "logs"],
  },
  {
    id: "ai-office",
    kind: "systemd",
    unit: "personal-workspace-ai-office",
    profile: null,
    port: null,
    description: {
      vi: "Dịch vụ host AI Office background",
      en: "AI Office host background service",
    },
    actions: ["restart", "stop", "start", "logs"],
    warning: "ai-office-jobs",
  },
  {
    id: "ops-agent",
    kind: "systemd",
    unit: "personal-workspace-ops-agent",
    profile: null,
    port: null,
    description: {
      vi: "Agent điều hành runtime ops trên host",
      en: "Host runtime ops control agent",
    },
    actions: [],
  },
] as const

export function getService(id: string): ServiceDef | undefined {
  return SERVICES.find((s) => s.id === id)
}

export function isActionAllowed(serviceId: string, action: string): boolean {
  if (serviceId === ALL_WORKERS_ID) {
    return action === "restart"
  }
  const service = getService(serviceId)
  if (!service) {
    return false
  }
  return service.actions.includes(action as OpsAction)
}

export function isValidLines(n: unknown): n is number {
  return typeof n === "number" && (LOG_LINE_OPTIONS as readonly number[]).includes(n)
}
