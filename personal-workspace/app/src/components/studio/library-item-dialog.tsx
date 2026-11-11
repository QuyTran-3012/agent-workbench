"use client"

import {
  AlertCircle,
  LoaderCircle,
  Trash2,
  Upload,
} from "lucide-react"
import { useState, type ChangeEvent, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { dictionaries, type Locale } from "@/lib/i18n"
import type { LibraryItemView, LibraryKind } from "@/modules/studio/library"
import {
  deleteLibraryItem,
  saveLibraryItem,
} from "@/modules/studio/library-actions"

export type LibraryItemDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: LibraryKind
  item: LibraryItemView | null
  locale: Locale
  onSaved?: () => void
  onDeleted?: () => void
}

function mapErrorCode(code: string, locale: Locale): string {
  if (code === "FORBIDDEN") {
    return locale === "vi"
      ? "Bạn không có quyền thực hiện thao tác này."
      : "You do not have permission to perform this action."
  }
  if (code === "NOT_FOUND") {
    return locale === "vi"
      ? "Không tìm thấy mục thư viện."
      : "Library item not found."
  }
  if (code === "INVALID") {
    return locale === "vi"
      ? "Thông tin nhập vào không hợp lệ."
      : "Invalid input provided."
  }
  if (code === "IN_USE") {
    return locale === "vi"
      ? "Mục đang được sử dụng trong video, không thể xóa."
      : "Item is currently used in video(s), cannot delete."
  }
  if (code === "INVALID_IMAGE") {
    return locale === "vi"
      ? "Định dạng ảnh không hợp lệ (chỉ hỗ trợ PNG, JPEG, WebP)."
      : "Invalid image format (PNG, JPEG, WebP only)."
  }
  if (code === "TOO_LARGE") {
    return locale === "vi"
      ? "Dung lượng ảnh vượt quá giới hạn 5 MB."
      : "Image exceeds the 5 MB limit."
  }
  return locale === "vi"
    ? "Đã xảy ra lỗi, vui lòng thử lại."
    : "An error occurred, please try again."
}

export function LibraryItemDialog({
  open,
  onOpenChange,
  kind,
  item,
  locale,
  onSaved,
  onDeleted,
}: LibraryItemDialogProps) {
  const isEditing = Boolean(item)

  const [name, setName] = useState(item?.name ?? "")
  const [description, setDescription] = useState(item?.description ?? "")
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    item?.imageAssetId ? `/api/studio/assets/${item.imageAssetId}` : null
  )
  const [removeImage, setRemoveImage] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dict = dictionaries[locale] as unknown as {
    studio?: {
      library?: {
        addCharacterTitle?: string
        editCharacterTitle?: string
        addSettingTitle?: string
        editSettingTitle?: string
        dialogDesc?: string
        nameLabel?: string
        namePlaceholder?: string
        nameHelp?: string
        descLabel?: string
        descPlaceholder?: string
        descHelp?: string
        imageLabel?: string
        imageHelp?: string
        uploadNew?: string
        removeImg?: string
        saveButton?: string
        savingButton?: string
        cancelButton?: string
        deleteButton?: string
        deletingButton?: string
        inUseNotice?: string
      }
    }
  }

  const s = {
    addCharacterTitle:
      dict?.studio?.library?.addCharacterTitle ??
      (locale === "vi" ? "Thêm nhân vật mới" : "Add Character"),
    editCharacterTitle:
      dict?.studio?.library?.editCharacterTitle ??
      (locale === "vi" ? "Chỉnh sửa nhân vật" : "Edit Character"),
    addSettingTitle:
      dict?.studio?.library?.addSettingTitle ??
      (locale === "vi" ? "Thêm bối cảnh mới" : "Add Setting"),
    editSettingTitle:
      dict?.studio?.library?.editSettingTitle ??
      (locale === "vi" ? "Chỉnh sửa bối cảnh" : "Edit Setting"),
    dialogDesc:
      dict?.studio?.library?.dialogDesc ??
      (locale === "vi"
        ? "Quản lý thông tin và hình ảnh đại diện để AI nhận diện khi tạo phân cảnh."
        : "Manage details and reference image for AI scene generation."),
    nameLabel:
      dict?.studio?.library?.nameLabel ??
      (locale === "vi" ? "Tên gọi" : "Name"),
    namePlaceholder:
      dict?.studio?.library?.namePlaceholder ??
      (kind === "character"
        ? locale === "vi"
          ? "Ví dụ: Mèo Đen Béo"
          : "e.g. Fat Black Cat"
        : locale === "vi"
          ? "Ví dụ: Phòng Khách Ấm Áp"
          : "e.g. Cozy Living Room"),
    nameHelp:
      dict?.studio?.library?.nameHelp ??
      (locale === "vi" ? "Tối đa 120 ký tự." : "Maximum 120 characters."),
    descLabel:
      dict?.studio?.library?.descLabel ??
      (locale === "vi" ? "Mô tả chi tiết" : "Description"),
    descPlaceholder:
      dict?.studio?.library?.descPlaceholder ??
      (kind === "character"
        ? locale === "vi"
          ? "Mô tả ngoại hình, trang phục, đặc điểm nhận dạng..."
          : "Appearance, clothing, distinctive features..."
        : locale === "vi"
          ? "Mô tả ánh sáng, không gian, màu sắc, đồ vật trong phòng..."
          : "Lighting, spatial layout, colors, interior items..."),
    descHelp:
      dict?.studio?.library?.descHelp ??
      (locale === "vi"
        ? "Tối đa 2000 ký tự. AI sẽ dùng mô tả này để đưa vào prompt sinh video."
        : "Max 2000 characters. Used by AI in video generation prompts."),
    imageLabel:
      dict?.studio?.library?.imageLabel ??
      (locale === "vi" ? "Ảnh tham chiếu" : "Reference Image"),
    imageHelp:
      dict?.studio?.library?.imageHelp ??
      (locale === "vi"
        ? "Định dạng PNG, JPEG, WebP. Tối đa 5 MB."
        : "PNG, JPEG, WebP format. Maximum 5 MB."),
    removeImg:
      dict?.studio?.library?.removeImg ??
      (locale === "vi" ? "Gỡ bỏ ảnh" : "Remove Image"),
    saveButton:
      dict?.studio?.library?.saveButton ??
      (locale === "vi" ? "Lưu lại" : "Save"),
    savingButton:
      dict?.studio?.library?.savingButton ??
      (locale === "vi" ? "Đang lưu..." : "Saving..."),
    cancelButton:
      dict?.studio?.library?.cancelButton ??
      (locale === "vi" ? "Hủy" : "Cancel"),
    deleteButton:
      dict?.studio?.library?.deleteButton ??
      (locale === "vi" ? "Xóa" : "Delete"),
    deletingButton:
      dict?.studio?.library?.deletingButton ??
      (locale === "vi" ? "Đang xóa..." : "Deleting..."),
    inUseNotice: (
      dict?.studio?.library?.inUseNotice ??
      (locale === "vi"
        ? "Đang dùng ở {count} video, không thể xóa."
        : "In use by {count} video(s), cannot delete.")
    ).replace("{count}", String(item?.usedBy ?? 0)),
  }

  const title =
    kind === "character"
      ? isEditing
        ? s.editCharacterTitle
        : s.addCharacterTitle
      : isEditing
        ? s.editSettingTitle
        : s.addSettingTitle

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setRemoveImage(false)
      setPreviewUrl(URL.createObjectURL(file))
    }
  }

  const handleRemoveExistingImage = () => {
    setSelectedFile(null)
    setRemoveImage(true)
    setPreviewUrl(null)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || name.length > 120) {
      setError(
        locale === "vi"
          ? "Tên không được để trống và tối đa 120 ký tự."
          : "Name cannot be empty and max 120 characters."
      )
      return
    }
    if (!description.trim() || description.length > 2000) {
      setError(
        locale === "vi"
          ? "Mô tả không được để trống và tối đa 2000 ký tự."
          : "Description cannot be empty and max 2000 characters."
      )
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      const formData = new FormData()
      if (item?.id) {
        formData.set("id", item.id)
      }
      formData.set("kind", kind)
      formData.set("name", name.trim())
      formData.set("description", description.trim())
      if (selectedFile) {
        formData.set("image", selectedFile)
      }
      if (removeImage) {
        formData.set("removeImage", "true")
      }

      const res = await saveLibraryItem(formData)
      if (res.ok) {
        onOpenChange(false)
        onSaved?.()
      } else {
        setError(mapErrorCode(res.code, locale))
      }
    } catch {
      setError(
        locale === "vi"
          ? "Có lỗi xảy ra, vui lòng thử lại."
          : "An error occurred, please try again."
      )
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!item?.id) return
    if (item.usedBy > 0) return

    setIsDeleting(true)
    setError(null)

    try {
      const res = await deleteLibraryItem(item.id)
      if (res.ok) {
        onOpenChange(false)
        onDeleted?.()
      } else {
        setError(mapErrorCode(res.code, locale))
      }
    } catch {
      setError(
        locale === "vi"
          ? "Có lỗi xảy ra khi xóa."
          : "An error occurred while deleting."
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-4 sm:max-w-xl sm:p-6">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{s.dialogDesc}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel>{s.nameLabel}</FieldLabel>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={s.namePlaceholder}
                maxLength={120}
                required
                disabled={isSaving || isDeleting}
              />
              <FieldDescription>{s.nameHelp}</FieldDescription>
            </Field>

            <Field>
              <FieldLabel>{s.descLabel}</FieldLabel>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={s.descPlaceholder}
                maxLength={2000}
                rows={4}
                required
                disabled={isSaving || isDeleting}
                className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50"
              />
              <FieldDescription>{s.descHelp}</FieldDescription>
            </Field>

            <Field>
              <FieldLabel>{s.imageLabel}</FieldLabel>
              {previewUrl ? (
                <div className="flex items-center gap-4">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt={name || "Preview"}
                      className="size-full object-cover"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRemoveExistingImage}
                      disabled={isSaving || isDeleting}
                    >
                      <Trash2 className="size-3.5" />
                      {s.removeImg}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {s.imageHelp}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-input p-4 text-sm text-muted-foreground hover:border-primary hover:text-foreground">
                    <Upload className="size-4" />
                    <span>
                      {locale === "vi"
                        ? "Chọn ảnh tải lên (PNG, JPEG, WebP)"
                        : "Upload image (PNG, JPEG, WebP)"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFileChange}
                      disabled={isSaving || isDeleting}
                      className="hidden"
                    />
                  </label>
                  <FieldDescription>{s.imageHelp}</FieldDescription>
                </div>
              )}
            </Field>
          </FieldGroup>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isEditing && (item?.usedBy ?? 0) > 0 && (
            <div className="rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">
              {s.inUseNotice}
            </div>
          )}

          <DialogFooter className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              {isEditing && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={isDeleting || isSaving || (item?.usedBy ?? 0) > 0}
                  title={
                    (item?.usedBy ?? 0) > 0 ? s.inUseNotice : undefined
                  }
                >
                  {isDeleting ? (
                    <>
                      <LoaderCircle className="size-3.5 animate-spin" />
                      {s.deletingButton}
                    </>
                  ) : (
                    <>
                      <Trash2 className="size-3.5" />
                      {s.deleteButton}
                    </>
                  )}
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSaving || isDeleting}
              >
                {s.cancelButton}
              </Button>
              <Button type="submit" disabled={isSaving || isDeleting}>
                {isSaving ? (
                  <>
                    <LoaderCircle className="size-3.5 animate-spin" />
                    {s.savingButton}
                  </>
                ) : (
                  s.saveButton
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
