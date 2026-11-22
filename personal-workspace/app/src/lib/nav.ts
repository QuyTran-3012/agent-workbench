import {
  Activity,
  Clapperboard,
  FolderOpen,
  GraduationCap,
  ListTodo,
  Map,
  Network,
  Settings,
  Sun,
  Users,
  Workflow,
} from "lucide-react"

import type { NavKey } from "@/lib/i18n"

// Thứ tự theo personal-workspace/design-system.md. slug rỗng là trang chủ; tên hiển thị lấy từ lib/i18n.ts.
export const navItems: { slug: string; key: NavKey; icon: typeof Sun }[] = [
  { slug: "", key: "home", icon: Sun },
  { slug: "roadmap", key: "roadmap", icon: Map },
  { slug: "engineering-studio", key: "engineeringStudio", icon: GraduationCap },
  { slug: "tasks", key: "tasks", icon: ListTodo },
  { slug: "ai-office", key: "aiOffice", icon: Workflow },
  { slug: "operations", key: "operations", icon: Activity },
  { slug: "youtube", key: "youtube", icon: Clapperboard },
  { slug: "resources", key: "resources", icon: FolderOpen },
  { slug: "settings", key: "settings", icon: Settings },
  { slug: "user-management", key: "users", icon: Users },
  { slug: "knowledge-graph", key: "knowledgeGraph", icon: Network },
]
