import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

// Helper to remove React 19 SSR comment markers <!-- -->
function cleanHtml(html: string): string {
  return html.replace(/<!--.*?-->/g, "")
}

// Mock Next.js navigation hooks
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/resources/prompts",
  useSearchParams: () => new URLSearchParams(),
}))

// Mock Catalog Server Actions
vi.mock("@/components/prompts/catalog/actions", () => ({
  toggleFavoriteAction: vi.fn().mockResolvedValue({ success: true }),
  savePromptNoteAction: vi.fn().mockResolvedValue({ success: true }),
  archivePromptAction: vi.fn().mockResolvedValue({ success: true }),
  restorePromptAction: vi.fn().mockResolvedValue({ success: true }),
  savePromptOverrideAction: vi.fn().mockResolvedValue({ success: true }),
  clearPromptOverrideAction: vi.fn().mockResolvedValue({ success: true }),
  savePromptTaxonomyAction: vi.fn().mockResolvedValue({ success: true }),
}))

// Mock Crawl Server Actions
vi.mock("@/components/prompts/crawl/crawl-actions", () => ({
  triggerCrawlAction: vi.fn().mockResolvedValue({ ok: true, data: { batchId: "batch-mock-123" } }),
  cancelCrawlBatchAction: vi.fn().mockResolvedValue({ ok: true }),
  retryFailedWorkItemsAction: vi.fn().mockResolvedValue({ ok: true }),
  retryAllBatchErrorsAction: vi.fn().mockResolvedValue({ ok: true }),
  togglePromptSourceAction: vi.fn().mockResolvedValue({ ok: true }),
  updatePromptSourceScheduleAction: vi.fn().mockResolvedValue({ ok: true }),
  runLegacyImportDryRunAction: vi.fn().mockResolvedValue({ ok: true }),
  executeLegacyImportAction: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      batchId: "batch-mock-import",
      manifestId: "manifest-mock-1",
      totalItems: 10,
      status: "created",
    },
  }),
  confirmLegacyImportAction: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      batchId: "batch-mock-import",
      manifestId: "manifest-mock-1",
      totalItems: 10,
      status: "created",
    },
  }),
}))

// Import Catalog Components
import { PromptFilterBar } from "@/components/prompts/catalog/prompt-filter-bar"
import { PaginationControl } from "@/components/prompts/shared/pagination"
import { PromptCard } from "@/components/prompts/catalog/prompt-card"
import { PromptCopyButton } from "@/components/prompts/catalog/prompt-copy-button"
import { PromptMediaGallery } from "@/components/prompts/catalog/prompt-media-gallery"
import { PromptRevisionsList } from "@/components/prompts/catalog/prompt-revisions-list"
import { PromptUserStateForm } from "@/components/prompts/catalog/prompt-user-state-form"
import { PromptAdminOverrideForm } from "@/components/prompts/catalog/prompt-admin-override-form"

// Import Crawl Components
import { WorkerStatusCard } from "@/components/prompts/crawl/worker-status-card"
import { SourceOverviewCards } from "@/components/prompts/crawl/source-overview-cards"
import { SourcesTable } from "@/components/prompts/crawl/sources-table"
import { JobsTable } from "@/components/prompts/crawl/jobs-table"
import { JobsFilterBar } from "@/components/prompts/crawl/jobs-filter-bar"
import { JobDetailHeader } from "@/components/prompts/crawl/job-detail-header"
import { JobSourceRunsTable } from "@/components/prompts/crawl/job-source-runs-table"
import { JobFailedItemsTable } from "@/components/prompts/crawl/job-failed-items-table"
import { JobEventsLog } from "@/components/prompts/crawl/job-events-log"
import { LegacyImportClient } from "@/components/prompts/crawl/legacy-import-client"

// Import types
import type { PromptSummaryDTO, PromptMediaDTO, PromptRevisionDTO } from "@/modules/prompts/data/types"
import type { PromptSourceDTO } from "@/modules/prompts/data/sources"
import type { CrawlBatchDetailResult, CrawlBatchSummaryItem } from "@/modules/prompts/jobs/queries"

// Mock Dictionaries for Vietnamese & English
const dictVi = {
  searchPlaceholder: "Tìm kiếm theo tiêu đề hoặc nội dung prompt...",
  allSources: "Tất cả nguồn",
  allTypes: "Tất cả loại",
  allModels: "Tất cả model",
  allQualities: "Tất cả chất lượng",
  hasMedia: "Có media",
  noMedia: "Không có media",
  perPage: "Số mục / trang",
  personalNotes: "Ghi chú cá nhân",
  notesPlaceholder: "Ghi chú riêng tư chỉ bạn nhìn thấy...",
  saveNotes: "Lưu ghi chú",
  favorite: "Yêu thích",
  favorited: "Đã yêu thích",
  unfavorited: "Bỏ yêu thích",
  adminOverride: "Ghi đè của Admin",
  archivePrompt: "Lưu trữ prompt",
  restorePrompt: "Khôi phục prompt",
}

const dictEn = {
  searchPlaceholder: "Search by title or prompt text...",
  allSources: "All sources",
  allTypes: "All types",
  allModels: "All models",
  allQualities: "All qualities",
  hasMedia: "Has media",
  noMedia: "No media",
  perPage: "Items / page",
  personalNotes: "Personal notes",
  notesPlaceholder: "Private notes only visible to you...",
  saveNotes: "Save notes",
  favorite: "Favorite",
  favorited: "Favorited",
  unfavorited: "Unfavorite",
  adminOverride: "Admin Override",
  archivePrompt: "Archive",
  restorePrompt: "Restore",
}

// Helpers to create fully-typed test mock DTOs
function createMockMedia(overrides: Partial<PromptMediaDTO> = {}): PromptMediaDTO {
  return {
    id: "med-1",
    mediaKey: "hero-shot-01.jpg",
    role: "image",
    position: 0,
    assetId: "sha256-abc123image",
    storageKey: "prompts/meigen/2026/11/sha256-abc123image.jpg",
    mediaUrl: "/api/prompts/media/sha256-abc123image",
    remoteUrl: "https://meigen.ai/cdn/hero-shot-01.jpg",
    rawRemoteUrl: null,
    cdnOriginalUrl: "https://meigen.ai/cdn/hero-shot-01.jpg",
    legacyRelativePath: null,
    expectedMime: "image/jpeg",
    mimeType: "image/jpeg",
    byteSize: 2048576,
    status: "ready",
    mappingConfidence: "exact",
    errorMessage: null,
    ...overrides,
  }
}

function createMockRevision(overrides: Partial<PromptRevisionDTO> = {}): PromptRevisionDTO {
  return {
    id: "rev-1",
    version: 1,
    promptText: "A cybernetic feline warrior standing on a neon rooftop.",
    description: "Original scraped version",
    contentHash: "hash-revision-1-sha256-123456",
    contentHashVersion: 1,
    sourceCreatedAt: "2026-11-10T12:00:00.000Z",
    sourceCreatedAtRaw: null,
    sourceUpdatedAt: null,
    sourceUpdatedAtRaw: null,
    scrapedAt: "2026-11-10T12:00:00.000Z",
    batchId: null,
    createdAt: "2026-11-10T12:00:00.000Z",
    ...overrides,
  }
}

function createMockPromptSummary(overrides: Partial<PromptSummaryDTO> = {}): PromptSummaryDTO {
  return {
    id: "prompt-uuid-001",
    sourceId: "src-1",
    sourceKey: "meigen",
    sourceName: "MeiGen",
    sourceIdentity: "meigen:1001",
    identityKind: "site_id",
    identityReviewStatus: "ok",
    legacyId: null,
    canonicalUrl: "https://meigen.ai/p/1001",
    slug: "cyberpunk-samurai-cat-001",
    displayTitle: "Cyberpunk Samurai Cat in Neon City",
    rawTitle: "Cyberpunk Samurai Cat in Neon City",
    titleGenerated: false,
    sourceType: "video",
    autoNormalizedType: "video",
    normalizedType: "video",
    sourceModel: "midjourney-v6",
    autoNormalizedModel: "Midjourney v6.1",
    normalizedModel: "Midjourney v6.1",
    language: "en",
    authorName: "artist_zero",
    promptExcerpt: "A cybernetic feline warrior standing on a neon-lit rooftop in Neo-Tokyo, ultra detailed 8k.",
    contentStatus: "valid",
    contentWarnings: [],
    mediaSummaryStatus: "ready",
    hasLocalMedia: true,
    currentRevisionNumber: 1,
    currentContentHash: "hash-001",
    sourceCreatedAt: "2026-11-09T10:00:00.000Z",
    firstSeenAt: "2026-11-10T12:00:00.000Z",
    isBaselineImport: false,
    lastSeenAt: "2026-11-11T08:00:00.000Z",
    archivedAt: null,
    hasOverride: false,
    categories: [{ id: "cat-1", slug: "anime", name: "Anime", isManual: false }],
    tags: [{ id: "tag-1", slug: "cyberpunk", name: "Cyberpunk", isManual: false }],
    thumbnail: createMockMedia({
      id: "asset-thumb-01",
      role: "thumbnail",
      assetId: "asset-sha256-thumbnail-01",
      mediaUrl: "/api/prompts/media/asset-sha256-thumbnail-01",
    }),
    userState: {
      isFavorite: true,
      favoritedAt: "2026-11-10T12:00:00.000Z",
      note: "Great prompt for video backgrounds",
      noteUpdatedAt: "2026-11-10T12:00:00.000Z",
    },
    ...overrides,
  }
}

// Mock Sources
const mockSources: PromptSourceDTO[] = [
  {
    id: "src-1",
    key: "meigen",
    name: "MeiGen",
    baseUrl: "https://meigen.ai",
    enabled: true,
    scheduleEnabled: true,
    scheduleCron: null,
    scheduleHour: 6,
    scheduleMinute: 0,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
    downloadImagesOnSync: true,
    cursorUpdatedAt: "2026-11-10T23:00:00.000Z",
    lastCheckedAt: "2026-11-11T06:00:00.000Z",
    lastSuccessfulSyncAt: "2026-11-11T06:05:00.000Z",
    lastNewFoundAt: "2026-11-11T06:02:00.000Z",
    nextRunAt: "2026-11-12T06:00:00.000Z",
    lastErrorSummary: null,
    updatedAt: "2026-11-11T06:05:00.000Z",
  },
  {
    id: "src-2",
    key: "prompthero",
    name: "PromptHero",
    baseUrl: "https://prompthero.com",
    enabled: true,
    scheduleEnabled: true,
    scheduleCron: null,
    scheduleHour: 6,
    scheduleMinute: 15,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
    downloadImagesOnSync: false,
    cursorUpdatedAt: "2026-11-10T23:15:00.000Z",
    lastCheckedAt: "2026-11-11T06:15:00.000Z",
    lastSuccessfulSyncAt: null,
    lastNewFoundAt: null,
    nextRunAt: "2026-11-12T06:15:00.000Z",
    lastErrorSummary: "Cloudflare 403 challenge encountered",
    updatedAt: "2026-11-11T06:16:00.000Z",
  },
  {
    id: "src-3",
    key: "prompts-chat",
    name: "prompts.chat",
    baseUrl: "https://prompts.chat",
    enabled: true,
    scheduleEnabled: false,
    scheduleCron: null,
    scheduleHour: 6,
    scheduleMinute: 30,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
    downloadImagesOnSync: false,
    cursorUpdatedAt: null,
    lastCheckedAt: "2026-11-11T06:30:00.000Z",
    lastSuccessfulSyncAt: "2026-11-11T06:31:00.000Z",
    lastNewFoundAt: "2026-11-11T06:31:00.000Z",
    nextRunAt: null,
    lastErrorSummary: null,
    updatedAt: "2026-11-11T06:31:00.000Z",
  },
  {
    id: "src-4",
    key: "youmind",
    name: "YouMind",
    baseUrl: "https://youmind.com",
    enabled: false,
    scheduleEnabled: false,
    scheduleCron: null,
    scheduleHour: 6,
    scheduleMinute: 45,
    scheduleTimezone: "Asia/Ho_Chi_Minh",
    downloadImagesOnSync: true,
    cursorUpdatedAt: null,
    lastCheckedAt: null,
    lastSuccessfulSyncAt: null,
    lastNewFoundAt: null,
    nextRunAt: null,
    lastErrorSummary: "Source disabled by administrator",
    updatedAt: "2026-11-11T05:00:00.000Z",
  },
]

describe("UI / E2E Prompts Management Test Suite", () => {
  // =========================================================================
  // 1. Catalog Browsing & Filters
  // =========================================================================
  describe("1. Catalog Browsing & Filters", () => {
    it("PromptFilterBar renders search input, clear button, and dropdowns for source/type/quality/media", () => {
      // 1.1 Render with initial query and active filters
      const rawHtmlWithFilters = renderToString(
        <PromptFilterBar
          currentParams={{
            q: "cyberpunk cat",
            source: "meigen",
            type: "image",
            quality: "valid",
            hasMedia: "with_media",
            sort: "newest",
            limit: "50",
          }}
          locale="vi"
          dict={dictVi}
        />
      )
      const htmlWithFilters = cleanHtml(rawHtmlWithFilters)

      // Search text input
      expect(htmlWithFilters).toContain('value="cyberpunk cat"')
      expect(htmlWithFilters).toContain(dictVi.searchPlaceholder)
      expect(htmlWithFilters).toContain('aria-label="Xóa từ khóa tìm kiếm"')

      // Active filter count badge (q, source, type, quality, hasMedia = 5 active filters)
      expect(htmlWithFilters).toContain("Bộ lọc")
      expect(htmlWithFilters).toContain("5")

      // Reset filters button
      expect(htmlWithFilters).toContain("Đặt lại")

      // Source dropdown options
      expect(htmlWithFilters).toContain(dictVi.allSources)
      expect(htmlWithFilters).toContain("MeiGen")
      expect(htmlWithFilters).toContain("PromptHero")
      expect(htmlWithFilters).toContain("prompts.chat")
      expect(htmlWithFilters).toContain("YouMind")

      // Type dropdown options
      expect(htmlWithFilters).toContain(dictVi.allTypes)
      expect(htmlWithFilters).toContain("Image")
      expect(htmlWithFilters).toContain("Video")
      expect(htmlWithFilters).toContain("Text")
      expect(htmlWithFilters).toContain("Skill")

      // Quality dropdown options
      expect(htmlWithFilters).toContain(dictVi.allQualities)
      expect(htmlWithFilters).toContain("Hợp lệ (Valid)")
      expect(htmlWithFilters).toContain("Chưa đủ (Incomplete)")
      expect(htmlWithFilters).toContain("Cần xét duyệt (Needs Review)")

      // Media dropdown options
      expect(htmlWithFilters).toContain(dictVi.hasMedia)
      expect(htmlWithFilters).toContain(dictVi.noMedia)

      // Limit dropdown
      expect(htmlWithFilters).toContain('value="50"')

      // 1.2 Render empty filters in English
      const htmlEmpty = cleanHtml(
        renderToString(
          <PromptFilterBar
            currentParams={{}}
            locale="en"
            dict={dictEn}
          />
        )
      )
      expect(htmlEmpty).toContain(dictEn.searchPlaceholder)
      expect(htmlEmpty).not.toContain('aria-label="Clear search"')
      expect(htmlEmpty).toContain("Filters")
      expect(htmlEmpty).toContain(dictEn.allSources)
      expect(htmlEmpty).toContain(dictEn.allTypes)
    })

    it("PaginationControl renders page transitions, item counts, previous/next buttons and aria-labels", () => {
      // 2.1 Middle page in Vietnamese (page 2 of 4)
      const htmlMidVi = cleanHtml(
        renderToString(
          <PaginationControl
            currentPage={2}
            pageSize={25}
            totalItems={100}
            baseUrl="/resources/prompts"
            searchParamsRecord={{ q: "portrait", source: "meigen" }}
            isVi={true}
          />
        )
      )

      expect(htmlMidVi).toContain("Hiển thị mục")
      expect(htmlMidVi).toContain(">26<")
      expect(htmlMidVi).toContain(">50<")
      expect(htmlMidVi).toContain("trên tổng số")
      expect(htmlMidVi).toContain(">100<")
      expect(htmlMidVi).toContain("Trang 2 / 4")
      expect(htmlMidVi).toContain('aria-label="Trang trước"')
      expect(htmlMidVi).toContain('aria-label="Trang sau"')
      expect(htmlMidVi).toContain("page=1")
      expect(htmlMidVi).toContain("page=3")
      expect(htmlMidVi).toContain("Trước")
      expect(htmlMidVi).toContain("Sau")

      // 2.2 First page (Previous button disabled / pointer-events-none)
      const htmlFirstPage = cleanHtml(
        renderToString(
          <PaginationControl
            currentPage={1}
            pageSize={25}
            totalItems={60}
            baseUrl="/resources/prompts"
            searchParamsRecord={{}}
            isVi={false}
          />
        )
      )

      expect(htmlFirstPage).toContain("Showing")
      expect(htmlFirstPage).toContain(">1<")
      expect(htmlFirstPage).toContain(">25<")
      expect(htmlFirstPage).toContain("of")
      expect(htmlFirstPage).toContain(">60<")
      expect(htmlFirstPage).toContain("results")
      expect(htmlFirstPage).toContain("Page 1 of 3")
      expect(htmlFirstPage).toContain("opacity-50 pointer-events-none") // Disabled Previous
      expect(htmlFirstPage).toContain('aria-label="Next page"')

      // 2.3 Last page (Next button disabled)
      const htmlLastPage = cleanHtml(
        renderToString(
          <PaginationControl
            currentPage={3}
            pageSize={25}
            totalItems={60}
            baseUrl="/resources/prompts"
            searchParamsRecord={{}}
            isVi={true}
          />
        )
      )
      expect(htmlLastPage).toContain("Trang 3 / 3")
      expect(htmlLastPage).toContain('aria-label="Trang trước"')
    })

    it("PromptCard renders title, model badge, type badge, source badge, prompt excerpt and lazy thumbnail", () => {
      const mockPromptItem = createMockPromptSummary()

      const html = cleanHtml(
        renderToString(
          <PromptCard
            item={mockPromptItem}
            locale="vi"
            copyLabel="Sao chép"
            copiedLabel="Đã sao chép!"
            viewDetailLabel="Chi tiết"
            detectedAtLabel="Phát hiện lúc"
          />
        )
      )

      // Title & Link
      expect(html).toContain("Cyberpunk Samurai Cat in Neon City")
      expect(html).toContain('href="/resources/prompts/prompt-uuid-001"')

      // Model badge
      expect(html).toContain("Midjourney v6.1")

      // Source & Type Badges
      expect(html).toContain("MeiGen")
      expect(html).toContain("video")

      // Prompt Excerpt
      expect(html).toContain("A cybernetic feline warrior standing on a neon-lit rooftop")

      // Thumbnail lazy loading
      expect(html).toContain('loading="lazy"')
      expect(html).toContain('src="/api/prompts/media/asset-sha256-thumbnail-01"')

      // Video play indicator overlay
      expect(html).toContain("aspect-video")

      // User state badges (Favorite & Note)
      expect(html).toContain("Favorited")
      expect(html).toContain("Has personal note")

      // Copy button
      expect(html).toContain("Sao chép")
      expect(html).toContain("Chi tiết")
    })
  })

  // =========================================================================
  // 2. Prompt Detail & Interactivity
  // =========================================================================
  describe("2. Prompt Detail & Interactivity", () => {
    it("PromptCopyButton renders copy label and copied feedback correctly", () => {
      // 2.1 Default state
      const defaultHtml = cleanHtml(
        renderToString(
          <PromptCopyButton
            text="masterpiece prompt text"
            label="Sao chép prompt"
            copiedLabel="Đã sao chép!"
            showLabel={true}
          />
        )
      )
      expect(defaultHtml).toContain("Sao chép prompt")
      expect(defaultHtml).toContain('aria-label="Sao chép prompt"')

      // 2.2 Custom label
      const customHtml = cleanHtml(
        renderToString(
          <PromptCopyButton
            text="hash123456"
            label="Copy Hash"
            copiedLabel="Copied Hash!"
            showLabel={true}
          />
        )
      )
      expect(customHtml).toContain("Copy Hash")
    })

    it("PromptMediaGallery displays media items, lazy loading, play-on-demand video, and lightbox modal elements", () => {
      const mockMedia: PromptMediaDTO[] = [
        createMockMedia({
          id: "med-1",
          mediaKey: "hero-shot-01.jpg",
          role: "image",
          mimeType: "image/jpeg",
          byteSize: 2048576, // 2 MB
          assetId: "sha256-abc123image",
          mediaUrl: "/api/prompts/media/sha256-abc123image",
          remoteUrl: "https://meigen.ai/cdn/hero-shot-01.jpg",
          cdnOriginalUrl: "https://meigen.ai/cdn/hero-shot-01.jpg",
        }),
        createMockMedia({
          id: "med-2",
          mediaKey: "animation-preview.mp4",
          role: "video",
          mimeType: "video/mp4",
          byteSize: 10485760, // 10 MB
          assetId: "sha256-def456video",
          mediaUrl: "/api/prompts/media/sha256-def456video",
          remoteUrl: "https://meigen.ai/cdn/animation-preview.mp4",
          cdnOriginalUrl: "https://meigen.ai/cdn/thumb.jpg",
        }),
      ]

      const html = cleanHtml(
        renderToString(
          <PromptMediaGallery
            media={mockMedia}
            locale="vi"
            title="Thư viện Media"
          />
        )
      )

      // Title & count
      expect(html).toContain("Thư viện Media")
      expect(html).toContain("(2 files)")

      // Media keys & sizes
      expect(html).toContain("hero-shot-01.jpg")
      expect(html).toContain("image/jpeg")
      expect(html).toContain("2.0 MB")
      expect(html).toContain("animation-preview.mp4")
      expect(html).toContain("video/mp4")
      expect(html).toContain("10.0 MB")

      // Lazy loading attribute on images
      expect(html).toContain('loading="lazy"')

      // Play video on demand button
      expect(html).toContain("Phát video")

      // View full size button with aria-label
      expect(html).toContain('aria-label="Xem kích thước gốc"')

      // Hash checksum & Copy ID
      expect(html).toContain("sha256-abc123image")
      expect(html).toContain("sha256-def456video")

      // Empty media state
      const emptyHtml = cleanHtml(
        renderToString(
          <PromptMediaGallery
            media={[]}
            locale="vi"
            title="Thư viện Media"
          />
        )
      )
      expect(emptyHtml).toContain("Prompt này không có media đính kèm.")
    })

    it("PromptRevisionsList renders versions v1/v2, scraped dates, content hashes, copy buttons, and expandable prompt text", () => {
      const mockRevisions: PromptRevisionDTO[] = [
        createMockRevision({
          id: "rev-2",
          version: 2,
          contentHash: "hash-revision-2-sha256-abcdef",
          promptText: "A cybernetic feline warrior standing on a neon rooftop, revised with rain reflections.",
          description: "Updated prompt revision with rain effects",
          scrapedAt: "2026-11-11T09:00:00.000Z",
          createdAt: "2026-11-11T09:00:00.000Z",
        }),
        createMockRevision({
          id: "rev-1",
          version: 1,
          contentHash: "hash-revision-1-sha256-123456",
          promptText: "A cybernetic feline warrior standing on a neon rooftop.",
          description: "Original scraped version",
          scrapedAt: "2026-11-10T12:00:00.000Z",
          createdAt: "2026-11-10T12:00:00.000Z",
        }),
      ]

      const html = cleanHtml(
        renderToString(
          <PromptRevisionsList
            revisions={mockRevisions}
            currentVersion={2}
            locale="vi"
            title="Lịch sử phiên bản"
          />
        )
      )

      expect(html).toContain("Lịch sử phiên bản")
      expect(html).toContain("(2 phiên bản)")

      // Version badges
      expect(html).toContain("v2")
      expect(html).toContain("v1")
      expect(html).toContain("Hiện tại") // Current version badge

      // Hashes
      expect(html).toContain("hash-revision-2-sha256-abcdef")
      expect(html).toContain("hash-revision-1-sha256-123456")

      // Toggle details buttons with aria-label
      expect(html).toContain('aria-label="Mở rộng chi tiết phiên bản"')
    })

    it("PromptUserStateForm renders private notes form, character counter, save button, and gold star favorite toggle", () => {
      // 3.1 Form with existing state and favorite=true
      const htmlFavorited = cleanHtml(
        renderToString(
          <PromptUserStateForm
            promptId="prompt-uuid-001"
            initialState={{
              isFavorite: true,
              favoritedAt: "2026-11-11T08:00:00.000Z",
              note: "Dùng để kiểm thử anime background render.",
              noteUpdatedAt: "2026-11-11T08:00:00.000Z",
            }}
            locale="vi"
            dict={dictVi}
          />
        )
      )

      // Private notes title & description
      expect(htmlFavorited).toContain(dictVi.personalNotes)
      expect(htmlFavorited).toContain("Ghi chú và trạng thái yêu thích là dữ liệu riêng tư chỉ tài khoản bạn nhìn thấy.")

      // Textarea with id and aria-label
      expect(htmlFavorited).toContain('id="prompt-user-note"')
      expect(htmlFavorited).toContain(`aria-label="${dictVi.personalNotes}"`)
      expect(htmlFavorited).toContain("Dùng để kiểm thử anime background render.")

      // Character counter (note length / 20,000 formatted with locale)
      expect(htmlFavorited).toMatch(/41\s*\/\s*20[.,]000/)

      // Save notes button
      expect(htmlFavorited).toContain(dictVi.saveNotes)

      // Gold star favorite button
      expect(htmlFavorited).toContain(dictVi.favorited)
      expect(htmlFavorited).toContain("bg-amber-500") // Amber/gold background
      expect(htmlFavorited).toContain("fill-white") // Filled gold star

      // 3.2 Unfavorited state in English
      const htmlUnfav = cleanHtml(
        renderToString(
          <PromptUserStateForm
            promptId="prompt-uuid-002"
            initialState={null}
            locale="en"
            dict={dictEn}
          />
        )
      )
      expect(htmlUnfav).toContain(dictEn.favorite)
      expect(htmlUnfav).toContain(dictEn.saveNotes)
      expect(htmlUnfav).toMatch(/0\s*\/\s*20[.,]000/)
    })

    it("PromptAdminOverrideForm renders override inputs with htmlFor/id associations and Archive / Restore actions", () => {
      // 4.1 Non-archived state
      const htmlNotArchived = cleanHtml(
        renderToString(
          <PromptAdminOverrideForm
            promptId="prompt-uuid-001"
            override={{
              promptId: "prompt-uuid-001",
              titleOverride: "Custom Samurai Title",
              typeOverride: "video",
              modelOverride: "Kling 1.5",
              contentStatusOverride: "valid",
              reason: "Better title for discovery",
              updatedById: "admin-1",
              updatedAt: "2026-11-11T08:00:00.000Z",
            }}
            isArchived={false}
            categories={[{ id: "cat-1", slug: "anime", name: "Anime", isManual: true }]}
            tags={[{ id: "tag-1", slug: "cyberpunk", name: "Cyberpunk", isManual: true }]}
            locale="vi"
            dict={dictVi}
          />
        )
      )

      expect(htmlNotArchived).toContain(dictVi.adminOverride)

      // Archive button when not archived
      expect(htmlNotArchived).toContain(dictVi.archivePrompt)

      // Label htmlFor / input id association
      expect(htmlNotArchived).toContain('for="admin-title-override"')
      expect(htmlNotArchived).toContain('id="admin-title-override"')
      expect(htmlNotArchived).toContain('value="Custom Samurai Title"')

      expect(htmlNotArchived).toContain('for="admin-type-override"')
      expect(htmlNotArchived).toContain('id="admin-type-override"')

      // Model override & reason
      expect(htmlNotArchived).toContain('value="Kling 1.5"')
      expect(htmlNotArchived).toContain('value="Better title for discovery"')

      // Categories & Tags
      expect(htmlNotArchived).toContain('value="Anime"')
      expect(htmlNotArchived).toContain('value="Cyberpunk"')

      // Action buttons
      expect(htmlNotArchived).toContain("Lưu ghi đè")
      expect(htmlNotArchived).toContain("Xóa ghi đè")
      expect(htmlNotArchived).toContain("Lưu phân loại")

      // 4.2 Archived state
      const htmlArchived = cleanHtml(
        renderToString(
          <PromptAdminOverrideForm
            promptId="prompt-uuid-001"
            override={null}
            isArchived={true}
            categories={[]}
            tags={[]}
            locale="vi"
            dict={dictVi}
          />
        )
      )
      // Restore button when already archived
      expect(htmlArchived).toContain(dictVi.restorePrompt)
    })

    it("Confirms STRICT ISOLATION: ABSOLUTELY ZERO buttons or links to 'Dùng trong Studio' or Studio integration", () => {
      // Render catalog card
      const cardHtml = cleanHtml(
        renderToString(
          <PromptCard
            item={createMockPromptSummary({
              id: "prompt-1",
              slug: "prompt-1",
              displayTitle: "Prompt 1",
              promptExcerpt: "Sample prompt text",
              thumbnail: null,
              userState: null,
            })}
            locale="vi"
          />
        )
      )
      expect(cardHtml).not.toMatch(/Dùng trong Studio/i)
      expect(cardHtml).not.toMatch(/Open in Studio/i)
      expect(cardHtml).not.toContain("/studio")

      // Render Admin Override Form
      const adminHtml = cleanHtml(
        renderToString(
          <PromptAdminOverrideForm
            promptId="prompt-1"
            override={null}
            isArchived={false}
            categories={[]}
            tags={[]}
            locale="vi"
            dict={dictVi}
          />
        )
      )
      expect(adminHtml).not.toMatch(/Dùng trong Studio/i)
      expect(adminHtml).not.toMatch(/Studio/i)
      expect(adminHtml).not.toContain("/studio")

      // Render User State Form
      const userHtml = cleanHtml(
        renderToString(
          <PromptUserStateForm
            promptId="prompt-1"
            initialState={null}
            locale="vi"
            dict={dictVi}
          />
        )
      )
      expect(userHtml).not.toMatch(/Studio/i)

      // Render Filter Bar
      const filterHtml = cleanHtml(
        renderToString(
          <PromptFilterBar
            currentParams={{}}
            locale="vi"
            dict={dictVi}
          />
        )
      )
      expect(filterHtml).not.toMatch(/Studio/i)
    })
  })

  // =========================================================================
  // 3. Crawling Data Overview & Detail Pages
  // =========================================================================
  describe("3. Crawling Data Overview & Detail Pages", () => {
    it("WorkerStatusCard renders 3 states: running, idle, and offline", () => {
      // 3.1 Running state
      const runningHtml = cleanHtml(
        renderToString(
          <WorkerStatusCard
            status="running"
            activeRunsCount={4}
            heartbeatAt="2026-11-11T10:00:00.000Z"
            workerId="worker-crawler-01"
            isVi={true}
          />
        )
      )
      expect(runningHtml).toContain("Đang xử lý")
      expect(runningHtml).toContain("4 tác vụ crawl đang chạy")
      expect(runningHtml).toContain("worker-crawler-01")
      expect(runningHtml).toContain("animate-pulse")

      // 3.2 Idle state in English
      const idleHtml = cleanHtml(
        renderToString(
          <WorkerStatusCard
            status="idle"
            activeRunsCount={0}
            heartbeatAt="2026-11-11T10:00:00.000Z"
            workerId="worker-crawler-02"
            isVi={false}
          />
        )
      )
      expect(idleHtml).toContain("Idle / Ready")
      expect(idleHtml).toContain("Crawler worker is online and standby")

      // 3.3 Offline state in Vietnamese
      const offlineHtml = cleanHtml(
        renderToString(
          <WorkerStatusCard
            status="offline"
            activeRunsCount={0}
            heartbeatAt={null}
            workerId={null}
            isVi={true}
          />
        )
      )
      expect(offlineHtml).toContain("Ngoại tuyến")
      expect(offlineHtml).toContain("Chưa phát hiện tín hiệu heartbeat")
    })

    it("SourceOverviewCards displays cards for all 4 sources (MeiGen, PromptHero, prompts.chat, YouMind)", () => {
      const html = cleanHtml(
        renderToString(
          <SourceOverviewCards
            sources={mockSources}
            isVi={true}
            sourceRunStats={{
              meigen: { lastDurationMs: 5400, recentDiscovered: 42 },
              prompthero: { lastDurationMs: 12000, recentDiscovered: 10 },
            }}
          />
        )
      )

      // All 4 sources present
      expect(html).toContain("MeiGen")
      expect(html).toContain("PromptHero")
      expect(html).toContain("prompts.chat")
      expect(html).toContain("YouMind")

      // Status badges
      expect(html).toContain("Đang bật")
      expect(html).toContain("Đã tắt")

      // Schedules: enabled sources show their configured hours; disabled sources show Tắt
      expect(html).toContain("06:00")
      expect(html).toContain("06:15")
      expect(html).toContain("Tắt")

      // Run stats
      expect(html).toContain("5.4")
      expect(html).toContain("42")

      // Error summary on failing source
      expect(html).toContain("Cloudflare 403 challenge encountered")
    })

    it("SourcesTable renders crawl sources table and admin action buttons (Kiểm tra mới, Đồng bộ ngay, Quét đối soát, Tải lại media lỗi)", () => {
      // 3.1 Admin View
      const adminHtml = cleanHtml(
        renderToString(
          <SourcesTable
            sources={mockSources}
            isAdmin={true}
            isVi={true}
          />
        )
      )

      // System-wide toolbar buttons
      expect(adminHtml).toContain("Kiểm tra tất cả")
      expect(adminHtml).toContain("Đồng bộ tất cả")

      // 4 Admin Action Buttons per source
      expect(adminHtml).toContain("Kiểm tra mới")
      expect(adminHtml).toContain("Đồng bộ ngay")
      expect(adminHtml).toContain("Quét đối soát")
      expect(adminHtml).toContain("Tải lại media lỗi")

      // Schedule edit action
      expect(adminHtml).toContain("Sửa lịch")

      // 3.2 Non-admin View
      const nonAdminHtml = cleanHtml(
        renderToString(
          <SourcesTable
            sources={mockSources}
            isAdmin={false}
            isVi={true}
          />
        )
      )
      expect(nonAdminHtml).not.toContain("Kiểm tra mới")
      expect(nonAdminHtml).not.toContain("Đồng bộ ngay")
      expect(nonAdminHtml).not.toContain("Sửa lịch")
    })

    it("JobsFilterBar & JobsTable render batch list, mode/status filters, cancel action, and empty state", () => {
      // 3.1 Filter bar
      const filterHtml = cleanHtml(renderToString(<JobsFilterBar isVi={true} />))
      expect(filterHtml).toContain("Tất cả chế độ")
      expect(filterHtml).toContain("Tất cả trạng thái")
      expect(filterHtml).toContain("incremental sync")
      expect(filterHtml).toContain("reconcile scan")
      expect(filterHtml).toContain("retry media")

      // 3.2 Jobs table with batches
      const mockBatches: CrawlBatchSummaryItem[] = [
        {
          id: "batch-sync-1001",
          mode: "incremental_sync",
          triggerType: "manual",
          status: "running",
          idempotencyKey: null,
          scheduledSlot: null,
          cancelRequestedAt: null,
          cancelRequestedById: null,
          discoveredCount: 100,
          processedCount: 50,
          createdCount: 20,
          updatedCount: 10,
          unchangedCount: 20,
          needsReviewCount: 0,
          mediaReadyCount: 18,
          mediaPendingCount: 2,
          mediaMissingCount: 0,
          mediaFailedCount: 0,
          errorCount: 1,
          restrictedCount: 0,
          startedAt: "2026-11-11T09:00:00.000Z",
          finishedAt: null,
          createdAt: "2026-11-11T09:00:00.000Z",
          updatedAt: "2026-11-11T09:05:00.000Z",
          triggeredBy: { id: "user-1", name: "Admin", email: "admin@example.com" },
          sourceRuns: [
            {
              id: "run-101",
              sourceId: "src-1",
              sourceKey: "meigen",
              sourceDisplayName: "MeiGen",
              mode: "incremental_sync",
              status: "running",
              phase: "extraction",
              scheduledSlot: null,
              discoveredCount: 100,
              processedCount: 50,
              createdCount: 20,
              updatedCount: 10,
              unchangedCount: 20,
              needsReviewCount: 0,
              mediaReadyCount: 18,
              mediaPendingCount: 2,
              mediaMissingCount: 0,
              mediaFailedCount: 0,
              errorCount: 1,
              restrictedCount: 0,
              errorCode: null,
              errorSummary: null,
              startedAt: "2026-11-11T09:00:00.000Z",
              finishedAt: null,
            },
          ],
        },
      ]

      const tableHtml = cleanHtml(
        renderToString(
          <JobsTable
            batches={mockBatches}
            isAdmin={true}
            isVi={true}
          />
        )
      )

      expect(tableHtml).toContain("batch-sync-100")
      expect(tableHtml).toContain("incremental sync")
      expect(tableHtml).toContain("MeiGen")
      expect(tableHtml).toContain("50/100")
      expect(tableHtml).toContain("+20")
      expect(tableHtml).toContain("18 media")
      expect(tableHtml).toContain("1 lỗi")

      // Cancel button when running and isAdmin=true
      expect(tableHtml).toContain("Hủy")

      // 3.3 Empty state
      const emptyHtml = cleanHtml(
        renderToString(
          <JobsTable
            batches={[]}
            isAdmin={true}
            isVi={true}
          />
        )
      )
      expect(emptyHtml).toContain("Chưa có đợt crawl nào")
    })

    it("JobDetailHeader & JobSourceRunsTable render progress %, 7 aggregated counters, and standard phase badges", () => {
      const mockDetail: CrawlBatchDetailResult = {
        id: "batch-reconcile-2002",
        mode: "reconcile_scan",
        triggerType: "scheduler",
        status: "partial",
        idempotencyKey: null,
        scheduledSlot: "meigen-reconcile_scan-2026-11-11T03:00:00+07:00",
        cancelRequestedAt: null,
        cancelRequestedById: null,
        errorSummary: "Network socket timeout while fetching YouMind item 50",
        requestJson: null,
        startedAt: "2026-11-11T03:00:00.000Z",
        finishedAt: "2026-11-11T03:10:00.000Z",
        createdAt: "2026-11-11T03:00:00.000Z",
        updatedAt: "2026-11-11T03:10:00.000Z",
        triggeredBy: null,
        cancelRequestedBy: null,
        sourceRuns: [
          {
            id: "run-201",
            sourceId: "src-1",
            sourceKey: "meigen",
            sourceDisplayName: "MeiGen",
            mode: "reconcile_scan",
            status: "succeeded",
            phase: "reconciliation",
            scheduledSlot: null,
            discoveredCount: 60,
            processedCount: 60,
            createdCount: 5,
            updatedCount: 15,
            unchangedCount: 40,
            needsReviewCount: 0,
            mediaReadyCount: 10,
            mediaPendingCount: 0,
            mediaMissingCount: 0,
            mediaFailedCount: 0,
            errorCount: 0,
            restrictedCount: 0,
            errorCode: null,
            errorSummary: null,
            startedAt: "2026-11-11T03:00:00.000Z",
            finishedAt: "2026-11-11T03:05:00.000Z",
            heartbeatAt: "2026-11-11T03:05:00.000Z",
            createdAt: "2026-11-11T03:00:00.000Z",
            updatedAt: "2026-11-11T03:05:00.000Z",
          },
          {
            id: "run-202",
            sourceId: "src-2",
            sourceKey: "prompthero",
            sourceDisplayName: "PromptHero",
            mode: "reconcile_scan",
            status: "failed",
            phase: "media",
            scheduledSlot: null,
            discoveredCount: 30,
            processedCount: 10,
            createdCount: 2,
            updatedCount: 3,
            unchangedCount: 5,
            needsReviewCount: 0,
            mediaReadyCount: 2,
            mediaPendingCount: 0,
            mediaMissingCount: 0,
            mediaFailedCount: 2,
            errorCount: 2,
            restrictedCount: 0,
            errorCode: "MEDIA_DOWNLOAD_FAIL",
            errorSummary: "Video stream unreachable",
            startedAt: "2026-11-11T03:05:00.000Z",
            finishedAt: "2026-11-11T03:10:00.000Z",
            heartbeatAt: "2026-11-11T03:10:00.000Z",
            createdAt: "2026-11-11T03:05:00.000Z",
            updatedAt: "2026-11-11T03:10:00.000Z",
          },
        ],
        progress: {
          totalRuns: 2,
          completedRuns: 2,
          activeRuns: 0,
          percent: 100,
          isTerminal: true,
        },
        aggregatedCounters: {
          discoveredCount: 90,
          processedCount: 70,
          createdCount: 7,
          updatedCount: 18,
          unchangedCount: 45,
          needsReviewCount: 0,
          mediaReadyCount: 12,
          mediaPendingCount: 0,
          mediaMissingCount: 0,
          mediaFailedCount: 2,
          errorCount: 2,
          restrictedCount: 0,
        },
      }

      // 1. Header with progress % and 7 counters
      const headerHtml = cleanHtml(
        renderToString(
          <JobDetailHeader
            batch={mockDetail}
            isAdmin={true}
            isVi={true}
          />
        )
      )

      expect(headerHtml).toContain("batch-reconcile-2002")
      expect(headerHtml).toContain("reconcile scan")
      expect(headerHtml).toContain("2 / 2 nguồn (100%)")
      expect(headerHtml).toContain("Network socket timeout while fetching YouMind")

      // Check all 7 aggregated counters
      expect(headerHtml).toContain("Đã phát hiện")
      expect(headerHtml).toContain("90")
      expect(headerHtml).toContain("Đã xử lý")
      expect(headerHtml).toContain("70")
      expect(headerHtml).toContain("Tạo mới")
      expect(headerHtml).toContain("7")
      expect(headerHtml).toContain("Cập nhật")
      expect(headerHtml).toContain("18")
      expect(headerHtml).toContain("Không đổi")
      expect(headerHtml).toContain("45")
      expect(headerHtml).toContain("Media sẵn sàng")
      expect(headerHtml).toContain("12")
      expect(headerHtml).toContain("Lỗi")
      expect(headerHtml).toContain("2")

      // 2. Source Runs Table with phase badges
      const runsHtml = cleanHtml(
        renderToString(
          <JobSourceRunsTable
            runs={mockDetail.sourceRuns}
            isVi={true}
          />
        )
      )

      expect(runsHtml).toContain("MeiGen")
      expect(runsHtml).toContain("PromptHero")

      // Phase badges
      expect(runsHtml).toContain("Đối soát") // reconciliation
      expect(runsHtml).toContain("Media") // media
    })

    it("JobFailedItemsTable renders failed items with retry buttons and handles empty state", () => {
      // 1. With failed items
      const failedHtml = cleanHtml(
        renderToString(
          <JobFailedItemsTable
            batchId="batch-failed-3003"
            failedItems={[
              {
                id: "wi-err-1",
                sourceRunId: "run-001",
                sourceName: "PromptHero",
                sourceKey: "prompthero",
                itemKey: "ph-video-99",
                sourceIdentity: "prompthero:video:99",
                targetUrl: "https://prompthero.com/prompt/99",
                operation: "fetch_detail",
                status: "failed",
                attempt: 3,
                maxAttempts: 3,
                errorCode: "SELECTOR_MISMATCH",
                errorMessage: "Failed to parse video element: unexpected DOM structure",
                updatedAt: "2026-11-11T09:15:00.000Z",
              },
            ]}
            isAdmin={true}
            isVi={true}
          />
        )
      )

      expect(failedHtml).toContain("ph-video-99")
      expect(failedHtml).toContain("SELECTOR_MISMATCH")
      expect(failedHtml).toContain("Failed to parse video element")
      expect(failedHtml).toContain("Thử lại mục này")
      expect(failedHtml).toContain("Thử lại tất cả lỗi")

      // 2. Empty state
      const emptyHtml = cleanHtml(
        renderToString(
          <JobFailedItemsTable
            batchId="batch-clean-4004"
            failedItems={[]}
            isAdmin={true}
            isVi={true}
          />
        )
      )
      expect(emptyHtml).toContain("Không có mục crawl nào bị lỗi")
    })

    it("JobEventsLog renders sanitized log events with redaction and level badges (INFO, WARN, ERROR)", () => {
      const html = cleanHtml(
        renderToString(
          <JobEventsLog
            events={[
              {
                id: "log-1",
                batchId: "batch-1",
                sourceRunId: null,
                sourceId: null,
                workItemId: null,
                level: "info",
                eventCode: "DISCOVERY_STARTED",
                message: "Started discovery scan for source meigen",
                detailsJson: { source: "meigen" },
                createdAt: "2026-11-11T09:00:00.000Z",
              },
              {
                id: "log-2",
                batchId: "batch-1",
                sourceRunId: null,
                sourceId: null,
                workItemId: null,
                level: "warn",
                eventCode: "RATE_LIMIT_DELAY",
                message: "Rate limit threshold reached, backing off 2000ms",
                detailsJson: null,
                createdAt: "2026-11-11T09:01:00.000Z",
              },
              {
                id: "log-3",
                batchId: "batch-1",
                sourceRunId: null,
                sourceId: null,
                workItemId: null,
                level: "error",
                eventCode: "WORK_ITEM_FAILED",
                message: "Target authorization token [REDACTED] failed validation",
                detailsJson: null,
                createdAt: "2026-11-11T09:02:00.000Z",
              },
            ]}
            totalEvents={3}
            currentPage={1}
            pageSize={25}
            isVi={true}
          />
        )
      )

      expect(html).toContain("DISCOVERY_STARTED")
      expect(html).toContain("RATE_LIMIT_DELAY")
      expect(html).toContain("WORK_ITEM_FAILED")
      expect(html).toContain("INFO")
      expect(html).toContain("WARN")
      expect(html).toContain("ERROR")
      expect(html).toContain("[REDACTED]")
      expect(html).toContain("tự động redact an toàn")
    })

    it("LegacyImportClient renders 4 source selector tabs, dry-run 6 groups of metrics, SHA256 integrity hash, and confirm import button", () => {
      const html = cleanHtml(
        renderToString(
          <LegacyImportClient
            initialSourceKey="meigen"
            initialDryRun={{
              manifestId: "manifest-meigen-20261111",
              sourceKey: "meigen",
              manifestSha256: "7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069",
              sourceSnapshotHash: "snap-hash-987654",
              generatedAt: "2026-11-11T08:00:00.000Z",
              totalItems: 120,
              estimatedBytesToCopy: 20971520, // 20 MB
              mediaFoundCount: 110,
              mediaMissingCount: 7,
              unreferencedMediaCount: 4,
              summary: {
                totalPrompts: 120,
                estimatedBytes: 20971520,
                mediaGroups: {
                  noMediaNeeded: 10,
                  mediaMissing: 7,
                  mediaFound: 110,
                  orphanFiles: 4,
                },
                reviewBreakdown: {
                  validItems: 103,
                  needsReview: 0,
                  ambiguousItems: 0,
                  missingMediaItems: 7,
                },
              },
              sampleUnreferencedFiles: ["prompts/orphan-video.mp4"],
            }}
            isVi={true}
          />
        )
      )

      // 4 source selector buttons
      expect(html).toContain("MeiGen")
      expect(html).toContain("PromptHero")
      expect(html).toContain("prompts.chat")
      expect(html).toContain("YouMind")

      // Preview title & record count
      expect(html).toContain("Bản xem trước Dry-run")
      expect(html).toContain("120")

      // 6 metrics groups
      expect(html).toContain("Bản ghi hợp lệ")
      expect(html).toContain("Cần xem xét")
      expect(html).toContain("Bản ghi mơ hồ")
      expect(html).toContain("Thiếu media")
      expect(html).toContain("File mồ côi")
      expect(html).toContain("Dung lượng dự kiến")
      expect(html).toContain("20.0 MB")

      // Integrity SHA256 hash & copy button
      expect(html).toContain("7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069")
      expect(html).toContain("Mã băm toàn vẹn (Manifest SHA256)")
      expect(html).toContain("Copy mã")

      // Confirmation button
      expect(html).toContain("Xác nhận thực hiện nhập")
    })
  })
})
