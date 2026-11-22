import type { LessonProgressStatus } from "@/modules/engineering-studio/progress"

export interface SidebarLesson {
  id: string
  title: string
  status: LessonProgressStatus
}

export interface SidebarGroup {
  id: string
  numeral: string
  title: string
  range: string
  lessons: SidebarLesson[]
}

export interface SidebarLevel {
  id: string
  title: string
  groups: SidebarGroup[]
}

export interface CourseSidebarProps {
  levels: SidebarLevel[]
  capstoneCount: number
  resourceCount: number
}
