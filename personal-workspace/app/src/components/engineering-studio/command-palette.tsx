"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FileText, GraduationCap, Search } from "lucide-react"

import { normalizeSearchText } from "@/components/engineering-studio/course-sidebar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { dictionaries, type Locale } from "@/lib/i18n"

export interface RawPaletteSourceItem {
  id: string
  title: string
}

export interface PaletteItem {
  id: string
  title: string
  category: "lesson" | "capstone" | "resource"
  href: string
  badge: string
}

export function buildPaletteItems(params: {
  lessons: RawPaletteSourceItem[]
  capstones: RawPaletteSourceItem[]
  resources: RawPaletteSourceItem[]
  locale?: Locale
}): PaletteItem[] {
  const t = dictionaries[params.locale ?? "vi"].engineeringStudio
  const lessonBadge = t.lessonLabel
  const resourceBadge = t.resource

  const lessonItems: PaletteItem[] = params.lessons.map((l) => ({
    id: l.id,
    title: l.title,
    category: "lesson",
    href: `/engineering-studio/lessons/${l.id}`,
    badge: `${lessonBadge} ${l.id}`,
  }))

  const capstoneItems: PaletteItem[] = params.capstones.map((c) => ({
    id: c.id,
    title: c.title,
    category: "capstone",
    href: `/engineering-studio/capstones/${c.id}`,
    badge: `${t.capstone} ${c.id}`,
  }))

  const resourceItems: PaletteItem[] = params.resources.map((r) => ({
    id: r.id,
    title: r.title,
    category: "resource",
    href: `/engineering-studio/resources/${r.id}`,
    badge: resourceBadge,
  }))

  return [...lessonItems, ...capstoneItems, ...resourceItems]
}

export function filterPaletteItems(
  items: PaletteItem[],
  query: string
): PaletteItem[] {
  const normalized = normalizeSearchText(query.trim())
  if (!normalized) return items

  return items.filter((item) => {
    const idMatch = normalizeSearchText(item.id).includes(normalized)
    const titleMatch = normalizeSearchText(item.title).includes(normalized)
    const badgeMatch = normalizeSearchText(item.badge).includes(normalized)
    const categoryMatch = normalizeSearchText(item.category).includes(normalized)
    return idMatch || titleMatch || badgeMatch || categoryMatch
  })
}

export function calculateNextIndex(
  currentIndex: number,
  direction: "up" | "down",
  totalItems: number
): number {
  if (totalItems <= 0) return -1
  if (direction === "down") {
    if (currentIndex < 0 || currentIndex >= totalItems - 1) return 0
    return currentIndex + 1
  }
  if (direction === "up") {
    if (currentIndex <= 0 || currentIndex >= totalItems) return totalItems - 1
    return currentIndex - 1
  }
  return currentIndex
}

export interface CommandPaletteProps {
  items?: PaletteItem[]
  lessons?: RawPaletteSourceItem[]
  capstones?: RawPaletteSourceItem[]
  resources?: RawPaletteSourceItem[]
  locale?: Locale
}

export function CommandPalette({
  items: propItems,
  lessons = [],
  capstones = [],
  resources = [],
  locale = "vi",
}: CommandPaletteProps) {
  const router = useRouter()
  const t = dictionaries[locale].engineeringStudio
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [selectedIndex, setSelectedIndex] = useState(0)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  const allItems = useMemo(() => {
    if (propItems && propItems.length > 0) return propItems
    return buildPaletteItems({ lessons, capstones, resources, locale })
  }, [propItems, lessons, capstones, resources, locale])

  const filteredItems = useMemo(
    () => filterPaletteItems(allItems, query),
    [allItems, query]
  )

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((prev) => {
          if (!prev) {
            setQuery("")
            setSelectedIndex(0)
          }
          return !prev
        })
      }
    }

    const handleCustomOpen = () => {
      setQuery("")
      setSelectedIndex(0)
      setOpen(true)
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("open-command-palette", handleCustomOpen)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("open-command-palette", handleCustomOpen)
    }
  }, [])

  useEffect(() => {
    if (selectedIndex >= 0 && itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex]?.scrollIntoView({
        block: "nearest",
      })
    }
  }, [selectedIndex])

  const handleSelect = (item: PaletteItem) => {
    setOpen(false)
    router.push(item.href)
  }

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelectedIndex((curr) =>
        calculateNextIndex(curr, "down", filteredItems.length)
      )
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelectedIndex((curr) =>
        calculateNextIndex(curr, "up", filteredItems.length)
      )
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (selectedIndex >= 0 && selectedIndex < filteredItems.length) {
        handleSelect(filteredItems[selectedIndex])
      }
    } else if (e.key === "Escape") {
      e.preventDefault()
      setOpen(false)
    }
  }

  const getCategoryIcon = (category: PaletteItem["category"]) => {
    switch (category) {
      case "lesson":
        return <GraduationCap className="size-4 shrink-0 text-primary" />
      case "capstone":
        return <GraduationCap className="size-4 shrink-0 text-emerald-500" />
      case "resource":
        return <FileText className="size-4 shrink-0 text-amber-500" />
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      setQuery("")
      setSelectedIndex(0)
    }
  }

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value)
    setSelectedIndex(0)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-xl gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 shadow-2xl sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{t.commandPaletteTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          {t.commandPalettePlaceholder}
        </DialogDescription>

        <div className="flex items-center border-b border-border px-3 py-2.5">
          <Search className="mr-2 size-4 shrink-0 text-muted-foreground" />
          <Input
            value={query}
            onChange={handleQueryChange}
            onKeyDown={handleInputKeyDown}
            placeholder={t.commandPalettePlaceholder}
            className="h-8 border-0 bg-transparent px-0 text-sm shadow-none outline-none focus-visible:border-0 focus-visible:ring-0"
            autoFocus
          />
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filteredItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              {t.commandPaletteEmpty}
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const isSelected = index === selectedIndex
              return (
                <button
                  key={`${item.category}-${item.id}`}
                  ref={(el) => {
                    itemRefs.current[index] = el
                  }}
                  type="button"
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-foreground hover:bg-accent/60"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {getCategoryIcon(item.category)}
                    <span className="truncate">{item.title}</span>
                  </div>
                  <span className="ml-2 shrink-0 rounded bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {item.badge}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
          <span>{t.commandPaletteNavigateHint}</span>
          <span>
            {filteredItems.length} {t.commandPaletteResults}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
