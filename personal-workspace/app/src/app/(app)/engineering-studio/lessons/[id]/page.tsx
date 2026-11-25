import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { LabSplitView } from "@/components/engineering-studio/lab/lab-split-view"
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
  parseLabManifest,
  type LabManifest,
} from "@/modules/engineering-studio/lab/manifest"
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
import { getQuizForPage, type QuizStats } from "@/modules/engineering-studio/quiz/attempts"
import type { PublicQuiz } from "@/modules/engineering-studio/quiz/schema"
import { loadExamples } from "@/modules/engineering-studio/examples/load"
import type { ExamplesFile } from "@/modules/engineering-studio/examples/schema"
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

  let hasQuiz = false
  try {
    await readContentFile(`quizzes/${lesson.id}.json`)
    hasQuiz = true
  } catch {
    hasQuiz = false
  }

  let hasExamples = false
  try {
    await readContentFile(`examples/${lesson.id}.json`)
    hasExamples = true
  } catch {
    hasExamples = false
  }

  const { availableTabs, activeTab, activeSections } = prepareLessonTabs({
    intro: split.intro,
    sections: split.sections,
    format: lesson.format,
    tabRules: course.tabRules,
    requestedTab: tab,
    hasQuiz,
    hasExamples,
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

  let labManifest: LabManifest | null = null
  if (lesson.lab) {
    try {
      const labContent = await readContentFile(lesson.lab)
      labManifest = parseLabManifest(JSON.parse(labContent))
    } catch (err) {
      console.error(`Failed to load lab manifest for lesson ${lesson.id}:`, err)
    }
  }

  let quizData: { quiz: PublicQuiz; stats: QuizStats } | null = null
  if (activeTab === "quiz") {
    try {
      quizData = await getQuizForPage(user?.id ?? "", lesson.id)
    } catch (err) {
      console.error(`Failed to load quiz for lesson ${lesson.id}:`, err)
    }
  }

  let examplesData: ExamplesFile | null = null
  if (activeTab === "code") {
    try {
      examplesData = await loadExamples(lesson.id)
    } catch (err) {
      console.error(`Failed to load examples for lesson ${lesson.id}:`, err)
    }
  }

  const practiceHref =
    labManifest && availableTabs.includes("practice")
      ? "?tab=practice"
      : undefined

  const readerElement = (
    <div className="flex flex-col flex-1">
      <StudioTopBar
        levelTitle={level?.title ?? ""}
        groupTitle={group?.title ?? ""}
        lessonTitle={lesson.title}
        lessonId={lesson.id}
        summary={lesson.summary}
        estimateMinutes={minutes}
        hasLab={Boolean(labManifest)}
        isBookmarked={isBookmarked}
        activeTab={activeTab}
        availableTabs={availableTabs}
        progressPercent={progressPercent}
        locale={locale}
      />
      <LessonReader
        sections={activeSections}
        lessonTitle={lesson.title}
        lessonId={lesson.id}
        locale={locale}
        isBookmarked={isBookmarked}
        status={status}
        prevLesson={neighbors.prev}
        nextLesson={neighbors.next}
        hasLab={Boolean(labManifest)}
        practiceHref={practiceHref}
        activeTab={activeTab}
        quiz={quizData?.quiz ?? null}
        quizStats={quizData?.stats ?? null}
        examples={examplesData?.examples ?? null}
      />
    </div>
  )

  return (
    <div className="flex flex-1 flex-col overflow-hidden h-full">
      {labManifest ? (
        <LabSplitView manifest={labManifest} locale={locale}>
          {readerElement}
        </LabSplitView>
      ) : (
        <div className="flex-1 overflow-y-auto">{readerElement}</div>
      )}
    </div>
  )
}
