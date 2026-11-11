"use client"

import { useMemo, useState } from "react"
import { Check, ImageOff, MapPin, Search, User, Users } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LibraryItemView } from "@/modules/studio/library"

/* =========================================================
 * 1. CharacterPickerDialog
 * ========================================================= */
export interface CharacterPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  characters: LibraryItemView[]
  selectedIds: string[]
  maxSelectable?: number
  onConfirm: (selectedIds: string[]) => void
  title?: string
  description?: string
  locale: Locale
}

export function CharacterPickerDialog({
  open,
  onOpenChange,
  characters,
  selectedIds,
  maxSelectable = 6,
  onConfirm,
  title,
  description,
  locale,
}: CharacterPickerDialogProps) {
  const isVi = locale === "vi"
  const [search, setSearch] = useState("")
  const [tempSelected, setTempSelected] = useState<string[]>(selectedIds)

  // Parent controls `open`, so reset the draft whenever it opens.
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setTempSelected(selectedIds)
      setSearch("")
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return characters
    return characters.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    )
  }, [characters, search])

  function toggleCharacter(id: string) {
    if (tempSelected.includes(id)) {
      setTempSelected(tempSelected.filter((item) => item !== id))
    } else {
      if (tempSelected.length >= maxSelectable) return
      setTempSelected([...tempSelected, id])
    }
  }

  function handleSave() {
    onConfirm(tempSelected)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-4xl max-h-[85vh] flex flex-col p-4 sm:p-6">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2 text-base md:text-lg">
              <Users className="h-5 w-5 text-primary" />
              {title ??
                (isVi ? "Chọn nhân vật cho cảnh" : "Select characters for scene")}
            </DialogTitle>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary tabular-nums">
              {tempSelected.length} / {maxSelectable}
            </span>
          </div>
          <DialogDescription className="text-xs">
            {description ??
              (isVi
                ? `Chọn tối đa ${maxSelectable} nhân vật xuất hiện trong cảnh này. Nhấp vào thẻ để chọn.`
                : `Choose up to ${maxSelectable} characters for this scene. Click a card to toggle.`)}
          </DialogDescription>
        </DialogHeader>

        {/* Search input */}
        <div className="relative mt-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isVi
                ? "Tìm nhân vật..."
                : "Search characters..."
            }
            className="pl-9 h-9 text-xs"
          />
        </div>

        {/* Characters Grid */}
        <div className="flex-1 min-h-[220px] max-h-[420px] overflow-y-auto mt-3 pr-1">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <User className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm font-medium">
                {isVi ? "Không tìm thấy nhân vật nào" : "No characters found"}
              </p>
              <p className="text-xs mt-1">
                {isVi
                  ? "Hãy thêm nhân vật mới trong tab Thư viện."
                  : "Add new characters in the Library tab."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {filtered.map((c) => {
                const isSelected = tempSelected.includes(c.id)
                const isMaxReached =
                  tempSelected.length >= maxSelectable && !isSelected

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCharacter(c.id)}
                    disabled={isMaxReached}
                    className={cn(
                      "group relative flex flex-col rounded-xl border text-left overflow-hidden transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      isSelected
                        ? "border-primary bg-primary/5 ring-2 ring-primary/40 shadow-xs"
                        : "border-border bg-card hover:border-foreground/30 hover:bg-muted/30",
                      isMaxReached && "opacity-40 cursor-not-allowed"
                    )}
                  >
                    {/* Thumbnail Image */}
                    <div className="relative w-full aspect-square bg-muted/40 overflow-hidden">
                      {c.imageAssetId ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/studio/assets/${c.imageAssetId}`}
                          alt={c.name}
                          className="h-full w-full object-contain p-1.5 transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                          <User className="h-10 w-10" />
                        </div>
                      )}

                      {/* Check badge */}
                      {isSelected && (
                        <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="px-2.5 py-2 min-w-0 space-y-0.5">
                      <h4 className="font-medium text-xs text-foreground line-clamp-2 leading-snug" title={c.name}>
                        {c.name}
                      </h4>
                      <p className="font-mono text-[10px] text-muted-foreground truncate">
                        {c.slug}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 mt-2">
          <span className="text-xs text-muted-foreground">
            {isVi
              ? `Đã chọn ${tempSelected.length}/${maxSelectable} nhân vật`
              : `Selected ${tempSelected.length}/${maxSelectable} characters`}
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8"
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleSave}
              className="h-8"
            >
              {isVi ? "Xác nhận chọn" : "Confirm selection"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* =========================================================
 * 2. SettingPickerDialog
 * ========================================================= */
export interface SettingPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: LibraryItemView[]
  selectedId: string | null
  onConfirm: (selectedId: string | null) => void
  title?: string
  description?: string
  locale: Locale
}

export function SettingPickerDialog({
  open,
  onOpenChange,
  settings,
  selectedId,
  onConfirm,
  title,
  description,
  locale,
}: SettingPickerDialogProps) {
  const isVi = locale === "vi"
  const [search, setSearch] = useState("")
  const [tempSelected, setTempSelected] = useState<string | null>(selectedId)

  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setTempSelected(selectedId)
      setSearch("")
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return settings
    return settings.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    )
  }, [settings, search])

  function handleSave() {
    onConfirm(tempSelected)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-4xl max-h-[85vh] flex flex-col p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base md:text-lg">
            <MapPin className="h-5 w-5 text-primary" />
            {title ??
              (isVi ? "Chọn bối cảnh cho cảnh" : "Select setting for scene")}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {description ??
              (isVi
                ? "Chọn bối cảnh không gian cho phân cảnh. Nhấp vào thẻ để chọn hoặc chọn không bối cảnh."
                : "Choose the environment / setting for this scene. Click to select or choose none.")}
          </DialogDescription>
        </DialogHeader>

        {/* Search input */}
        <div className="relative mt-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isVi
                ? "Tìm bối cảnh..."
                : "Search settings..."
            }
            className="pl-9 h-9 text-xs"
          />
        </div>

        {/* Settings Grid */}
        <div className="flex-1 min-h-[220px] max-h-[420px] overflow-y-auto mt-3 pr-1">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {/* Option: No setting */}
            <button
              type="button"
              onClick={() => setTempSelected(null)}
              className={cn(
                "group relative flex flex-col rounded-xl border overflow-hidden text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                tempSelected === null
                  ? "border-primary bg-primary/5 ring-2 ring-primary/40 shadow-xs"
                  : "border-border bg-card hover:border-foreground/30 hover:bg-muted/30"
              )}
            >
              <div className="flex aspect-video w-full items-center justify-center bg-muted/20 text-muted-foreground">
                <ImageOff className="h-6 w-6 opacity-40" />
              </div>
              <div className="px-2 py-1.5">
                <span className="font-medium text-xs text-foreground">
                  {isVi ? "Không chọn" : "None"}
                </span>
              </div>
              {tempSelected === null && (
                <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </button>

            {filtered.map((s) => {
              const isSelected = tempSelected === s.id

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setTempSelected(s.id)}
                  className={cn(
                    "group relative flex flex-col rounded-xl border text-left overflow-hidden transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isSelected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/40 shadow-xs"
                      : "border-border bg-card hover:border-foreground/30 hover:bg-muted/30"
                  )}
                >
                  {/* Setting image thumbnail (16:9 ratio) */}
                  <div className="relative w-full aspect-video bg-muted/40 overflow-hidden">
                    {s.imageAssetId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/studio/assets/${s.imageAssetId}`}
                        alt={s.name}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                        <MapPin className="h-7 w-7" />
                      </div>
                    )}

                    {isSelected && (
                      <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="px-2.5 py-2 min-w-0 space-y-0.5">
                    <h4 className="font-medium text-xs text-foreground line-clamp-2 leading-snug" title={s.name}>
                      {s.name}
                    </h4>
                    <p className="font-mono text-[10px] text-muted-foreground truncate">
                      {s.slug}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 mt-2">
          <span className="text-xs text-muted-foreground">
            {tempSelected
              ? isVi
                ? "Đã chọn 1 bối cảnh"
                : "1 setting selected"
              : isVi
                ? "Chưa chọn bối cảnh nào"
                : "No setting selected"}
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8"
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleSave}
              className="h-8"
            >
              {isVi ? "Xác nhận chọn" : "Confirm selection"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* =========================================================
 * 3. LibraryItemDetailDialog: big image, name, description
 * ========================================================= */
export function LibraryItemDetailDialog({
  item,
  onOpenChange,
  onRemove,
  onChange,
  locale,
}: {
  item: LibraryItemView | null
  onOpenChange: (open: boolean) => void
  onRemove?: () => void
  onChange?: () => void
  locale: Locale
}) {
  const isVi = locale === "vi"
  const isSetting = item?.kind === "setting"
  return (
    <Dialog open={item !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg p-4 sm:p-6">
        {item && (
          <>
            <DialogHeader>
              <DialogTitle>{item.name}</DialogTitle>
              <DialogDescription className="font-mono text-xs">
                {item.slug}
              </DialogDescription>
            </DialogHeader>
            <div
              className={cn(
                "w-full overflow-hidden rounded-lg bg-muted/40",
                isSetting ? "aspect-video" : "aspect-square max-h-80"
              )}
            >
              {item.imageAssetId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/studio/assets/${item.imageAssetId}`}
                  alt={item.name}
                  className={cn(
                    "h-full w-full",
                    isSetting ? "object-cover" : "object-contain"
                  )}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                  {isSetting ? (
                    <ImageOff className="h-10 w-10" />
                  ) : (
                    <User className="h-10 w-10" />
                  )}
                </div>
              )}
            </div>
            {item.description && (
              <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-sm text-muted-foreground">
                {item.description}
              </p>
            )}
            {(onRemove || onChange) && (
              <DialogFooter className="gap-2">
                {onRemove && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onRemove()
                      onOpenChange(false)
                    }}
                    className="text-destructive hover:text-destructive"
                  >
                    {isVi ? "Bỏ khỏi danh sách" : "Remove"}
                  </Button>
                )}
                {onChange && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false)
                      onChange()
                    }}
                  >
                    {isVi ? "Đổi" : "Change"}
                  </Button>
                )}
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* Compact round thumbnail used outside dialogs; click opens details. */
export function LibraryAvatar({
  item,
  onClick,
  size = "md",
  showLabel = false,
}: {
  item: LibraryItemView
  onClick: () => void
  size?: "sm" | "md"
  showLabel?: boolean
}) {
  const isSetting = item.kind === "setting"

  const thumbSizeClass = showLabel
    ? size === "sm"
      ? isSetting
        ? "h-7 w-10"
        : "h-7 w-7"
      : isSetting
        ? "h-8 w-12"
        : "h-8 w-8"
    : size === "sm"
      ? isSetting
        ? "h-8 w-12"
        : "h-8 w-8"
      : isSetting
        ? "h-10 w-16"
        : "h-10 w-10"

  return (
    <button
      type="button"
      onClick={onClick}
      title={item.name}
      aria-label={item.name}
      className={cn(
        "relative shrink-0 overflow-hidden border border-border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        showLabel
          ? cn(
              "inline-flex max-w-[180px] items-center gap-1.5 bg-muted/30 p-0.5 pr-2.5 text-xs font-medium text-foreground hover:border-primary/50 hover:bg-muted/60",
              isSetting ? "rounded-lg" : "rounded-full"
            )
          : cn(
              "bg-muted/40 hover:ring-2 hover:ring-primary/50",
              thumbSizeClass,
              isSetting ? "rounded-md" : "rounded-full"
            )
      )}
    >
      <span
        className={cn(
          "relative block shrink-0 overflow-hidden bg-muted/40",
          showLabel ? cn("border border-border", thumbSizeClass, isSetting ? "rounded-md" : "rounded-full") : "size-full"
        )}
      >
        {item.imageAssetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/studio/assets/${item.imageAssetId}`}
            alt=""
            className={cn(
              "h-full w-full",
              isSetting ? "object-cover" : "object-cover object-top"
            )}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
            {item.name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </span>
      {showLabel ? <span className="truncate">{item.name}</span> : null}
    </button>
  )
}
