"use client"

import type { VisualDiagram } from "../types"
import { ArrowRight, Network, Layers, GitMerge } from "lucide-react"

type VisualDiagramProps = {
  diagram: VisualDiagram
}

export function VisualDiagramComponent({ diagram }: VisualDiagramProps) {
  const getIcon = () => {
    switch (diagram.type) {
      case "architecture":
        return <Layers className="h-4 w-4 text-primary" />
      case "layers":
        return <GitMerge className="h-4 w-4 text-primary" />
      default:
        return <Network className="h-4 w-4 text-primary" />
    }
  }

  return (
    <section aria-labelledby="diagram-heading" className="space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {getIcon()}
          <h3 id="diagram-heading" className="text-foreground font-semibold text-base">
            {diagram.title}
          </h3>
        </div>
        {diagram.subtitle && (
          <span className="text-xs text-muted-foreground hidden sm:inline-block">
            {diagram.subtitle}
          </span>
        )}
      </div>

      {/* Desktop view (Horizontal flow / Grid with arrows) */}
      <div className="hidden lg:block bg-muted/20 border rounded-2xl p-5 overflow-x-auto">
        <div className="flex items-stretch gap-2 min-w-full">
          {diagram.steps.map((step, idx) => {
            const isLast = idx === diagram.steps.length - 1
            return (
              <div key={step.step} className="flex items-center flex-1 min-w-[170px]">
                <div className="flex-1 h-full flex flex-col justify-between bg-card border rounded-xl p-3.5 shadow-xs hover:border-primary/50 transition-colors">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="flex items-center justify-center h-6 w-6 rounded-full bg-primary/10 text-primary font-bold text-xs shrink-0 font-mono">
                        {step.step}
                      </span>
                      {step.badge && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground border">
                          {step.badge}
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-bold text-foreground leading-snug line-clamp-2">
                      {step.label}
                    </h4>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed mt-2 pt-2 border-t border-border/50">
                    {step.detail}
                  </p>
                </div>

                {!isLast && (
                  <div className="px-1.5 text-muted-foreground/60 shrink-0">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Mobile & Tablet view (Vertical Connected Stepper) */}
      <div className="lg:hidden bg-muted/20 border rounded-2xl p-4 sm:p-5 space-y-3">
        {diagram.steps.map((step, idx) => {
          const isLast = idx === diagram.steps.length - 1
          return (
            <div key={step.step} className="flex gap-3">
              {/* Stepper left bar */}
              <div className="flex flex-col items-center">
                <span className="flex items-center justify-center h-7 w-7 rounded-full bg-primary text-primary-foreground font-bold text-xs shrink-0 font-mono shadow-xs">
                  {step.step}
                </span>
                {!isLast && (
                  <div className="w-0.5 flex-1 bg-border/80 my-1 min-h-[30px]" />
                )}
              </div>

              {/* Step content */}
              <div className="flex-1 bg-card border rounded-xl p-3.5 space-y-1.5 shadow-xs mb-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs sm:text-sm font-bold text-foreground">
                    {step.label}
                  </h4>
                  {step.badge && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border">
                      {step.badge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {step.detail}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
