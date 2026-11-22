import { notFound } from "next/navigation"

import { CommandPalette } from "@/components/engineering-studio/command-palette"
import { CourseSidebar } from "@/components/engineering-studio/course-sidebar"
import type {
  SidebarGroup,
  SidebarLesson,
  SidebarLevel,
} from "@/components/engineering-studio/sidebar-types"
import { getLocale } from "@/lib/get-locale"
import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { listLessons, loadCourse } from "@/modules/engineering-studio/catalog"
import { getProgressMap } from "@/modules/engineering-studio/progress"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

export default async function EngineeringStudioLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()
  const modules = await getEnabledModules(user.id)
  if (!canAccess({ role: user.role, modules }, "engineering-studio")) {
    notFound()
  }

  const [course, progressMap, locale] = await Promise.all([
    loadCourse(),
    getProgressMap(prisma, user.id),
    getLocale(),
  ])

  const levels: SidebarLevel[] = course.levels.map((level) => ({
    id: level.id,
    title: level.title,
    groups: level.groups.map(
      (group): SidebarGroup => ({
        id: group.id,
        numeral: group.numeral,
        title: group.title,
        range: group.range,
        lessons: group.lessons.map(
          (lesson): SidebarLesson => ({
            id: lesson.id,
            title: lesson.title,
            status: progressMap[lesson.id] ?? "not_started",
          })
        ),
      })
    ),
  }))

  const paletteLessons = listLessons(course).map((lesson) => ({
    id: lesson.id,
    title: lesson.title,
  }))
  const paletteCapstones = course.capstones.map((capstone) => ({
    id: capstone.id,
    title: capstone.title,
  }))
  const paletteResources = course.resources.map((resource) => ({
    id: resource.id,
    title: resource.title,
  }))

  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full flex-col overflow-hidden bg-background md:flex-row">
      <CommandPalette
        lessons={paletteLessons}
        capstones={paletteCapstones}
        resources={paletteResources}
        locale={locale}
      />

      {/* CourseSidebar renders the full panel on md+ and a Sheet trigger on mobile */}
      <aside className="shrink-0 border-b border-border px-2 py-1 md:h-full md:w-[280px] md:border-r md:border-b-0 md:p-0">
        <CourseSidebar
          levels={levels}
          capstoneCount={course.capstones.length}
          resourceCount={course.resources.length}
          locale={locale}
        />
      </aside>

      {/* Main studio area */}
      <main className="flex h-full flex-1 flex-col overflow-y-auto">
        {children}
      </main>
    </div>
  )
}
