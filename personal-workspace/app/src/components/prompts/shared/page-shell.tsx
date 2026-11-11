import React from "react"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

export type BreadcrumbItem = {
  label: string
  href?: string
}

export function PromptsPageShell({
  breadcrumbs,
  title,
  description,
  actions,
  children,
  className,
}: {
  breadcrumbs?: BreadcrumbItem[]
  title: string
  description?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col min-h-full p-4 md:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full", className)}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumbs" className="flex items-center space-x-1 text-sm text-muted-foreground">
          {breadcrumbs.map((item, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />}
              {item.href ? (
                <Link
                  href={item.href}
                  className="hover:text-foreground transition-colors font-medium truncate max-w-xs"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-foreground font-semibold truncate max-w-xs">{item.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">{title}</h1>
          {description && <p className="text-sm md:text-base text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>

      <div className="flex-1 w-full">{children}</div>
    </div>
  )
}
