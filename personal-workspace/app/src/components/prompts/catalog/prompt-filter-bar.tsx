"use client"

import React, { useEffect, useRef, useState, useTransition } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Filter, Loader2, RotateCcw, Search, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export type FilterBarProps = {
  currentParams: Record<string, string | undefined>
  locale: Locale
  dict: {
    searchPlaceholder: string
    allSources: string
    allTypes: string
    allModels: string
    allQualities: string
    hasMedia: string
    noMedia: string
    perPage: string
  }
}

export function PromptFilterBar({ currentParams, locale, dict }: FilterBarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  const [searchTerm, setSearchTerm] = useState(currentParams.q ?? "")
  const [modelTerm, setModelTerm] = useState(currentParams.model ?? "")
  const [showAdvanced, setShowAdvanced] = useState(false)

  const searchInputFocusedRef = useRef(false)
  const modelInputFocusedRef = useRef(false)
  const debounceModelRef = useRef<NodeJS.Timeout | null>(null)
  const isVi = locale === "vi"

  // Sync state when props change externally (and input is not currently focused by user)
  useEffect(() => {
    if (!searchInputFocusedRef.current) {
      setSearchTerm(currentParams.q ?? "")
    }
  }, [currentParams.q])

  useEffect(() => {
    if (!modelInputFocusedRef.current) {
      setModelTerm(currentParams.model ?? "")
    }
  }, [currentParams.model])

  // Cleanup debounce timers
  useEffect(() => {
    return () => {
      if (debounceModelRef.current) clearTimeout(debounceModelRef.current)
    }
  }, [])

  const updateParam = (key: string, value: string | undefined, replace = false) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value && value.trim().length > 0 && value !== "all") {
      params.set(key, value.trim())
    } else {
      params.delete(key)
    }
    // Always reset to page 1 on filter changes
    params.delete("page")

    const queryStr = params.toString()
    const nextUrl = queryStr ? `${pathname}?${queryStr}` : pathname

    startTransition(() => {
      if (replace) {
        router.replace(nextUrl, { scroll: false })
      } else {
        router.push(nextUrl, { scroll: false })
      }
    })
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    updateParam("q", searchTerm)
  }

  const handleClearSearch = () => {
    setSearchTerm("")
    updateParam("q", undefined)
  }

  const handleModelChange = (val: string) => {
    setModelTerm(val)
    if (debounceModelRef.current) clearTimeout(debounceModelRef.current)
    debounceModelRef.current = setTimeout(() => {
      updateParam("model", val || undefined, true)
    }, 400)
  }

  const handleModelKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      if (debounceModelRef.current) clearTimeout(debounceModelRef.current)
      updateParam("model", modelTerm || undefined, true)
    }
  }

  const handleModelBlur = () => {
    modelInputFocusedRef.current = false
    if (debounceModelRef.current) {
      clearTimeout(debounceModelRef.current)
      debounceModelRef.current = null
      updateParam("model", modelTerm || undefined, true)
    }
  }

  const handleResetAll = () => {
    setSearchTerm("")
    setModelTerm("")
    if (debounceModelRef.current) clearTimeout(debounceModelRef.current)
    startTransition(() => {
      router.push(pathname, { scroll: false })
    })
  }

  // Count active non-default filters
  const activeFiltersCount = [
    currentParams.q,
    currentParams.source,
    currentParams.type,
    currentParams.model,
    currentParams.category,
    currentParams.tag,
    currentParams.quality,
    currentParams.hasMedia && currentParams.hasMedia !== "all"
      ? currentParams.hasMedia
      : undefined,
    currentParams.sort && currentParams.sort !== "newest"
      ? currentParams.sort
      : undefined,
  ].filter(Boolean).length

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs">
      {/* Top Search & Primary controls */}
      <div className="flex flex-col sm:flex-row items-center gap-2.5">
        <form
          onSubmit={handleSearchSubmit}
          className="relative flex-1 w-full"
        >
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            value={searchTerm}
            onFocus={() => {
              searchInputFocusedRef.current = true
            }}
            onBlur={() => {
              searchInputFocusedRef.current = false
            }}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={dict.searchPlaceholder}
            aria-label={dict.searchPlaceholder}
            className="pl-9 pr-8 h-9 text-sm"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label={isVi ? "Xóa từ khóa tìm kiếm" : "Clear search"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </form>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-between sm:justify-end">
          {/* Pending spinner */}
          {isPending && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span className="hidden sm:inline text-[11px]">{isVi ? "Đang tải..." : "Loading..."}</span>
            </div>
          )}

          {/* Toggle advanced filters */}
          <Button
            type="button"
            variant={showAdvanced || activeFiltersCount > 0 ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowAdvanced((prev) => !prev)}
            aria-expanded={showAdvanced}
            className="h-9 gap-1.5"
          >
            <Filter className="h-4 w-4" />
            <span>{isVi ? "Bộ lọc" : "Filters"}</span>
            {activeFiltersCount > 0 && (
              <span className="ml-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold px-1.5 py-0.2">
                {activeFiltersCount}
              </span>
            )}
          </Button>

          {/* Reset Filters button */}
          {activeFiltersCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetAll}
              className="h-9 gap-1 text-muted-foreground hover:text-foreground text-xs"
              title={isVi ? "Đặt lại bộ lọc" : "Reset filters"}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isVi ? "Đặt lại" : "Reset"}</span>
            </Button>
          )}

          {/* Items per page selector */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground border-l pl-2">
            <span className="hidden xl:inline">{dict.perPage}:</span>
            <select
              value={currentParams.limit ?? "25"}
              onChange={(e) => updateParam("limit", e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label={dict.perPage}
            >
              <option value="25">25</option>
              <option value="50">50</option>
            </select>
          </div>
        </div>
      </div>

      {/* Primary & Advanced Filter Options */}
      <div
        className={cn(
          "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 pt-2 border-t text-xs",
          showAdvanced || activeFiltersCount > 0 ? "grid" : "hidden sm:grid"
        )}
      >
        {/* 1. Source filter */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            {isVi ? "Nguồn" : "Source"}
          </label>
          <select
            value={currentParams.source ?? "all"}
            onChange={(e) => updateParam("source", e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">{dict.allSources}</option>
            <option value="meigen">MeiGen</option>
            <option value="prompthero">PromptHero</option>
            <option value="prompts-chat">prompts.chat</option>
            <option value="youmind">YouMind</option>
          </select>
        </div>

        {/* 2. Type filter */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            {isVi ? "Loại" : "Type"}
          </label>
          <select
            value={currentParams.type ?? "all"}
            onChange={(e) => updateParam("type", e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">{dict.allTypes}</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="text">Text</option>
            <option value="skill">Skill</option>
            <option value="website">Website</option>
            <option value="audio">Audio</option>
            <option value="other">Other</option>
          </select>
        </div>

        {/* 3. Quality (Content Status) filter */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            {isVi ? "Chất lượng" : "Quality"}
          </label>
          <select
            value={currentParams.quality ?? "all"}
            onChange={(e) => updateParam("quality", e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">{dict.allQualities}</option>
            <option value="valid">{isVi ? "Hợp lệ (Valid)" : "Valid"}</option>
            <option value="incomplete">{isVi ? "Chưa đủ (Incomplete)" : "Incomplete"}</option>
            <option value="needs_review">{isVi ? "Cần xét duyệt (Needs Review)" : "Needs Review"}</option>
          </select>
        </div>

        {/* 4. Has Media filter */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Media
          </label>
          <select
            value={currentParams.hasMedia ?? "all"}
            onChange={(e) => updateParam("hasMedia", e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="all">{isVi ? "Tất cả media" : "All media"}</option>
            <option value="with_media">{dict.hasMedia}</option>
            <option value="no_media">{dict.noMedia}</option>
          </select>
        </div>

        {/* 5. Sort */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            {isVi ? "Sắp xếp" : "Sort"}
          </label>
          <select
            value={currentParams.sort ?? "newest"}
            onChange={(e) => updateParam("sort", e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="newest">{isVi ? "Mới nhất (Phát hiện)" : "Newest (Detected)"}</option>
            <option value="oldest">{isVi ? "Cũ nhất (Xuất bản)" : "Oldest (Published)"}</option>
            <option value="title">{isVi ? "Tiêu đề (A - Z)" : "Title (A - Z)"}</option>
          </select>
        </div>

        {/* 6. Model filter text */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Model
          </label>
          <Input
            value={modelTerm}
            onFocus={() => {
              modelInputFocusedRef.current = true
            }}
            onBlur={handleModelBlur}
            onChange={(e) => handleModelChange(e.target.value)}
            onKeyDown={handleModelKeyDown}
            placeholder="e.g. Midjourney, Kling..."
            className="h-8 text-xs px-2"
          />
        </div>
      </div>
    </div>
  )
}
