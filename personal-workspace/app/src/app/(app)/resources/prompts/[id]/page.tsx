import React from "react"
import { notFound } from "next/navigation"
import {
  AlertTriangle,
  Clock,
  Cpu,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  Tag,
  User,
} from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PromptsPageShell } from "@/components/prompts/shared/page-shell"
import { SourceBadge, TypeBadge } from "@/components/prompts/shared/prompt-badges"
import { formatPromptDateTime } from "@/components/prompts/shared/format-date"
import { PromptAdminOverrideForm } from "@/components/prompts/catalog/prompt-admin-override-form"
import { PromptCopyButton } from "@/components/prompts/catalog/prompt-copy-button"
import { PromptMediaGallery } from "@/components/prompts/catalog/prompt-media-gallery"
import { PromptRevisionsList } from "@/components/prompts/catalog/prompt-revisions-list"
import { PromptUserStateForm } from "@/components/prompts/catalog/prompt-user-state-form"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { requirePromptsReaderPage } from "@/modules/prompts/access"
import { getPromptDetailForViewer } from "@/modules/prompts/data/service"

export type PromptDetailPageProps = {
  params: Promise<{ id: string }>
}

export default async function PromptDetailPage(props: PromptDetailPageProps) {
  // 1. Authorize viewer
  const viewer = await requirePromptsReaderPage()

  // 2. Resolve params
  const { id } = await props.params
  if (!id) {
    notFound()
  }

  // 3. Resolve locale & dictionary
  const locale = await getLocale()
  const dict = dictionaries[locale]
  const isVi = locale === "vi"

  // 4. Query prompt detail
  const res = await getPromptDetailForViewer(viewer, id)
  if (!res.ok || !res.data) {
    notFound()
  }

  const detail = res.data
  const currentRev = detail.currentRevision
  const promptVerbatim = currentRev?.promptText ?? ""
  const isArchived = Boolean(detail.archivedAt)

  // Format dates
  const detectedDate = detail.firstSeenAt
    ? formatPromptDateTime(detail.firstSeenAt, isVi)
    : null
  const publishedDate = detail.sourceCreatedAt
    ? formatPromptDateTime(detail.sourceCreatedAt, isVi)
    : null
  const lastScrapedDate = detail.lastSeenAt
    ? formatPromptDateTime(detail.lastSeenAt, isVi)
    : null

  // Word count & Char count
  const charCount = promptVerbatim.length
  const wordCount = promptVerbatim.trim() ? promptVerbatim.trim().split(/\s+/).length : 0

  return (
    <PromptsPageShell
      breadcrumbs={[
        { label: dict.nav.resources, href: "/resources" },
        { label: dict.prompts.catalogTitle, href: "/resources/prompts" },
        { label: detail.displayTitle },
      ]}
      title={detail.displayTitle}
      description={detail.promptExcerpt}
      actions={
        <div className="flex items-center gap-2">
          {detail.canonicalUrl && (
            <a
              href={detail.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
            >
              <ExternalLink className="h-4 w-4" />
              <span>{dict.prompts.openSource}</span>
            </a>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {/* Archive Banner if archived */}
        {isArchived && (
          <div className="flex items-center gap-2.5 p-3.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-sm">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {isVi
                ? "Prompt này đã được lưu trữ (archived). Nó không hiển thị trong danh sách mặc định nhưng dữ liệu và lịch sử vẫn được bảo tồn toàn vẹn."
                : "This prompt has been archived. It is hidden from default listings, but its provenance and revisions remain fully preserved."}
            </span>
          </div>
        )}

        {/* SECTION 1: VERBATIM PROMPT (Prominent code box with copy) */}
        <Card className="border border-border/80 shadow-xs overflow-hidden">
          <CardHeader className="bg-muted/30 pb-3 border-b">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <CardTitle className="text-base font-semibold">
                  {isVi ? "Nội dung Prompt nguyên văn" : "Verbatim Prompt Text"}
                </CardTitle>
                <span className="text-xs text-muted-foreground font-mono">
                  ({wordCount} {isVi ? "từ" : "words"}, {charCount} {isVi ? "ký tự" : "chars"})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <PromptCopyButton
                  text={promptVerbatim}
                  label={dict.prompts.copyPrompt}
                  copiedLabel={dict.prompts.copied}
                  variant="default"
                  size="sm"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <pre className="p-4 md:p-6 bg-muted/20 font-mono text-sm leading-relaxed whitespace-pre-wrap break-words select-text text-foreground max-h-[500px] overflow-auto">
              {promptVerbatim}
            </pre>

            {currentRev?.description && (
              <div className="p-4 border-t bg-muted/10 text-xs text-muted-foreground italic">
                <span className="font-semibold">{isVi ? "Mô tả nguồn: " : "Description: "}</span>
                {currentRev.description}
              </div>
            )}
          </CardContent>
        </Card>

        {/* SECTION 2: PROVENANCE & METADATA GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Metadata Card 1: Provenance & Origin */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Globe className="h-4 w-4 text-primary" />
                <span>{dict.prompts.provenance}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{isVi ? "Nguồn dữ liệu" : "Source"}</span>
                <SourceBadge source={detail.sourceKey} />
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{isVi ? "ID gốc tại site" : "Source Identity"}</span>
                <span className="font-mono font-medium truncate max-w-[180px]" title={detail.sourceIdentity}>
                  {detail.sourceIdentity}
                </span>
              </div>

              {detail.legacyId && (
                <div className="flex items-center justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">{isVi ? "Legacy ID" : "Legacy ID"}</span>
                  <span className="font-mono text-muted-foreground truncate max-w-[180px]">
                    {detail.legacyId}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{isVi ? "Trang gốc" : "Canonical URL"}</span>
                <a
                  href={detail.canonicalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline font-medium truncate max-w-[180px]"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate">{detail.canonicalUrl}</span>
                </a>
              </div>

              {/* Author info */}
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{dict.prompts.author}</span>
                {detail.authorName ? (
                  detail.authorUrl ? (
                    <a
                      href={detail.authorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline font-medium truncate max-w-[180px]"
                    >
                      <User className="h-3 w-3 shrink-0" />
                      <span className="truncate">{detail.authorName}</span>
                    </a>
                  ) : (
                    <span className="font-medium inline-flex items-center gap-1">
                      <User className="h-3 w-3 text-muted-foreground" />
                      <span>{detail.authorName}</span>
                    </span>
                  )
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </div>

              {/* License / Copyright info */}
              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground">{isVi ? "Bản quyền / Giấy phép" : "License / Rights"}</span>
                <span className="text-muted-foreground font-medium">
                  {typeof currentRev?.rawMetadata?.license === "string"
                    ? currentRev.rawMetadata.license
                    : isVi
                    ? "Bảo tồn theo nguồn crawl"
                    : "Preserved from source"}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Metadata Card 2: AI Classification & Models */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Cpu className="h-4 w-4 text-primary" />
                <span>{isVi ? "Mô hình & Phân loại AI" : "AI Models & Type"}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{isVi ? "Loại nội dung chuẩn" : "Normalized Type"}</span>
                <TypeBadge type={detail.normalizedType} />
              </div>

              {detail.sourceType && detail.sourceType !== detail.normalizedType && (
                <div className="flex items-center justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">{isVi ? "Loại tại nguồn" : "Source Type"}</span>
                  <span className="font-mono text-muted-foreground">{detail.sourceType}</span>
                </div>
              )}

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{isVi ? "Model chuẩn hóa" : "Normalized Model"}</span>
                <span className="font-semibold text-foreground">
                  {detail.normalizedModel ?? "-"}
                </span>
              </div>

              {detail.sourceModel && detail.sourceModel !== detail.normalizedModel && (
                <div className="flex items-center justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">{isVi ? "Model tại nguồn" : "Source Model"}</span>
                  <span className="font-mono text-muted-foreground">{detail.sourceModel}</span>
                </div>
              )}

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{dict.prompts.contentStatus}</span>
                <span
                  className={cn(
                    "font-semibold px-2 py-0.5 rounded text-[11px] capitalize",
                    detail.contentStatus === "valid"
                      ? "bg-green-500/10 text-green-700 dark:text-green-300"
                      : detail.contentStatus === "incomplete"
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "bg-blue-500/10 text-blue-700 dark:text-blue-300"
                  )}
                >
                  {detail.contentStatus.replace(/_/g, " ")}
                </span>
              </div>

              {detail.contentWarnings && detail.contentWarnings.length > 0 && (
                <div className="py-1">
                  <span className="text-amber-600 dark:text-amber-400 font-medium block mb-1">
                    {isVi ? "Cảnh báo nội dung:" : "Content warnings:"}
                  </span>
                  <ul className="list-disc list-inside text-muted-foreground space-y-0.5 text-[11px]">
                    {detail.contentWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Metadata Card 3: Timestamps & Collection */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <span>{isVi ? "Thời gian & Bộ sưu tập" : "Timeline & Pack"}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{dict.prompts.detectedAt}</span>
                <span className="font-medium">{detectedDate ?? "-"}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{dict.prompts.publishedAt}</span>
                <span className="font-medium">{publishedDate ?? "-"}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50">
                <span className="text-muted-foreground">{isVi ? "Lần crawl gần nhất" : "Last Seen At"}</span>
                <span className="font-medium">{lastScrapedDate ?? "-"}</span>
              </div>

              {detail.collection && (
                <div className="py-1 space-y-1">
                  <span className="text-muted-foreground flex items-center gap-1 font-medium">
                    <FolderTree className="h-3 w-3" />
                    <span>{isVi ? "Bộ sưu tập (Pack)" : "Collection Pack"}</span>
                  </span>
                  <div className="p-2 rounded bg-muted/40 text-[11px] space-y-1">
                    <p className="font-semibold text-foreground">{detail.collection.title}</p>
                    {detail.collection.childKey && (
                      <p className="font-mono text-muted-foreground">
                        Key: {detail.collection.childKey}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* SECTION 3: TAXONOMY (Categories & Tags) */}
        {((detail.categories && detail.categories.length > 0) ||
          (detail.tags && detail.tags.length > 0)) && (
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Tag className="h-4 w-4 text-primary" />
                <span>{isVi ? "Danh mục & Thẻ phân loại" : "Taxonomy"}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {detail.categories && detail.categories.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {dict.prompts.categories}:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.categories.map((c) => (
                      <span
                        key={c.id}
                        className="inline-flex items-center rounded-md bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-xs font-medium"
                      >
                        {c.name}
                        {c.isManual && (
                          <span className="ml-1 text-[10px] opacity-70" title="Manual taxonomy">
                            *
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detail.tags && detail.tags.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {dict.prompts.tags}:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.tags.map((t) => (
                      <span
                        key={t.id}
                        className="inline-flex items-center rounded-md bg-muted text-muted-foreground border px-2 py-0.5 text-xs font-medium"
                      >
                        #{t.name}
                        {t.isManual && (
                          <span className="ml-1 text-[10px] opacity-70" title="Manual taxonomy">
                            *
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* SECTION 4: MEDIA GALLERY */}
        <PromptMediaGallery
          media={currentRev?.media ?? []}
          locale={locale}
          title={dict.prompts.gallery}
        />

        {/* SECTION 5: REVISION HISTORY */}
        <PromptRevisionsList
          revisions={detail.revisions}
          currentVersion={detail.currentRevisionNumber}
          locale={locale}
          title={dict.prompts.revisions}
        />

        {/* SECTION 6: PERSONAL USER STATE (Notes & Favorite) */}
        <PromptUserStateForm
          promptId={detail.id}
          initialState={detail.userState}
          locale={locale}
          dict={dict.prompts}
        />

        {/* SECTION 7: ADMIN OVERRIDE (Only visible if viewer.isAdmin) */}
        {viewer.isAdmin && (
          <PromptAdminOverrideForm
            promptId={detail.id}
            override={detail.override}
            isArchived={isArchived}
            categories={detail.categories}
            tags={detail.tags}
            locale={locale}
            dict={dict.prompts}
          />
        )}
      </div>
    </PromptsPageShell>
  )
}
