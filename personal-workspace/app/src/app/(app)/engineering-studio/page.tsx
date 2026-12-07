import { redirect } from "next/navigation"

import { loadCourse } from "@/modules/engineering-studio/catalog"
import { getProgressMap } from "@/modules/engineering-studio/progress"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

export default async function EngineeringStudioPage() {
  const user = await requireUser()
  const [course, progressMap] = await Promise.all([
    loadCourse(),
    getProgressMap(prisma, user.id),
  ])

  // Find first lesson not completed
  let targetLessonId = "01"
  for (const level of course.levels) {
    for (const group of level.groups) {
      for (const lesson of group.lessons) {
        if (progressMap[lesson.id] !== "completed") {
          targetLessonId = lesson.id
          redirect(`/engineering-studio/lessons/${targetLessonId}`)
        }
      }
    }
  }

  redirect(`/engineering-studio/lessons/${targetLessonId}`)
}
