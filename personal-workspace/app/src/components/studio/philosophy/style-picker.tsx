"use client"

import { useState } from "react"
import { Check, Palette } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { CombinationPresetView, MoodView, StyleView } from "@/modules/studio/philosophy/styles"

export const CATEGORY_LABELS: Record<string, string> = {
  // 3 nhóm cũ
  illustration: "Minh họa",
  photorealism: "Ảnh thực",
  landscape: "Thiên nhiên & phong cảnh",
  // 8 nhóm nguồn (category slugs từ types.ts)
  "cinematic-film": "Cinematic & Film",
  "animation-2d": "2D Animation & Illustration",
  "nature-landscape": "Nature & Landscape",
  "surreal-artistic": "Surrealism & Artistic",
  "animation-3d": "3D Animation & Fantasy",
  "digital-futuristic": "Modern Digital & Futuristic",
  "retro-nostalgic": "Retro & Nostalgic",
  "dark-experimental": "Dark & Experimental",
  // Nhãn trực tiếp nếu category là tên nhóm nguồn
  "Cinematic & Film": "Cinematic & Film",
  "2D Animation & Illustration": "2D Animation & Illustration",
  "Nature & Landscape": "Nature & Landscape",
  "Surrealism & Artistic": "Surrealism & Artistic",
  "3D Animation & Fantasy": "3D Animation & Fantasy",
  "Modern Digital & Futuristic": "Modern Digital & Futuristic",
  "Retro & Nostalgic": "Retro & Nostalgic",
  "Dark & Experimental": "Dark & Experimental",
}

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? (category.trim() ? category : "Khác")
}

export interface StyleGroup {
  category: string
  label: string
  items: StyleView[]
}

export function groupStyles(styles: StyleView[]): StyleGroup[] {
  const groupsMap = new Map<string, StyleView[]>()
  for (const s of styles) {
    const cat = s.category || "unknown"
    const list = groupsMap.get(cat)
    if (list) {
      list.push(s)
    } else {
      groupsMap.set(cat, [s])
    }
  }

  return Array.from(groupsMap.entries()).map(([category, items]) => ({
    category,
    label: getCategoryLabel(category),
    items,
  }))
}

export function isValidColorValue(c: string): boolean {
  if (!c || typeof c !== "string") return false
  const trimmed = c.trim()
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return true
  }
  if (/^(rgb|hsl)a?\(.+\)$/i.test(trimmed)) {
    return true
  }
  return false
}

export function hasValidPreview(src?: string | null): boolean {
  return typeof src === "string" && src.trim().length > 0
}

export function handleStylePick(
  id: string | null,
  all: boolean | undefined,
  onChange: (id: string | null, applyToAll?: boolean) => void
) {
  onChange(id, all)
}

/** Mũi tên / Home / End chuyển tab và đưa focus sang tab mới (roving tabindex). */
export function rovingTabKeyDown<T extends string>(
  e: React.KeyboardEvent<HTMLElement>,
  ids: T[],
  current: T,
  select: (id: T) => void
) {
  const idx = ids.indexOf(current)
  if (idx === -1) return
  let next: number
  if (e.key === "ArrowRight") next = (idx + 1) % ids.length
  else if (e.key === "ArrowLeft") next = (idx - 1 + ids.length) % ids.length
  else if (e.key === "Home") next = 0
  else if (e.key === "End") next = ids.length - 1
  else return
  e.preventDefault()
  select(ids[next]!)
  e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
}

export interface StylePickerProps {
  styles: StyleView[]
  moods?: MoodView[]
  presets?: CombinationPresetView[]
  value: string | null
  onChange: (id: string | null, applyToAll?: boolean) => void
  disabled?: boolean
  title: string
  emptyLabel: string
  inheritLabel?: string
  /** Chỉ video mới có "áp dụng cho tất cả cảnh". */
  allowApplyAll?: boolean
  size?: "sm" | "xs"
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
}

export function StylePickerPanel(props: {
  styles: StyleView[]
  moods?: MoodView[]
  presets?: CombinationPresetView[]
  value: string | null
  title: string
  inheritLabel?: string
  allowApplyAll?: boolean
  onPick: (id: string | null, all?: boolean) => void
}) {
  const {
    styles,
    moods = [],
    presets = [],
    value,
    title,
    inheritLabel,
    allowApplyAll,
    onPick,
  } = props

  const groups = groupStyles(styles)

  // Find initial category from current selected value if possible
  const selectedStyle = styles.find((s) => s.id === value)
  const initialCat = selectedStyle?.category || (groups[0]?.category ?? "")

  const [mainTab, setMainTab] = useState<"style" | "mood" | "preset">("style")
  const [activeCategory, setActiveCategory] = useState<string>(initialCat)

  const currentGroup = groups.find((g) => g.category === activeCategory) ?? groups[0]

  const mainTabs: Array<"style" | "mood" | "preset"> = ["style", "mood", "preset"]
  const handlePrimaryKeyDown = (e: React.KeyboardEvent<HTMLElement>, cur: "style" | "mood" | "preset") =>
    rovingTabKeyDown(e, mainTabs, cur, setMainTab)

  const categoryIds = groups.map((g) => g.category)
  const handleCategoryKeyDown = (e: React.KeyboardEvent<HTMLElement>, curCategory: string) =>
    rovingTabKeyDown(e, categoryIds, curCategory, setActiveCategory)

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="text-xs">
          Ảnh xem trước chỉ minh họa; ảnh thật do model ảnh tạo theo prompt của style.
        </DialogDescription>
      </DialogHeader>

      <div
        role="tablist"
        aria-label="Thư viện hình ảnh"
        className="flex border-b border-border gap-1"
      >
        <button
          role="tab"
          type="button"
          id="tab-style"
          aria-selected={mainTab === "style"}
          aria-controls="panel-style"
          tabIndex={mainTab === "style" ? 0 : -1}
          onClick={() => setMainTab("style")}
          onKeyDown={(e) => handlePrimaryKeyDown(e, "style")}
          className={cn(
            "px-3 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors",
            mainTab === "style"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {`Style (${styles.length})`}
        </button>
        <button
          role="tab"
          type="button"
          id="tab-mood"
          aria-selected={mainTab === "mood"}
          aria-controls="panel-mood"
          tabIndex={mainTab === "mood" ? 0 : -1}
          onClick={() => setMainTab("mood")}
          onKeyDown={(e) => handlePrimaryKeyDown(e, "mood")}
          className={cn(
            "px-3 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors",
            mainTab === "mood"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {`Mood (${moods.length})`}
        </button>
        <button
          role="tab"
          type="button"
          id="tab-preset"
          aria-selected={mainTab === "preset"}
          aria-controls="panel-preset"
          tabIndex={mainTab === "preset" ? 0 : -1}
          onClick={() => setMainTab("preset")}
          onKeyDown={(e) => handlePrimaryKeyDown(e, "preset")}
          className={cn(
            "px-3 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors",
            mainTab === "preset"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {`Preset (${presets.length})`}
        </button>
      </div>

      {mainTab === "style" && (
        <div
          role="tabpanel"
          id="panel-style"
          aria-labelledby="tab-style"
          className="space-y-3 pt-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant={value === null ? "default" : "outline"}
              size="sm"
              onClick={() => onPick(null)}
            >
              {inheritLabel ?? "Không dùng style"}
            </Button>
          </div>

          {groups.length > 0 && (
            <div
              role="tablist"
              aria-label="Danh mục Style"
              className="flex flex-wrap gap-1.5 border-b border-border/50 pb-2 pt-1"
            >
              {groups.map((g) => {
                const isSelected = g.category === (currentGroup?.category ?? "")
                return (
                  <button
                    key={g.category}
                    role="tab"
                    type="button"
                    id={`tab-category-${g.category}`}
                    aria-selected={isSelected}
                    aria-controls={`panel-category-${g.category}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveCategory(g.category)}
                    onKeyDown={(e) => handleCategoryKeyDown(e, g.category)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                    )}
                  >
                    {`${g.label} (${g.items.length})`}
                  </button>
                )
              })}
            </div>
          )}

          {currentGroup && (
            <div
              role="tabpanel"
              id={`panel-category-${currentGroup.category}`}
              aria-labelledby={`tab-category-${currentGroup.category}`}
              className="space-y-2"
            >
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {currentGroup.items.map((s) => {
                  const validSwatches = s.palette.filter(isValidColorValue)
                  return (
                    <li
                      key={s.id}
                      className={cn(
                        "overflow-hidden rounded-lg border bg-card text-card-foreground",
                        s.id === value ? "border-primary ring-1 ring-primary" : "border-border"
                      )}
                    >
                      {hasValidPreview(s.previewImage) ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={s.previewImage}
                          alt={s.name}
                          loading="lazy"
                          className="aspect-video w-full object-cover"
                        />
                      ) : (
                        <div
                          className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground"
                          aria-hidden="true"
                          data-slot="style-preview-placeholder"
                        >
                          <Palette className="size-8 opacity-40" />
                        </div>
                      )}
                      <div className="space-y-1.5 p-2">
                        <div>
                          <p className="flex items-center gap-1 text-sm font-medium">
                            {s.id === value && <Check className="size-3.5 text-primary shrink-0" />}
                            <span>{s.name}</span>
                          </p>
                          {s.sourceLabel ? (
                            <p className="text-[11px] text-muted-foreground">{s.sourceLabel}</p>
                          ) : null}
                        </div>
                        <p className="line-clamp-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          {s.detailsStyle}
                        </p>
                        {s.suitableFor.length > 0 && (
                          <p className="text-xs text-muted-foreground">Hợp: {s.suitableFor.join(", ")}</p>
                        )}
                        {validSwatches.length > 0 ? (
                          <div className="flex gap-1" aria-hidden="true">
                            {validSwatches.map((c) => (
                              <span
                                key={c}
                                className="size-3.5 rounded-full border border-border"
                                style={{ background: c }}
                              />
                            ))}
                          </div>
                        ) : s.paletteDescription ? (
                          <p className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                            Màu: {s.paletteDescription}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <Button type="button" size="xs" variant="outline" onClick={() => onPick(s.id)}>
                            Chọn
                          </Button>
                          {allowApplyAll && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => onPick(s.id, true)}
                            >
                              Chọn cho mọi cảnh
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {mainTab === "mood" && (
        <div
          role="tabpanel"
          id="panel-mood"
          aria-labelledby="tab-mood"
          className="space-y-3 pt-2"
        >
          <div className="rounded-md border border-border/60 bg-muted/40 p-2.5 text-xs text-muted-foreground">
            Thư viện {moods.length} Mood cảm xúc & hình ảnh (Chế độ xem tham khảo, không lưu vào video).
          </div>
          {moods.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">Chưa có dữ liệu mood.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {moods.map((m) => (
                <li
                  key={m.id}
                  className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
                >
                  {hasValidPreview(m.previewImage) ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={m.previewImage}
                      alt={m.name}
                      loading="lazy"
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground"
                      aria-hidden="true"
                      data-slot="mood-preview-placeholder"
                    >
                      <Palette className="size-8 opacity-40" />
                    </div>
                  )}
                  <div className="space-y-1.5 p-2.5">
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <p className="text-sm font-medium">{m.name}</p>
                        {m.sourceLabel && (
                          <p className="text-[11px] text-muted-foreground">{m.sourceLabel}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {m.groupName}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {m.descriptionVi}
                    </p>
                    {m.suitableFor.length > 0 && (
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        Hợp: {m.suitableFor.join(", ")}
                      </p>
                    )}
                    <div className="space-y-0.5 text-[11px] text-muted-foreground">
                      <p>Nhịp: {m.pacing}</p>
                      <p>Nhạc: {m.musicDirection}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {mainTab === "preset" && (
        <div
          role="tabpanel"
          id="panel-preset"
          aria-labelledby="tab-preset"
          className="space-y-3 pt-2"
        >
          <div className="rounded-md border border-border/60 bg-muted/40 p-2.5 text-xs text-muted-foreground">
            Thư viện {presets.length} Tổ hợp Style & Mood (Chế độ xem tham khảo, không lưu vào video).
          </div>
          {presets.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">Chưa có dữ liệu preset.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {presets.map((p) => (
                <li
                  key={p.id}
                  className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
                >
                  {hasValidPreview(p.previewImage) ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={p.previewImage}
                      alt={p.name}
                      loading="lazy"
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground"
                      aria-hidden="true"
                      data-slot="preset-preview-placeholder"
                    >
                      <Palette className="size-8 opacity-40" />
                    </div>
                  )}
                  <div className="space-y-1.5 p-2.5">
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <p className="text-sm font-medium">{p.name}</p>
                        {p.sourceLabel && (
                          <p className="text-[11px] text-muted-foreground">{p.sourceLabel}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        Tổ hợp
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {p.descriptionVi}
                    </p>
                    {p.suitableFor.length > 0 && (
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        Hợp: {p.suitableFor.join(", ")}
                      </p>
                    )}
                    {p.paletteDescription && (
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        Màu: {p.paletteDescription}
                      </p>
                    )}
                    <div className="space-y-0.5 text-[11px] text-muted-foreground">
                      <p>Ánh sáng: {p.lighting}</p>
                      <p>Thời lượng: {p.recommendedShotSeconds}s (video {p.recommendedVideoSeconds}s)</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  )
}

/** Nút hiện style đang chọn; bấm để mở thư viện style có ảnh xem trước. `inheritLabel` có thì cho chọn "theo video". */
export function StylePicker(props: StylePickerProps) {
  const {
    styles,
    moods,
    presets,
    value,
    onChange,
    disabled,
    title,
    emptyLabel,
    inheritLabel,
    allowApplyAll,
    size = "sm",
    open: controlledOpen,
    onOpenChange,
    defaultOpen = false,
  } = props

  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setUncontrolledOpen(next)
    }
    onOpenChange?.(next)
  }

  const current = styles.find((s) => s.id === value)

  const pick = (id: string | null, all = false) => {
    setOpen(false)
    handleStylePick(id, all, onChange)
  }

  return (
    <>
      <Button type="button" variant="outline" size={size} disabled={disabled} onClick={() => setOpen(true)}>
        <Palette className="size-4" /> {current ? current.name : emptyLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-3xl">
          <StylePickerPanel
            styles={styles}
            moods={moods}
            presets={presets}
            value={value}
            title={title}
            inheritLabel={inheritLabel}
            allowApplyAll={allowApplyAll}
            onPick={pick}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

