import {
  CalendarDays,
  Clapperboard,
  FolderOpen,
  GraduationCap,
  ListTodo,
  Network,
  Settings,
  Sparkles,
  Sun,
  Users,
} from "lucide-react"

import type { NavKey } from "@/lib/i18n"

// Thứ tự theo personal-workspace/design-system.md. slug rỗng là trang chủ; tên hiển thị lấy từ lib/i18n.ts.
export const navItems: { slug: string; key: NavKey; icon: typeof Sun }[] = [
  { slug: "", key: "home", icon: Sun },
  { slug: "tasks", key: "tasks", icon: ListTodo },
  { slug: "ai-engineer", key: "aiEngineer", icon: GraduationCap },
  { slug: "youtube", key: "youtube", icon: Clapperboard },
  { slug: "ai-studio", key: "aiStudio", icon: Sparkles },
  { slug: "calendar", key: "calendar", icon: CalendarDays },
  { slug: "resources", key: "resources", icon: FolderOpen },
  { slug: "settings", key: "settings", icon: Settings },
  { slug: "user-management", key: "users", icon: Users },
  { slug: "knowledge-graph", key: "knowledgeGraph", icon: Network },
]
