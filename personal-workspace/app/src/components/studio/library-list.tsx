"use client"

import {
  AlertCircle,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  User,
  Video,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LibraryItemView, LibraryKind } from "@/modules/studio/library"
import { deleteLibraryItem } from "@/modules/studio/library-actions"
import { LibraryItemDialog } from "./library-item-dialog"

export type LibraryListProps = {
  locale: Locale
  characters: LibraryItemView[]
  settings: LibraryItemView[]
}

export function LibraryList({
  locale,
  characters,
  settings,
}: LibraryListProps) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<LibraryKind>("character")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<LibraryItemView | null>(null)

  // Direct card delete confirmation state
  const [deletingItem, setDeletingItem] = useState<LibraryItemView | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const dict = dictionaries[locale] as unknown as {
    studio?: {
      library?: {
        charactersTab?: string
        settingsTab?: string
        addCharacterBtn?: string
        addSettingBtn?: string
        emptyCharacters?: string
        emptySettings?: string
        emptyDescCharacters?: string
        emptyDescSettings?: string
        usedByCount?: string
        editBtn?: string
      }
    }
  }

  const s = {
    charactersTab:
      dict?.studio?.library?.charactersTab ??
      (locale === "vi" ? "Nhân vật" : "Characters"),
    settingsTab:
      dict?.studio?.library?.settingsTab ??
      (locale === "vi" ? "Bối cảnh" : "Settings"),
    addCharacterBtn:
      dict?.studio?.library?.addCharacterBtn ??
      (locale === "vi" ? "Thêm nhân vật" : "Add Character"),
    addSettingBtn:
      dict?.studio?.library?.addSettingBtn ??
      (locale === "vi" ? "Thêm bối cảnh" : "Add Setting"),
    emptyCharacters:
      dict?.studio?.library?.emptyCharacters ??
      (locale === "vi" ? "Chưa có nhân vật nào" : "No characters yet"),
    emptySettings:
      dict?.studio?.library?.emptySettings ??
      (locale === "vi" ? "Chưa có bối cảnh nào" : "No settings yet"),
    emptyDescCharacters:
      dict?.studio?.library?.emptyDescCharacters ??
      (locale === "vi"
        ? "Thêm các nhân vật tái sử dụng để AI đồng bộ phong cách và lời thoại giữa các cảnh."
        : "Add reusable characters to maintain consistent appearance across scenes."),
    emptyDescSettings:
      dict?.studio?.library?.emptyDescSettings ??
      (locale === "vi"
        ? "Thêm các bối cảnh để AI mô tả chính xác không gian cho từng phân cảnh."
        : "Add settings to help AI accurately describe scene locations."),
    usedByCount: (count: number) =>
      locale === "vi"
        ? `Đang dùng ở ${count} video`
        : `Used in ${count} video${count === 1 ? "" : "s"}`,
    editBtn:
      dict?.studio?.library?.editBtn ?? (locale === "vi" ? "Sửa" : "Edit"),
  }

  const items = activeTab === "character" ? characters : settings

  const handleAddNew = () => {
    setEditingItem(null)
    setDialogOpen(true)
  }

  const handleEdit = (item: LibraryItemView) => {
    setEditingItem(item)
    setDialogOpen(true)
  }

  const handlePromptDelete = (e: React.MouseEvent, item: LibraryItemView) => {
    e.stopPropagation()
    setDeleteError(null)
    setDeletingItem(item)
  }

  const handleConfirmDelete = async () => {
    if (!deletingItem) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      const res = await deleteLibraryItem(deletingItem.id)
      if (res.ok) {
        setDeletingItem(null)
        router.refresh()
      } else {
        if (res.code === "IN_USE") {
          setDeleteError(
            locale === "vi"
              ? "Đang được dùng trong cảnh, không xóa được"
              : "Item is in use in scenes, cannot delete"
          )
        } else if (res.code === "FORBIDDEN") {
          setDeleteError(
            locale === "vi"
              ? "Bạn không có quyền thực hiện thao tác này."
              : "You do not have permission to perform this action."
          )
        } else if (res.code === "NOT_FOUND") {
          setDeleteError(
            locale === "vi"
              ? "Không tìm thấy mục thư viện."
              : "Library item not found."
          )
        } else {
          setDeleteError(
            locale === "vi"
              ? "Có lỗi xảy ra khi xóa."
              : "An error occurred while deleting."
          )
        }
      }
    } catch {
      setDeleteError(
        locale === "vi"
          ? "Có lỗi xảy ra khi xóa."
          : "An error occurred while deleting."
      )
    } finally {
      setIsDeleting(false)
    }
  }

  const handleDialogSaved = () => {
    router.refresh()
  }

  const handleDialogDeleted = () => {
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Sub tabs & Add button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("character")}
            className={cn(
              "inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
              activeTab === "character"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <User className="size-4" />
            <span>{s.charactersTab}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              {characters.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("setting")}
            className={cn(
              "inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
              activeTab === "setting"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <MapPin className="size-4" />
            <span>{s.settingsTab}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              {settings.length}
            </span>
          </button>
        </div>

        <Button onClick={handleAddNew} className="gap-2">
          <Plus className="size-4" />
          {activeTab === "character" ? s.addCharacterBtn : s.addSettingBtn}
        </Button>
      </div>

      {/* Items list / grid */}
      {items.length === 0 ? (
        <Card className="border-dashed bg-muted/20">
          <CardHeader className="py-12 text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              {activeTab === "character" ? (
                <User className="size-6" />
              ) : (
                <MapPin className="size-6" />
              )}
            </div>
            <CardTitle className="text-base">
              {activeTab === "character"
                ? s.emptyCharacters
                : s.emptySettings}
            </CardTitle>
            <CardDescription className="mx-auto max-w-md text-xs sm:text-sm">
              {activeTab === "character"
                ? s.emptyDescCharacters
                : s.emptyDescSettings}
            </CardDescription>
            <div className="pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddNew}
                className="gap-2"
              >
                <Plus className="size-4" />
                {activeTab === "character"
                  ? s.addCharacterBtn
                  : s.addSettingBtn}
              </Button>
            </div>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <Card
              key={item.id}
              onClick={() => handleEdit(item)}
              className="group relative flex cursor-pointer flex-col gap-0 overflow-hidden py-0 transition-all hover:border-primary/40 hover:shadow-md"
            >
              {/* Image banner / placeholder */}
              <div
                className={cn(
                  "relative aspect-video w-full overflow-hidden border-b border-border/60",
                  item.kind === "character"
                    ? "bg-muted/35 p-2"
                    : "bg-muted"
                )}
              >
                {item.imageAssetId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/studio/assets/${item.imageAssetId}`}
                    alt={item.name}
                    className={cn(
                      "size-full transition-transform duration-300 group-hover:scale-[1.03]",
                      item.kind === "character"
                        ? "rounded-lg object-contain"
                        : "object-cover"
                    )}
                  />
                ) : (
                  <div className="flex size-full flex-col items-center justify-center gap-1.5 text-muted-foreground/60">
                    <div className="flex size-11 items-center justify-center rounded-full border border-border/60 bg-background/70">
                      {item.kind === "character" ? (
                        <User className="size-5" />
                      ) : (
                        <MapPin className="size-5" />
                      )}
                    </div>
                    <span className="text-[11px] font-medium">
                      {locale === "vi" ? "Chưa có ảnh mẫu" : "No reference image"}
                    </span>
                  </div>
                )}
                {/* Usage badge */}
                <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-2xs backdrop-blur-xs">
                  <Video className="size-3 text-primary" />
                  <span className="tabular-nums">{item.usedBy}</span>
                </div>
              </div>

              {/* Card content */}
              <CardContent className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      {item.name}
                    </h3>
                    <span className="mt-0.5 inline-block rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {item.slug}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="text-muted-foreground opacity-80 transition-opacity hover:text-foreground group-hover:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleEdit(item)
                      }}
                      title={s.editBtn}
                    >
                      <Pencil className="size-3.5" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="text-muted-foreground opacity-80 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                      onClick={(e) => handlePromptDelete(e, item)}
                      title={locale === "vi" ? "Xóa" : "Delete"}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>

                <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {item.description}
                </p>

                <div className="mt-auto flex items-center justify-between border-t border-border/50 pt-2.5 text-[11px] text-muted-foreground">
                  <span>{s.usedByCount(item.usedBy)}</span>
                  <span className="font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                    {s.editBtn} →
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Dialog */}
      <LibraryItemDialog
        key={`${activeTab}-${editingItem?.id ?? "new"}-${dialogOpen ? "open" : "closed"}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        kind={activeTab}
        item={editingItem}
        locale={locale}
        onSaved={handleDialogSaved}
        onDeleted={handleDialogDeleted}
      />

      {/* Direct Delete Confirmation Dialog */}
      <Dialog
        open={deletingItem !== null}
        onOpenChange={(open) => !open && setDeletingItem(null)}
      >
        <DialogContent
          onClick={(e) => e.stopPropagation()}
          className="max-w-[calc(100%-2rem)] sm:max-w-md p-5"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              {locale === "vi"
                ? deletingItem?.kind === "character"
                  ? "Xóa nhân vật"
                  : "Xóa bối cảnh"
                : deletingItem?.kind === "character"
                  ? "Delete Character"
                  : "Delete Setting"}
            </DialogTitle>
            <DialogDescription className="text-xs pt-1 leading-relaxed">
              {locale === "vi"
                ? `Bạn có chắc chắn muốn xóa "${deletingItem?.name}"?`
                : `Are you sure you want to delete "${deletingItem?.name}"?`}
            </DialogDescription>
          </DialogHeader>

          {/* Warning if currently in use */}
          {(deletingItem?.usedBy ?? 0) > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
              {locale === "vi"
                ? `Mục này đang được dùng ở ${deletingItem?.usedBy} video/phân cảnh.`
                : `This item is currently used in ${deletingItem?.usedBy} video(s)/scene(s).`}
            </div>
          )}

          {deleteError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}

          <DialogFooter className="mt-2 flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeletingItem(null)}
              className="h-8 text-xs"
            >
              {locale === "vi" ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="h-8 text-xs gap-1.5"
            >
              {isDeleting ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  <span>{locale === "vi" ? "Đang xóa..." : "Deleting..."}</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{locale === "vi" ? "Xác nhận xóa" : "Delete"}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
