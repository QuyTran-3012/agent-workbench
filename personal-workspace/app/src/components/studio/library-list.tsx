"use client"

import {
  MapPin,
  Pencil,
  Plus,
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
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LibraryItemView, LibraryKind } from "@/modules/studio/library"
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <Card
              key={item.id}
              onClick={() => handleEdit(item)}
              className="group relative flex cursor-pointer flex-col overflow-hidden transition-all hover:border-primary/50 hover:shadow-md"
            >
              {/* Image banner / placeholder */}
              <div className="relative aspect-video w-full overflow-hidden bg-muted">
                {item.imageAssetId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/studio/assets/${item.imageAssetId}`}
                    alt={item.name}
                    className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-muted-foreground/50">
                    {item.kind === "character" ? (
                      <User className="size-10" />
                    ) : (
                      <MapPin className="size-10" />
                    )}
                  </div>
                )}
                {/* Usage badge */}
                <div className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium text-foreground backdrop-blur-xs">
                  <Video className="size-3 text-muted-foreground" />
                  <span>{item.usedBy}</span>
                </div>
              </div>

              {/* Card content */}
              <CardContent className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-foreground">
                      {item.name}
                    </h3>
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.slug}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleEdit(item)
                    }}
                    title={s.editBtn}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                </div>

                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {item.description}
                </p>

                <div className="mt-auto pt-2 text-xs text-muted-foreground">
                  {s.usedByCount(item.usedBy)}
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
    </div>
  )
}
