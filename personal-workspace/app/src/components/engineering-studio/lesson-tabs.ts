import type { TabId, TabRules } from "@/modules/engineering-studio/catalog"
import { TAB_IDS } from "@/modules/engineering-studio/catalog"
import {
  assignTabs,
  groupByTab,
  type LessonSection,
} from "@/modules/engineering-studio/lesson-sections"

/**
 * Merge intro markdown into the "content" tab sections.
 * If intro is non-empty, it is placed at the front of the content tab.
 */
export function mergeIntroIntoGrouped(
  intro: string | null | undefined,
  grouped: Record<TabId, LessonSection[]>
): Record<TabId, LessonSection[]> {
  const trimmed = intro?.trim()
  if (!trimmed) {
    return {
      content: [...(grouped.content || [])],
      code: [...(grouped.code || [])],
      practice: [...(grouped.practice || [])],
      quiz: [...(grouped.quiz || [])],
      references: [...(grouped.references || [])],
    }
  }

  const introSection: LessonSection = {
    heading: "",
    markdown: trimmed,
    tab: "content",
  }

  return {
    content: [introSection, ...(grouped.content || [])],
    code: [...(grouped.code || [])],
    practice: [...(grouped.practice || [])],
    quiz: [...(grouped.quiz || [])],
    references: [...(grouped.references || [])],
  }
}

/**
 * Get available tabs that have at least one section, or quiz if hasQuiz is true,
 * or code if hasExamples is true.
 * Falls back to ["content"] if all tabs are empty.
 */
export function getAvailableTabs(
  grouped: Record<TabId, LessonSection[]>,
  hasQuiz = false,
  hasExamples = false
): TabId[] {
  const tabs = TAB_IDS.filter(
    (tab) =>
      (grouped[tab]?.length ?? 0) > 0 ||
      (tab === "quiz" && hasQuiz) ||
      (tab === "code" && hasExamples)
  )
  return tabs.length > 0 ? tabs : ["content"]
}

/**
 * Resolve the active tab from requested search query.
 * Default is "content". Unknown or empty tab falls back to "content".
 * If "content" itself is empty, falls back to the first available tab.
 */
export function resolveActiveTab(
  requestedTab: string | undefined | null,
  availableTabs: TabId[]
): TabId {
  if (requestedTab && (TAB_IDS as readonly string[]).includes(requestedTab)) {
    const tab = requestedTab as TabId
    if (availableTabs.includes(tab)) {
      return tab
    }
  }

  if (availableTabs.includes("content")) {
    return "content"
  }

  return availableTabs[0] ?? "content"
}

export interface PrepareLessonTabsOptions {
  intro?: string | null
  sections: Array<{ heading: string; markdown: string }>
  format: "numbered" | "named"
  tabRules: TabRules
  requestedTab?: string | null
  hasQuiz?: boolean
  hasExamples?: boolean
}

export interface PreparedLessonTabs {
  groupedSections: Record<TabId, LessonSection[]>
  availableTabs: TabId[]
  activeTab: TabId
  activeSections: LessonSection[]
}

/**
 * Pure helper that splits sections into tabs, merges intro into content tab,
 * discovers available tabs, and resolves active tab.
 */
export function prepareLessonTabs({
  intro,
  sections,
  format,
  tabRules,
  requestedTab,
  hasQuiz = false,
  hasExamples = false,
}: PrepareLessonTabsOptions): PreparedLessonTabs {
  const assigned = assignTabs(sections, format, tabRules)
  const grouped = groupByTab(assigned)
  const merged = mergeIntroIntoGrouped(intro, grouped)
  const availableTabs = getAvailableTabs(merged, hasQuiz, hasExamples)
  const activeTab = resolveActiveTab(requestedTab, availableTabs)
  const activeSections = merged[activeTab] || []

  return {
    groupedSections: merged,
    availableTabs,
    activeTab,
    activeSections,
  }
}
