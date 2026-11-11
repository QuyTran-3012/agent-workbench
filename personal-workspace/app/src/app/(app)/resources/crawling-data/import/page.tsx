import React from "react"
import Link from "next/link"
import { Sliders, Sparkles } from "lucide-react"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { buttonVariants } from "@/components/ui/button"
import { requirePromptsAdminPage } from "@/modules/prompts/access"
import { generateAndPersistLegacyImportPreview } from "@/modules/prompts/import/manifest"
import type { PromptSourceKey } from "@/modules/prompts/data/types"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { LegacyImportClient } from "@/components/prompts/crawl/legacy-import-client"
import { cn } from "@/lib/utils"

export default async function LegacyImportPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  // Strict admin guard: only admins may access legacy import page
  await requirePromptsAdminPage()

  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  const resolvedSearchParams = await searchParams
  const validSources: PromptSourceKey[] = [
    "meigen",
    "prompthero",
    "prompts-chat",
    "youmind",
  ]

  const sourceParam = resolvedSearchParams.source
  const initialSourceKey: PromptSourceKey =
    typeof sourceParam === "string" && (validSources as string[]).includes(sourceParam)
      ? (sourceParam as PromptSourceKey)
      : "meigen"

  // Prefetch and persist initial dry-run preview DTO for the selected source
  const initialDryRun = await generateAndPersistLegacyImportPreview(
    initialSourceKey
  ).catch(() => null)

  const breadcrumbs = [
    { label: dict.nav.resources, href: "/resources" },
    { label: dict.crawling.title, href: "/resources/crawling-data" },
    { label: dict.crawling.importTitle },
  ]

  return (
    <PromptsPageShell
      breadcrumbs={breadcrumbs}
      title={dict.crawling.importTitle}
      description={dict.crawling.importDescription}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/resources/crawling-data/sources"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Sliders className="h-4 w-4 mr-1.5" />
            {isVi ? "Cấu hình nguồn" : "Sources"}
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
      <div className="space-y-6">
        <LegacyImportClient
          initialSourceKey={initialSourceKey}
          initialDryRun={initialDryRun}
          isVi={isVi}
        />
      </div>
    </PromptsPageShell>
  )
}
