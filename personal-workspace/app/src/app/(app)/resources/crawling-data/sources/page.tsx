import React from "react"
import Link from "next/link"
import { Layers, Sparkles } from "lucide-react"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { buttonVariants } from "@/components/ui/button"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { listPromptSourcesForViewer } from "@/modules/prompts/data/service"
import { prisma } from "@/server/db"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { SourcesTable } from "@/components/prompts/crawl/sources-table"
import { cn } from "@/lib/utils"

export default async function CrawlSourcesPage() {
  const viewer = await requirePromptsReaderPage()
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  const sourcesResult = await listPromptSourcesForViewer(viewer, prisma)
  const sources = sourcesResult.ok ? sourcesResult.data : []

  const breadcrumbs = [
    { label: dict.nav.resources, href: "/resources" },
    { label: dict.crawling.title, href: "/resources/crawling-data" },
    { label: dict.crawling.sourcesTitle },
  ]

  return (
    <PromptsPageShell
      breadcrumbs={breadcrumbs}
      title={dict.crawling.sourcesTitle}
      description={dict.crawling.sourcesDescription}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/resources/crawling-data/jobs"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Layers className="h-4 w-4 mr-1.5" />
            {isVi ? "Lịch sử Jobs" : "Jobs History"}
          </Link>
          <Link
            href="/resources/prompts"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Sparkles className="h-4 w-4 mr-1.5 text-primary" />
            {isVi ? "Kho Prompt" : "Catalog"}
          </Link>
        </div>
      }
    >
      <SourcesTable
        sources={sources}
        isAdmin={viewer.isAdmin}
        isVi={isVi}
      />
    </PromptsPageShell>
  )
}
