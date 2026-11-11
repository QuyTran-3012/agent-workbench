"use client"

import React, { useTransition } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Filter, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CRAWL_MODES, CRAWL_RUN_STATUSES } from "@/modules/prompts/data/types"

export function JobsFilterBar({
  isVi,
}: {
  isVi: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()

  const currentMode = searchParams.get("mode") || ""
  const currentStatus = searchParams.get("status") || ""
  const currentLimit = searchParams.get("limit") || "25"

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value) {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    params.set("page", "1") // reset to page 1 on filter

    const queryStr = params.toString()
    const nextUrl = queryStr ? `${pathname}?${queryStr}` : pathname
    startTransition(() => {
      router.push(nextUrl, { scroll: false })
    })
  }

  const resetFilters = () => {
    startTransition(() => {
      router.push(pathname, { scroll: false })
    })
  }

  const hasFilters = Boolean(currentMode || currentStatus || (currentLimit && currentLimit !== "25"))

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-muted/30 border rounded-lg text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-muted-foreground font-medium text-xs">
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          ) : (
            <Filter className="h-3.5 w-3.5" />
          )}
          <span>{isVi ? "Bộ lọc:" : "Filters:"}</span>
        </div>

        {/* Mode filter */}
        <select
          value={currentMode}
          onChange={(e) => updateParam("mode", e.target.value)}
          aria-label={isVi ? "Chế độ crawl" : "Crawl mode"}
          className="h-8 px-2.5 py-1 text-xs rounded-md border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="">{isVi ? "Tất cả chế độ" : "All Modes"}</option>
          {CRAWL_MODES.map((m) => (
            <option key={m} value={m}>
              {m.replace(/_/g, " ")}
            </option>
          ))}
        </select>

        {/* Status filter */}
        <select
          value={currentStatus}
          onChange={(e) => updateParam("status", e.target.value)}
          aria-label={isVi ? "Trạng thái batch" : "Batch status"}
          className="h-8 px-2.5 py-1 text-xs rounded-md border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary capitalize"
        >
          <option value="">{isVi ? "Tất cả trạng thái" : "All Statuses"}</option>
          {CRAWL_RUN_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>

        {/* Limit filter */}
        <select
          value={currentLimit}
          onChange={(e) => updateParam("limit", e.target.value)}
          aria-label={isVi ? "Số mục mỗi trang" : "Items per page"}
          className="h-8 px-2.5 py-1 text-xs rounded-md border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="25">25 {isVi ? "mục/trang" : "/ page"}</option>
          <option value="50">50 {isVi ? "mục/trang" : "/ page"}</option>
        </select>
      </div>

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={resetFilters}
          className="h-8 text-xs text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="h-3 w-3 mr-1" />
          {isVi ? "Đặt lại" : "Reset"}
        </Button>
      )}
    </div>
  )
}
