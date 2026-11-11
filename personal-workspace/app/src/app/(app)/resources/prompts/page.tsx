import React from "react"
import Link from "next/link"
import { AlertCircle, RefreshCw, Sparkles } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { PaginationControl } from "@/components/prompts/shared/pagination"
import { formatPromptNumber } from "@/components/prompts/shared/format-date"
import { PromptCard } from "@/components/prompts/catalog/prompt-card"
import { PromptFilterBar } from "@/components/prompts/catalog/prompt-filter-bar"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { listPromptsForViewer } from "@/modules/prompts/data/service"
import type {
  ContentStatus,
  NormalizedPromptType,
  PromptListQuery,
  PromptMediaFilter,
  PromptSort,
  PromptSourceKey,
} from "@/modules/prompts/data/types"

export type PromptsPageProps = {
  searchParams: Promise<{
    q?: string
    source?: string
    type?: string
    model?: string
    category?: string
    tag?: string
    quality?: string
    hasMedia?: string
    sort?: string
    page?: string
    limit?: string
  }>
}

export default async function PromptsCatalogPage(props: PromptsPageProps) {
  // 1. Authorize viewer
  const viewer = await requirePromptsReaderPage()

  // 2. Resolve locale & dictionary
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  // 3. Parse search parameters
  const params = await props.searchParams

  const q = params.q?.trim() || undefined
  const source = params.source?.trim() || undefined
  const type = params.type?.trim() || undefined
  const model = params.model?.trim() || undefined
  const category = params.category?.trim() || undefined
  const tag = params.tag?.trim() || undefined
  const quality = params.quality?.trim() || undefined
  const hasMedia = params.hasMedia?.trim() || undefined
  const sort = params.sort?.trim() || undefined
  const pageNum = Math.max(1, Number(params.page) || 1)
  const limitNum = params.limit === "50" ? 50 : 25

  // Map sort option
  let sortOption: PromptSort = "first_seen_desc"
  if (sort === "newest") {
    sortOption = "first_seen_desc"
  } else if (sort === "oldest") {
    sortOption = "source_created_desc"
  } else if (sort === "title") {
    sortOption = "title_asc"
  } else if (sort === "last_seen_desc" || sort === "first_seen_desc" || sort === "source_created_desc" || sort === "title_asc") {
    sortOption = sort
  }

  // Map mediaFilter
  let mediaFilter: PromptMediaFilter = "all"
  if (hasMedia === "with_media") {
    mediaFilter = "has_local"
  } else if (hasMedia === "no_media") {
    mediaFilter = "none"
  } else if (
    hasMedia === "all" ||
    hasMedia === "has_local" ||
    hasMedia === "ready" ||
    hasMedia === "pending" ||
    hasMedia === "missing" ||
    hasMedia === "failed" ||
    hasMedia === "none"
  ) {
    mediaFilter = hasMedia as PromptMediaFilter
  }

  // Map query for service
  const query: PromptListQuery = {
    q,
    sources: source ? (source as PromptSourceKey) : undefined,
    types: type ? (type as NormalizedPromptType) : undefined,
    models: model ? [model] : undefined,
    categories: category ? [category] : undefined,
    tags: tag ? [tag] : undefined,
    contentStatuses: quality ? (quality as ContentStatus) : undefined,
    mediaFilter,
    sort: sortOption,
    page: pageNum,
    pageSize: limitNum,
  }

  // 4. Query prompts from service
  const result = await listPromptsForViewer(viewer, query)

  const items = result.ok ? result.data.items : []
  const totalItems = result.ok ? result.data.total : 0
  const currentPage = result.ok ? result.data.page : pageNum
  const pageSize = result.ok ? result.data.pageSize : limitNum

  const searchParamsRecord: Record<string, string | undefined> = {
    q,
    source,
    type,
    model,
    category,
    tag,
    quality,
    hasMedia,
    sort,
    limit: String(pageSize),
  }

  return (
    <PromptsPageShell
      breadcrumbs={[
        { label: dict.nav.resources, href: "/resources" },
        { label: dict.prompts.catalogTitle },
      ]}
      title={dict.prompts.catalogTitle}
      description={dict.prompts.catalogDescription}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/resources/crawling-data"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
          >
            <RefreshCw className="h-4 w-4 text-muted-foreground" />
            <span>{dict.crawling.title}</span>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Filter & Search Bar */}
        <PromptFilterBar
          currentParams={searchParamsRecord}
          locale={locale}
          dict={dict.prompts}
        />

        {/* Results Info */}
        <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
          <span>
            {isVi ? (
              <>
                Tổng số{" "}
                <span className="font-semibold text-foreground">
                  {formatPromptNumber(totalItems, true)}
                </span>{" "}
                prompt
              </>
            ) : (
              <>
                Total{" "}
                <span className="font-semibold text-foreground">
                  {formatPromptNumber(totalItems, false)}
                </span>{" "}
                prompts
              </>
            )}
          </span>
        </div>

        {/* Catalog Grid or Empty State */}
        {!result.ok ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center space-y-2">
            <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
            <p className="text-sm font-medium text-destructive">
              {isVi
                ? "Không thể tải dữ liệu kho prompt. Vui lòng thử lại sau."
                : "Unable to load prompt catalog. Please try again later."}
            </p>
          </div>
        ) : items.length === 0 ? (
          /* Empty State thật, không bịa dữ liệu */
          <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center flex flex-col items-center justify-center space-y-3 min-h-[300px]">
            <div className="rounded-full bg-muted p-4 text-muted-foreground">
              <Sparkles className="h-8 w-8" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-lg font-bold text-foreground">
                {dict.prompts.emptyTitle}
              </h3>
              <p className="text-sm text-muted-foreground">
                {dict.prompts.emptyDescription}
              </p>
            </div>
            {(q || source || type || quality || hasMedia || model) && (
              <Link
                href="/resources/prompts"
                scroll={false}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-2")}
              >
                {isVi ? "Xóa bộ lọc tìm kiếm" : "Clear all filters"}
              </Link>
            )}
          </div>
        ) : (
          /* Prompts Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5 min-h-[300px]">
            {items.map((item) => (
              <PromptCard
                key={item.id}
                item={item}
                locale={locale}
                copyLabel={dict.prompts.copyPrompt}
                copiedLabel={dict.prompts.copied}
                viewDetailLabel={isVi ? "Xem chi tiết" : "View detail"}
                detectedAtLabel={dict.prompts.detectedAt}
              />
            ))}
          </div>
        )}

        {/* Pagination Control */}
        {totalItems > 0 && (
          <PaginationControl
            currentPage={currentPage}
            pageSize={pageSize}
            totalItems={totalItems}
            baseUrl="/resources/prompts"
            searchParamsRecord={searchParamsRecord}
            isVi={isVi}
          />
        )}
      </div>
    </PromptsPageShell>
  )
}
