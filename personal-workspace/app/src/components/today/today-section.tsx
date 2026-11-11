"use client"

import { AlertCircle, RotateCcw } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export type TodaySectionProps = {
  title: string
  icon?: React.ReactNode
  badge?: string | number
  viewAllHref?: string
  viewAllLabel?: string
  error?: string | null
  errorTitle?: string
  errorRetryLabel?: string
  emptyMessage?: string
  emptyAction?: {
    label: string
    href?: string
    onClick?: () => void
  }
  children?: React.ReactNode
  className?: string
}

export function TodaySection({
  title,
  icon,
  badge,
  viewAllHref,
  viewAllLabel,
  error,
  errorTitle = "Lỗi tải dữ liệu",
  errorRetryLabel = "Thử lại",
  emptyMessage,
  emptyAction,
  children,
  className,
}: TodaySectionProps) {
  return (
    <Card className={cn("rounded-xl border border-border bg-card", className)}>
      <CardHeader className="flex flex-row items-center justify-between pb-3 pt-4 px-4 sm:px-5 border-b border-border/60">
        <div className="flex items-center gap-2">
          {icon ? (
            <span className="text-muted-foreground" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          <h2 className="text-sm font-bold tracking-tight text-foreground uppercase">
            {title}
          </h2>
          {badge !== undefined && badge !== null ? (
            <span className="rounded-md border border-border/80 bg-muted/60 px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {badge}
            </span>
          ) : null}
        </div>

        {viewAllHref && viewAllLabel ? (
          <Link
            href={viewAllHref}
            className="text-xs font-semibold text-primary hover:underline hover:text-primary/80 transition-colors"
          >
            {viewAllLabel} &rarr;
          </Link>
        ) : null}
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        {error ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{errorTitle}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
              className="h-7 border-destructive/40 bg-background px-2.5 text-xs text-foreground hover:bg-muted shrink-0"
            >
              <RotateCcw className="size-3 mr-1" />
              {errorRetryLabel}
            </Button>
          </div>
        ) : emptyMessage ? (
          <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-muted-foreground gap-3">
            <p className="max-w-md leading-relaxed">{emptyMessage}</p>
            {emptyAction ? (
              emptyAction.href ? (
                <Link
                  href={emptyAction.href}
                  className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
                >
                  {emptyAction.label}
                </Link>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={emptyAction.onClick}
                  className="h-8 text-xs font-medium"
                >
                  {emptyAction.label}
                </Button>
              )
            ) : null}
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}
