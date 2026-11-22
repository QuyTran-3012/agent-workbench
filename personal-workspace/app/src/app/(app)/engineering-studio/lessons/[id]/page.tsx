import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { LessonReader } from "@/components/engineering-studio/lesson-reader"
import { prepareLessonTabs } from "@/components/engineering-studio/lesson-tabs"
import { StudioTopBar } from "@/components/engineering-studio/studio-top-bar"
import { getLocale } from "@/lib/get-locale"
import {
  findLesson,
  getNeighbors,
  listLessons,
  loadCourse,
  readContentFile,
} from "@/modules/engineering-studio/catalog"
import {
  estimateMinutes,
  splitSections,
} from "@/modules/engineering-studio/lesson-sections"
import {
  getProgressMap,
  type LessonProgressStatus,
  listBookmarks,
  markLearningIfNew,
} from "@/modules/engineering-studio/progress"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id } = await params
  const course = await loadCourse()
  const lesson = findLesson(course, id)

  if (!lesson) {
    return { title: "Lesson Not Found" }
  }

  return {
    title: `${lesson.title} - Engineering Studio`,
  }
}

export default async function LessonPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params
  const { tab } = await searchParams

  const user = await getSessionUser()
  const course = await loadCourse()
  const lesson = findLesson(course, id)

  if (!lesson) {
    notFound()
  }

  // Call markLearningIfNew server-side when the page loads
  if (user) {
    await markLearningIfNew(prisma, user.id, lesson.id)
  }

  // Read lesson file and parse sections
  const fileContent = await readContentFile(lesson.file)
  const split = splitSections(fileContent)

  const { availableTabs, activeTab, activeSections } = prepareLessonTabs({
    intro: split.intro,
    sections: split.sections,
    format: lesson.format,
    tabRules: course.tabRules,
    requestedTab: tab,
  })

  const minutes = estimateMinutes(fileContent)

  const [progressMap, bookmarks, locale] = await Promise.all([
    user ? getProgressMap(prisma, user.id) : ({} as Record<string, LessonProgressStatus>),
    user ? listBookmarks(prisma, user.id) : ([] as string[]),
    getLocale(),
  ])

  const totalLessons = listLessons(course).length
  const completedCount = Object.values(progressMap).filter(
    (s) => s === "completed"
  ).length
  const progressPercent =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0

  const level = course.levels.find((l) => l.id === lesson.levelId)
  const group = level?.groups.find((g) => g.id === lesson.groupId)

  const neighbors = getNeighbors(course, lesson.id)
  const isBookmarked = bookmarks.includes(lesson.id)
  const status = progressMap[lesson.id] ?? "not_started"

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <StudioTopBar
        levelTitle={level?.title ?? ""}
        groupTitle={group?.title ?? ""}
        lessonTitle={lesson.title}
        lessonId={lesson.id}
        activeTab={activeTab}
        availableTabs={availableTabs}
        progressPercent={progressPercent}
        locale={locale}
      />
      <div className="flex-1 overflow-y-auto">
        <LessonReader
          sections={activeSections}
          lessonTitle={lesson.title}
          lessonId={lesson.id}
          levelTitle={level?.title}
          groupTitle={group?.title}
          estimateMinutes={minutes}
          locale={locale}
          isBookmarked={isBookmarked}
          status={status}
          prevLesson={neighbors.prev}
          nextLesson={neighbors.next}
        />
      </div>
    </div>
  )
}
