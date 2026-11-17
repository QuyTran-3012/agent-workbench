"use client"
import { copyText } from "@/lib/copy-text"

import { useState } from "react"
import { Code2, ChevronDown, ChevronUp, Copy, Check, Terminal } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LessonCodeExample } from "../types"

type CodeExamplesViewProps = {
  examples: LessonCodeExample[]
}

export function CodeExamplesView({ examples }: CodeExamplesViewProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [copied, setCopied] = useState(false)

  if (!examples || examples.length === 0) return null

  const currentExample = examples[activeIndex] || examples[0]

  const handleCopy = async () => {
    try {
      await copyText(currentExample.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore
    }
  }

  return (
    <section aria-labelledby="code-examples-heading" className="rounded-2xl border bg-card overflow-hidden shadow-xs">
      {/* Header bar with toggle button */}
      <div className="flex items-center justify-between p-4 bg-muted/40 border-b">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 id="code-examples-heading" className="text-sm font-bold text-foreground">
                Ví dụ Code & Cấu hình Thực tế
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-primary/15 text-primary font-semibold">
                {examples.length} ví dụ
              </span>
            </div>
            <p className="text-xs text-muted-foreground hidden sm:block">
              Đoạn mã mẫu, file cấu hình và kỹ thuật triển khai trực quan
            </p>
          </div>
        </div>

        {/* 1 Button View gọn gàng */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 gap-1.5 font-medium cursor-pointer"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
        >
          <span>{isOpen ? "Thu gọn code" : `Xem code minh họa (${examples.length})`}</span>
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      {/* Expandable Code Area */}
      {isOpen && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Tabs for switching examples if more than 1 */}
          {examples.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {examples.map((ex, idx) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer min-h-8 ${
                    activeIndex === idx
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground border-border"
                  }`}
                >
                  {ex.title}
                </button>
              ))}
            </div>
          )}

          {/* Current Example Display */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5 font-mono">
                <Terminal className="h-3.5 w-3.5 text-primary" />
                <span className="font-semibold text-foreground">{currentExample.title}</span>
                <span>({currentExample.language})</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={handleCopy}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="text-emerald-500">Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Sao chép</span>
                  </>
                )}
              </Button>
            </div>

            {/* Code Block Container */}
            <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
              <pre className="p-4 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
                <code>{currentExample.code}</code>
              </pre>
            </div>

            {/* Explanation or caption */}
            {(currentExample.caption || currentExample.explanation) && (
              <p className="text-xs text-muted-foreground leading-relaxed pt-1 italic">
                💡 {currentExample.explanation || currentExample.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
