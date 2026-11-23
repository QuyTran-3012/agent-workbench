"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  GraduationCap,
  MinusCircle,
  PanelLeft,
  Search,
} from "lucide-react"

import type { SidebarLevel } from "@/components/engineering-studio/sidebar-types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { dictionaries, type Locale } from "@/lib/i18n"
import type { LessonProgressStatus } from "@/modules/engineering-studio/progress"

export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
}

export function filterLessons(
  levels: SidebarLevel[],
  query: string
): SidebarLevel[] {
  const normalized = normalizeSearchText(query.trim())
  if (!normalized) return levels

  return levels
    .map((level) => {
      const filteredGroups = level.groups
        .map((group) => {
          const matchedLessons = group.lessons.filter((lesson) => {
            const idMatch = normalizeSearchText(lesson.id).includes(normalized)
            const titleMatch = normalizeSearchText(lesson.title).includes(
              normalized
            )
            return idMatch || titleMatch
          })
          return {
            ...group,
            lessons: matchedLessons,
          }
        })
        .filter((group) => group.lessons.length > 0)

      return {
        ...level,
        groups: filteredGroups,
      }
    })
    .filter((level) => level.groups.length > 0)
}

export function getStatusIconConfig(status: LessonProgressStatus) {
  switch (status) {
    case "completed":
      return {
        icon: CheckCircle2,
        className: "text-[#22C55E]",
        labelKey: "completed" as const,
      }
    case "learning":
      return {
        icon: MinusCircle,
        className: "text-[#2DD4BF]",
        labelKey: "learning" as const,
      }
    case "not_started":
    default:
      return {
        icon: Circle,
        className: "text-muted-foreground/40",
        labelKey: "notStarted" as const,
      }
  }
}

interface CourseSidebarProps {
  levels: SidebarLevel[]
  capstoneCount: number
  resourceCount: number
  locale?: Locale
}

export function CourseSidebarContent({
  levels,
  capstoneCount,
  resourceCount,
  locale = "vi",
  onItemClick,
}: CourseSidebarProps & { onItemClick?: () => void }) {
  const pathname = usePathname()
  const t = dictionaries[locale].engineeringStudio
  const [searchQuery, setSearchQuery] = useState("")

  // Determine active lesson ID from pathname
  const activeLessonMatch = pathname.match(/\/engineering-studio\/lessons\/(\d+)/)
  const activeLessonId = activeLessonMatch ? activeLessonMatch[1] : null

  // Find which group contains the active lesson
  const activeGroupId = useMemo(() => {
    if (!activeLessonId) return null
    for (const level of levels) {
      for (const group of level.groups) {
        if (group.lessons.some((l) => l.id === activeLessonId)) {
          return group.id
        }
      }
    }
    return null
  }, [levels, activeLessonId])

  // Track expanded groups. The active group starts open.
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () => {
      const initial: Record<string, boolean> = {}
      for (const level of levels) {
        for (const group of level.groups) {
          initial[group.id] = group.id === activeGroupId
        }
      }
      return initial
    }
  )

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  // Filter levels based on search query
  const filteredLevels = useMemo(
    () => filterLessons(levels, searchQuery),
    [levels, searchQuery]
  )

  // Calculate overall progress across all levels
  const { totalLessons, completedCount, learningCount, notStartedCount } = useMemo(() => {
    let total = 0
    let completed = 0
    let learning = 0
    let notStarted = 0
    for (const level of levels) {
      for (const group of level.groups) {
        for (const lesson of group.lessons) {
          total++
          if (lesson.status === "completed") {
            completed++
          } else if (lesson.status === "learning") {
            learning++
          } else {
            notStarted++
          }
        }
      }
    }
    return {
      totalLessons: total,
      completedCount: completed,
      learningCount: learning,
      notStartedCount: notStarted,
    }
  }, [levels])

  const progressPercent =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      {/* Search Header */}
      <div className="border-b border-border p-3">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="h-9 pl-8 text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("open-command-palette"))
              }
            }}
            title={t.commandPaletteOpen}
            aria-label={t.commandPaletteOpen}
            className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <kbd className="font-mono text-[10px]">⌘K</kbd>
          </Button>
        </div>
      </div>

      {/* Levels and Lessons Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {filteredLevels.map((level) => (
          <div key={level.id} className="space-y-1">
            <div className="px-2 py-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {level.title}
            </div>

            <div className="space-y-1">
              {level.groups.map((group) => {
                const isExpanded = searchQuery
                  ? true
                  : (expandedGroups[group.id] ?? false)

                return (
                  <div key={group.id} className="rounded-md">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="flex w-full items-center justify-between px-2 py-1.5 text-xs font-medium text-foreground/80 hover:bg-accent hover:text-accent-foreground rounded-md transition-colors"
                    >
                      <span className="truncate">
                        {group.numeral}. {group.title}
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-0.5 space-y-0.5 pl-2">
                        {group.lessons.map((lesson) => {
                          const isActive =
                            pathname ===
                            `/engineering-studio/lessons/${lesson.id}`
                          const statusConfig = getStatusIconConfig(
                            lesson.status
                          )
                          const StatusIcon = statusConfig.icon

                          return (
                            <Link
                              key={lesson.id}
                              href={`/engineering-studio/lessons/${lesson.id}`}
                              onClick={onItemClick}
                              className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded-md transition-colors ${
                                isActive
                                  ? "bg-primary/10 text-primary font-medium"
                                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                              }`}
                            >
                              <StatusIcon
                                className={`h-3.5 w-3.5 shrink-0 ${statusConfig.className}`}
                              />
                              <span className="truncate">
                                Bài {lesson.id} · {lesson.title}
                              </span>
                            </Link>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Navigation & Progress */}
      <div className="p-3 border-t border-border space-y-3 bg-muted/20">
        <div className="flex flex-col gap-1 text-xs">
          <Link
            href="/engineering-studio/capstones"
            onClick={onItemClick}
            className={`flex items-center justify-between px-2 py-1.5 rounded-md transition-colors ${
              pathname.startsWith("/engineering-studio/capstones")
                ? "bg-primary/10 text-primary font-medium"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
          >
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4" />
              <span>{t.capstone}</span>
            </div>
            <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">
              {capstoneCount}
            </span>
          </Link>

          <Link
            href="/engineering-studio/resources"
            onClick={onItemClick}
            className={`flex items-center justify-between px-2 py-1.5 rounded-md transition-colors ${
              pathname.startsWith("/engineering-studio/resources")
                ? "bg-primary/10 text-primary font-medium"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
          >
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              <span>{t.resource}</span>
            </div>
            <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">
              {resourceCount}
            </span>
          </Link>
        </div>

        {/* Progress Card */}
        <div className="rounded-lg border border-border bg-card p-2.5 text-card-foreground">
          <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
            <span>{t.progress}</span>
            <span className="font-mono text-xs text-muted-foreground">
              {progressPercent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted mb-2.5">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-border/60 text-center text-[11px]">
            <div className="flex flex-col items-center">
              <span className="font-semibold text-[#22C55E]">{completedCount}</span>
              <span className="text-[10px] text-muted-foreground">{t.completed}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-semibold text-[#2DD4BF]">{learningCount}</span>
              <span className="text-[10px] text-muted-foreground">{t.learning}</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-semibold text-muted-foreground">{notStartedCount}</span>
              <span className="text-[10px] text-muted-foreground">{t.notStarted}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function CourseSidebar(props: CourseSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const t = dictionaries[props.locale ?? "vi"].engineeringStudio

  return (
    <>
      {/* Desktop view */}
      <div className="hidden h-full md:block">
        <CourseSidebarContent {...props} />
      </div>

      {/* Mobile Drawer Trigger & Sheet */}
      <div className="md:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-muted-foreground"
                aria-label={t.toggleSidebar}
              >
                <PanelLeft className="h-5 w-5" />
              </Button>
            }
          />
          <SheetContent side="left" className="w-[280px] p-0">
            <SheetTitle className="sr-only">{t.toggleSidebar}</SheetTitle>
            <CourseSidebarContent
              {...props}
              onItemClick={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>
      </div>
    </>
  )
}
