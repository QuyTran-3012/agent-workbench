"use client"

import { ChevronDown, Network } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback } from "react"

import { KnowledgeGraphFrame } from "@/components/admin/knowledge-graph-frame"
import { dictionaries, type Locale } from "@/lib/i18n"
import {
  DEFAULT_KNOWLEDGE_GRAPH_VIEW,
  KNOWLEDGE_GRAPH_VIEW_MAP,
  parseKnowledgeGraphViewId,
  type KnowledgeGraphViewId,
} from "@/lib/knowledge-graph-views"

export interface KnowledgeGraphTabsProps {
  locale: Locale
  availability: Record<KnowledgeGraphViewId, boolean>
  initialView?: string
}

export function KnowledgeGraphTabs({
  locale,
  availability,
  initialView,
}: KnowledgeGraphTabsProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const rawView = searchParams.get("view") ?? initialView
  const activeView = parseKnowledgeGraphViewId(
    rawView,
    DEFAULT_KNOWLEDGE_GRAPH_VIEW
  )

  const t = dictionaries[locale]

  const getViewTitle = useCallback(
    (viewId: KnowledgeGraphViewId) => {
      const def = KNOWLEDGE_GRAPH_VIEW_MAP[viewId]
      const label = t.graph.tabs?.[viewId]
      if (label) return label
      return locale === "vi" ? def.defaultTitleVi : def.defaultTitleEn
    },
    [locale, t.graph.tabs]
  )

  const getOptionLabel = useCallback(
    (viewId: KnowledgeGraphViewId) => {
      const title = getViewTitle(viewId)
      const suffix = !availability[viewId]
        ? locale === "vi"
          ? " (chưa có)"
          : " (missing)"
        : ""
      return `${title}${suffix}`
    },
    [availability, getViewTitle, locale]
  )

  const selectView = useCallback(
    (nextView: KnowledgeGraphViewId) => {
      const current = searchParams.get("view")
      if (current === nextView) return

      const params = new URLSearchParams(searchParams.toString())
      if (nextView === DEFAULT_KNOWLEDGE_GRAPH_VIEW) {
        params.delete("view")
      } else {
        params.set("view", nextView)
      }

      const queryString = params.toString()
      const nextUrl = queryString ? `${pathname}?${queryString}` : pathname
      router.push(nextUrl, { scroll: false })
    },
    [pathname, router, searchParams]
  )

  const isAvailable = Boolean(availability[activeView])
  const activeTitle = getViewTitle(activeView)

  const unavailableHeading =
    activeView === "graph" ? t.graph.unavailable : t.graph.diagramUnavailable
  const unavailableDesc =
    activeView === "graph"
      ? t.graph.unavailableDescription
      : t.graph.diagramUnavailableDescription

  return (
    <div className="flex min-w-0 max-w-full flex-1 flex-col gap-4">
      {/* Selector bar - replaces horizontal tabs with an elegant, space-efficient dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:px-4 sm:py-3 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Network className="size-4.5" />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="kg-view-selector"
              className="block text-xs font-medium text-muted-foreground truncate"
            >
              {locale === "vi" ? "Sơ đồ đang hiển thị" : "Active diagram view"}
            </label>
            <span className="block text-sm font-semibold text-foreground truncate">
              {activeTitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-80">
            <select
              id="kg-view-selector"
              aria-label={
                locale === "vi" ? "Chọn sơ đồ hiển thị" : "Select diagram view"
              }
              value={activeView}
              onChange={(e) =>
                selectView(e.target.value as KnowledgeGraphViewId)
              }
              className="flex h-10 w-full appearance-none items-center rounded-lg border border-input bg-background dark:border-slate-800 dark:bg-[#0c121e] px-3.5 pr-10 text-sm font-medium text-foreground dark:text-slate-100 shadow-xs transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:[color-scheme:dark] [color-scheme:light] cursor-pointer"
            >
              <optgroup
                label={locale === "vi" ? "Đồ thị mã nguồn" : "Code Graph"}
              >
                <option value="graph">{getOptionLabel("graph")}</option>
              </optgroup>
              <optgroup
                label={
                  locale === "vi"
                    ? "Sơ đồ kiến trúc & Dữ liệu"
                    : "Architecture & Data"
                }
              >
                <option value="arch-context">
                  {getOptionLabel("arch-context")}
                </option>
                <option value="arch-container">
                  {getOptionLabel("arch-container")}
                </option>
                <option value="erd-access">
                  {getOptionLabel("erd-access")}
                </option>
                <option value="erd-prompts">
                  {getOptionLabel("erd-prompts")}
                </option>
                <option value="erd-studio">
                  {getOptionLabel("erd-studio")}
                </option>
                <option value="erd-tasks">
                  {getOptionLabel("erd-tasks")}
                </option>
              </optgroup>
              <optgroup
                label={
                  locale === "vi"
                    ? "Vòng đời & Luồng xử lý"
                    : "Lifecycle & Sequence"
                }
              >
                <option value="lifecycle-studio-job">
                  {getOptionLabel("lifecycle-studio-job")}
                </option>
                <option value="lifecycle-studio-video">
                  {getOptionLabel("lifecycle-studio-video")}
                </option>
                <option value="lifecycle-task">
                  {getOptionLabel("lifecycle-task")}
                </option>
                <option value="seq-crawl-sse">
                  {getOptionLabel("seq-crawl-sse")}
                </option>
                <option value="seq-create-video">
                  {getOptionLabel("seq-create-video")}
                </option>
              </optgroup>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          </div>
        </div>
      </div>

      {/* Main viewer panel - only 1 iframe mounted at a time */}
      <div
        id={`kg-panel-${activeView}`}
        className="flex min-w-0 max-w-full flex-1 flex-col"
      >
        {isAvailable ? (
          <KnowledgeGraphFrame
            key={activeView}
            view={activeView}
            title={activeTitle}
            fallbackUnavailable={
              <div className="flex h-[calc(100svh-14rem)] min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem] w-full flex-col items-center justify-center rounded-xl border border-border bg-card p-6 text-center">
                <h2 className="text-base font-medium text-foreground">
                  {unavailableHeading}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {unavailableDesc}
                </p>
              </div>
            }
          />
        ) : (
          <div className="flex h-[calc(100svh-14rem)] min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem] w-full flex-col items-center justify-center rounded-xl border border-border bg-card p-6 text-center">
            <h2 className="text-base font-medium text-foreground">
              {unavailableHeading}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {unavailableDesc}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
