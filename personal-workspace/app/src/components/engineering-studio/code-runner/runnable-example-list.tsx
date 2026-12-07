"use client"

import React from "react"
import { Code2 } from "lucide-react"

import { dictionaries, type Locale } from "@/lib/i18n"
import type { RunnableExample } from "@/modules/engineering-studio/examples/schema"
import { RunnableExampleCard } from "./runnable-example"

export interface RunnableExampleListProps {
  examples: RunnableExample[]
  locale?: Locale
}

export function RunnableExampleList({
  examples,
  locale = "vi",
}: RunnableExampleListProps) {
  const t = dictionaries[locale].engineeringStudio

  if (!examples || examples.length === 0) {
    return null
  }

  return (
    <section className="space-y-4 mb-8" aria-label={t.runner.title}>
      <div className="flex items-center gap-2 border-b border-border/60 pb-2">
        <Code2 className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-lg font-bold tracking-tight text-foreground md:text-xl">
            {t.runner.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t.runner.description}
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {examples.map((example) => (
          <RunnableExampleCard
            key={example.id}
            example={example}
            locale={locale}
          />
        ))}
      </div>
    </section>
  )
}
