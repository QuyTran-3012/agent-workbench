"use client"

import React, { useState, useTransition } from "react"
import {
  Archive,
  Check,
  Edit3,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Tag,
  Trash2,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import type {
  ContentStatus,
  NormalizedPromptType,
  PromptOverrideDTO,
  PromptTaxonomyItemDTO,
} from "@/modules/prompts/data/types"
import {
  archivePromptAction,
  clearPromptOverrideAction,
  restorePromptAction,
  savePromptOverrideAction,
  savePromptTaxonomyAction,
} from "./actions"

export function PromptAdminOverrideForm({
  promptId,
  override,
  isArchived,
  categories,
  tags,
  locale,
  dict,
}: {
  promptId: string
  override: PromptOverrideDTO | null
  isArchived: boolean
  categories: PromptTaxonomyItemDTO[]
  tags: PromptTaxonomyItemDTO[]
  locale: Locale
  dict: {
    adminOverride: string
    archivePrompt: string
    restorePrompt: string
  }
}) {
  const [archived, setArchived] = useState(isArchived)
  const [isArchivePending, startArchiveTransition] = useTransition()

  // Override fields
  const [titleOverride, setTitleOverride] = useState(override?.titleOverride ?? "")
  const [typeOverride, setTypeOverride] = useState<string>(override?.typeOverride ?? "")
  const [modelOverride, setModelOverride] = useState(override?.modelOverride ?? "")
  const [contentStatusOverride, setContentStatusOverride] = useState<string>(
    override?.contentStatusOverride ?? ""
  )
  const [reason, setReason] = useState(override?.reason ?? "")
  const [isOverridePending, startOverrideTransition] = useTransition()
  const [overrideSuccess, setOverrideSuccess] = useState(false)
  const [overrideError, setOverrideError] = useState<string | null>(null)

  // Taxonomy fields
  const [categoriesText, setCategoriesText] = useState(
    categories.map((c) => c.name).join(", ")
  )
  const [tagsText, setTagsText] = useState(tags.map((t) => t.name).join(", "))
  const [isTaxonomyPending, startTaxonomyTransition] = useTransition()
  const [taxonomySuccess, setTaxonomySuccess] = useState(false)
  const [taxonomyError, setTaxonomyError] = useState<string | null>(null)

  const isVi = locale === "vi"

  const handleToggleArchive = () => {
    startArchiveTransition(async () => {
      if (archived) {
        const res = await restorePromptAction(promptId)
        if (res.success) {
          setArchived(false)
        }
      } else {
        const res = await archivePromptAction(promptId)
        if (res.success) {
          setArchived(true)
        }
      }
    })
  }

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault()
    setOverrideError(null)
    setOverrideSuccess(false)

    startOverrideTransition(async () => {
      const res = await savePromptOverrideAction(promptId, {
        titleOverride: titleOverride.trim() || null,
        typeOverride: (typeOverride as NormalizedPromptType) || null,
        modelOverride: modelOverride.trim() || null,
        contentStatusOverride: (contentStatusOverride as ContentStatus) || null,
        reason: reason.trim() || null,
      })

      if (res.success) {
        setOverrideSuccess(true)
        setTimeout(() => setOverrideSuccess(false), 3000)
      } else {
        setOverrideError(res.error)
      }
    })
  }

  const handleClearOverride = () => {
    startOverrideTransition(async () => {
      const res = await clearPromptOverrideAction(promptId)
      if (res.success) {
        setTitleOverride("")
        setTypeOverride("")
        setModelOverride("")
        setContentStatusOverride("")
        setReason("")
        setOverrideSuccess(true)
        setTimeout(() => setOverrideSuccess(false), 3000)
      } else {
        setOverrideError(res.error)
      }
    })
  }

  const handleSaveTaxonomy = (e: React.FormEvent) => {
    e.preventDefault()
    setTaxonomyError(null)
    setTaxonomySuccess(false)

    const cats = categoriesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    const tgs = tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)

    startTaxonomyTransition(async () => {
      const res = await savePromptTaxonomyAction(promptId, cats, tgs)
      if (res.success) {
        setTaxonomySuccess(true)
        setTimeout(() => setTaxonomySuccess(false), 3000)
      } else {
        setTaxonomyError(res.error)
      }
    })
  }

  return (
    <Card className="border-amber-500/40 bg-amber-500/5 shadow-xs">
      <CardHeader className="pb-3 border-b border-amber-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
              <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <span>{dict.adminOverride}</span>
              <span className="text-xs font-normal text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                Admin
              </span>
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              {isVi
                ? "Ghi đè thủ công tiêu đề, phân loại, trạng thái hoặc lưu trữ prompt này."
                : "Manually override metadata, taxonomy, or archive status."}
            </CardDescription>
          </div>

          {/* Archive / Restore Action */}
          <Button
            type="button"
            variant={archived ? "outline" : "destructive"}
            size="sm"
            onClick={handleToggleArchive}
            disabled={isArchivePending}
            className="h-8 gap-1.5 text-xs shrink-0"
          >
            {isArchivePending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : archived ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            <span>{archived ? dict.restorePrompt : dict.archivePrompt}</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-6">
        {/* Metadata Override Form */}
        <form onSubmit={handleSaveOverride} className="space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Edit3 className="h-3.5 w-3.5 text-amber-600" />
            <span>{isVi ? "Ghi đè thuộc tính chính" : "Attribute Overrides"}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Title override */}
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="admin-title-override" className="font-medium text-foreground">
                {isVi ? "Tiêu đề hiển thị mới (Title Override)" : "Display Title Override"}
              </label>
              <Input
                id="admin-title-override"
                value={titleOverride}
                onChange={(e) => setTitleOverride(e.target.value)}
                placeholder={isVi ? "Bỏ trống để dùng tiêu đề gốc..." : "Leave empty to use original title..."}
                className="h-8 text-xs bg-background"
              />
            </div>

            {/* Type override */}
            <div className="space-y-1">
              <label htmlFor="admin-type-override" className="font-medium text-foreground">
                {isVi ? "Loại chuẩn hóa (Type Override)" : "Type Override"}
              </label>
              <select
                id="admin-type-override"
                value={typeOverride}
                onChange={(e) => setTypeOverride(e.target.value)}
                className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">{isVi ? "-- Giữ mặc định --" : "-- Keep Default --"}</option>
                <option value="image">Image</option>
                <option value="video">Video</option>
                <option value="text">Text</option>
                <option value="skill">Skill</option>
                <option value="website">Website</option>
                <option value="audio">Audio</option>
                <option value="structured">Structured</option>
                <option value="taste">Taste</option>
                <option value="other">Other</option>
              </select>
            </div>

            {/* Model override */}
            <div className="space-y-1">
              <label className="font-medium text-foreground">
                {isVi ? "Model chuẩn hóa (Model Override)" : "Model Override"}
              </label>
              <Input
                value={modelOverride}
                onChange={(e) => setModelOverride(e.target.value)}
                placeholder="e.g. Midjourney v6, Kling 1.5"
                className="h-8 text-xs bg-background"
              />
            </div>

            {/* Content status override */}
            <div className="space-y-1">
              <label className="font-medium text-foreground">
                {isVi ? "Chất lượng nội dung (Status Override)" : "Content Status Override"}
              </label>
              <select
                value={contentStatusOverride}
                onChange={(e) => setContentStatusOverride(e.target.value)}
                className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">{isVi ? "-- Giữ mặc định --" : "-- Keep Default --"}</option>
                <option value="valid">Valid (Hợp lệ)</option>
                <option value="incomplete">Incomplete (Chưa hoàn chỉnh)</option>
                <option value="needs_review">Needs Review (Cần xem xét)</option>
              </select>
            </div>

            {/* Reason */}
            <div className="space-y-1">
              <label className="font-medium text-foreground">
                {isVi ? "Lý do ghi đè (Reason)" : "Override Reason"}
              </label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={isVi ? "Ghi chú lý do..." : "Reason for audit log..."}
                maxLength={500}
                className="h-8 text-xs bg-background"
              />
            </div>
          </div>

          {overrideError && (
            <p className="text-xs text-destructive font-medium">{overrideError}</p>
          )}

          <div className="flex items-center justify-between pt-2">
            <div>
              {override && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleClearOverride}
                  disabled={isOverridePending}
                  className="gap-1 text-muted-foreground hover:text-destructive text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isVi ? "Xóa ghi đè" : "Clear override"}</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {overrideSuccess && (
                <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium">
                  <Check className="h-3.5 w-3.5" />
                  {isVi ? "Đã lưu ghi đè!" : "Override saved!"}
                </span>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={isOverridePending}
                className="min-w-[100px] text-xs h-8"
              >
                {isOverridePending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isVi ? (
                  "Lưu ghi đè"
                ) : (
                  "Save Override"
                )}
              </Button>
            </div>
          </div>
        </form>

        <div className="border-t border-amber-500/20" />

        {/* Taxonomy Override Form */}
        <form onSubmit={handleSaveTaxonomy} className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-amber-600" />
            <span>{isVi ? "Phân loại & Thẻ (Categories & Tags)" : "Categories & Tags"}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-foreground">
                {isVi ? "Danh mục (phân cách bởi dấu phẩy)" : "Categories (comma separated)"}
              </label>
              <Input
                value={categoriesText}
                onChange={(e) => setCategoriesText(e.target.value)}
                placeholder="anime, realistic, cinematic"
                className="h-8 text-xs bg-background"
              />
            </div>

            <div className="space-y-1">
              <label className="font-medium text-foreground">
                {isVi ? "Thẻ (phân cách bởi dấu phẩy)" : "Tags (comma separated)"}
              </label>
              <Input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="portrait, 4k, dark fantasy"
                className="h-8 text-xs bg-background"
              />
            </div>
          </div>

          {taxonomyError && (
            <p className="text-xs text-destructive font-medium">{taxonomyError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {taxonomySuccess && (
              <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-medium">
                <Check className="h-3.5 w-3.5" />
                {isVi ? "Đã cập nhật phân loại!" : "Taxonomy saved!"}
              </span>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={isTaxonomyPending}
              className="min-w-[100px] text-xs h-8"
            >
              {isTaxonomyPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isVi ? (
                "Lưu phân loại"
              ) : (
                "Save Taxonomy"
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
