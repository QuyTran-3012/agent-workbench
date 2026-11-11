"use client"

import { Popover } from "@base-ui/react/popover"
import { Search, SlidersHorizontal, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  buildTasksUrl,
  countActiveTaskFilters,
  getTasksMessages,
  hasActiveTaskFilters,
  normalizeQueryArray,
} from "@/modules/tasks/messages"
import {
  TASK_ARCHIVE_FILTERS,
  TASK_DUE_FILTERS,
  TASK_PRIORITIES,
  TASK_SEARCH_MAX_LENGTH,
  TASK_SORT_OPTIONS,
  TASK_STATUSES,
  TASK_TYPES,
  type TaskArchiveFilter,
  type TaskDueFilter,
  type TaskListQuery,
  type TaskPriority,
  type TaskSort,
  type TaskStatus,
  type TaskType,
} from "@/modules/tasks/types"

export type TaskFiltersProps = {
  locale: Locale
  query: TaskListQuery
  availableLabels: string[]
  isPending?: boolean
  onNavigate?: (url: string) => void
  rightSlot?: React.ReactNode
}

type FilterDraft = {
  type: TaskType[]
  status: TaskStatus[]
  priority: TaskPriority[]
  due: TaskDueFilter
  label: string
  archive: TaskArchiveFilter
  sort: TaskSort
  attention?: TaskListQuery["attention"]
}

function queryToDraft(query: TaskListQuery): FilterDraft {
  return {
    type: normalizeQueryArray(query.type),
    status: normalizeQueryArray(query.status),
    priority: normalizeQueryArray(query.priority),
    due: query.due ?? "all",
    label: query.label ?? "",
    archive: query.archive ?? "active",
    sort: query.sort ?? "updated_desc",
    attention: query.attention,
  }
}

function toggleArrayItem<T extends string>(list: readonly T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value]
}

export function TaskFilters({
  locale,
  query,
  availableLabels,
  isPending: externalPending = false,
  onNavigate,
  rightSlot,
}: TaskFiltersProps) {
  const router = useRouter()
  const [navPending, startTransition] = useTransition()
  const isPending = externalPending || navPending
  const t = getTasksMessages(locale)

  const propQ = query.q ?? ""
  const [searchText, setSearchText] = useState(propQ)
  const debounceRef = useRef<number | null>(null)
  const userEditVersionRef = useRef(0)
  const lastDispatchedQRef = useRef(propQ)
  const pendingDispatchesRef = useRef<Array<{ version: number; q: string }>>([])
  const isPopStateRef = useRef(false)

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [mobileDraft, setMobileDraft] = useState<FilterDraft>(() =>
    queryToDraft(query)
  )
  const [desktopPopoverOpen, setDesktopPopoverOpen] = useState(false)

  // Track browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      isPopStateRef.current = true
    }
    window.addEventListener("popstate", handlePopState)
    return () => {
      window.removeEventListener("popstate", handlePopState)
    }
  }, [])

  // Synchronize searchText and handle delayed responses vs external navigations
  useEffect(() => {
    // 1. Browser Back/Forward navigation
    if (isPopStateRef.current) {
      isPopStateRef.current = false
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current)
        debounceRef.current = null
      }
      setSearchText(propQ)
      userEditVersionRef.current += 1
      lastDispatchedQRef.current = propQ
      pendingDispatchesRef.current = []
      return
    }

    // 2. Check if this prop update corresponds to an in-flight search dispatched by this component
    const matchingIndex = pendingDispatchesRef.current.findIndex(
      (d) => d.q === propQ
    )

    if (matchingIndex !== -1) {
      const matchingDispatch = pendingDispatchesRef.current[matchingIndex]
      // Discard this dispatch and all prior dispatches (they are now acknowledged or superseded)
      pendingDispatchesRef.current = pendingDispatchesRef.current.slice(
        matchingIndex + 1
      )

      // If user typed newer input after this search was dispatched:
      if (matchingDispatch.version < userEditVersionRef.current) {
        // Keep user's newer input, do NOT cancel active debounce
        return
      }

      // Latest dispatched search resolved and user hasn't typed anything newer
      return
    }

    // 3. External query update (e.g. parent passed new query, external link, or programmatic navigation)
    if (propQ !== lastDispatchedQRef.current) {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current)
        debounceRef.current = null
      }
      setSearchText(propQ)
      userEditVersionRef.current += 1
      lastDispatchedQRef.current = propQ
      pendingDispatchesRef.current = []
    }
  }, [query, propQ])

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current)
      }
    }
  }, [])

  function navigateTo(
    nextQuery: Partial<TaskListQuery>,
    replace = false,
    explicitQ?: string
  ) {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }

    let qToUse: string | undefined
    if (explicitQ !== undefined) {
      qToUse = explicitQ.trim().slice(0, TASK_SEARCH_MAX_LENGTH) || undefined
    } else if ("q" in nextQuery && nextQuery.q !== query.q) {
      qToUse = nextQuery.q
    } else {
      qToUse = searchText.trim().slice(0, TASK_SEARCH_MAX_LENGTH) || undefined
    }

    const mergedQuery: Partial<TaskListQuery> = {
      ...nextQuery,
      q: qToUse,
      page: 1,
    }

    const normalizedQ = qToUse ?? ""
    lastDispatchedQRef.current = normalizedQ
    pendingDispatchesRef.current.push({
      version: userEditVersionRef.current,
      q: normalizedQ,
    })

    const url = buildTasksUrl(mergedQuery)
    if (onNavigate) {
      onNavigate(url)
      return
    }
    startTransition(() => {
      if (replace) {
        router.replace(url)
      } else {
        router.push(url)
      }
    })
  }

  function applySearchValue(nextRaw: string, replace: boolean) {
    const trimmed = nextRaw.trim().slice(0, TASK_SEARCH_MAX_LENGTH)
    navigateTo(
      {
        ...query,
        q: trimmed || undefined,
      },
      replace,
      trimmed
    )
  }

  function handleSearchChange(nextValue: string) {
    userEditVersionRef.current += 1
    setSearchText(nextValue)
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
    }
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null
      applySearchValue(nextValue, true)
    }, 300)
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault()
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
    userEditVersionRef.current += 1
    applySearchValue(searchText, false)
  }

  function handleClearSearch() {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
    userEditVersionRef.current += 1
    setSearchText("")
    navigateTo(
      {
        ...query,
        q: undefined,
      },
      false,
      ""
    )
  }

  function clearAllFilters() {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
    userEditVersionRef.current += 1
    setSearchText("")
    navigateTo(
      {
        q: undefined,
        archive: query.archive === "archived" ? "archived" : "active",
        sort: query.sort ?? "updated_desc",
        pageSize: query.pageSize,
        view: query.view,
        mobileStatus: query.mobileStatus,
      },
      false,
      ""
    )
  }

  const selectedTypes = normalizeQueryArray(query.type)
  const selectedStatuses = normalizeQueryArray(query.status)
  const selectedPriorities = normalizeQueryArray(query.priority)
  const activeArchive: TaskArchiveFilter = query.attention
    ? "active"
    : (query.archive ?? "active")
  const activeDue: TaskDueFilter = query.due ?? "all"
  const activeSort: TaskSort = query.sort ?? "updated_desc"
  const activeLabel = query.label ?? ""

  const totalFilterCount = countActiveTaskFilters(query)
  const popoverFilterCount =
    selectedTypes.length +
    selectedStatuses.length +
    selectedPriorities.length +
    (activeDue !== "all" ? 1 : 0) +
    (activeLabel ? 1 : 0)
  const showChips = hasActiveTaskFilters(query)

  function openMobileSheet() {
    setMobileDraft(queryToDraft(query))
    setMobileSheetOpen(true)
  }

  function handleMobileSheetOpenChange(open: boolean) {
    if (open) {
      setMobileDraft(queryToDraft(query))
    }
    setMobileSheetOpen(open)
  }

  function applyMobileDraft() {
    setMobileSheetOpen(false)
    navigateTo({
      q: searchText.trim() || query.q,
      pageSize: query.pageSize,
      type: mobileDraft.type.length > 0 ? mobileDraft.type : undefined,
      status: mobileDraft.status.length > 0 ? mobileDraft.status : undefined,
      priority:
        mobileDraft.priority.length > 0 ? mobileDraft.priority : undefined,
      due: mobileDraft.due,
      label: mobileDraft.label || undefined,
      archive: mobileDraft.attention ? "active" : mobileDraft.archive,
      attention: mobileDraft.attention,
      sort: mobileDraft.sort,
      view:
        !mobileDraft.attention && mobileDraft.archive === "archived"
          ? "list"
          : query.view,
      mobileStatus: query.mobileStatus,
    })
  }

  function resetMobileDraft() {
    setMobileDraft((prev) => ({
      ...prev,
      type: [],
      status: [],
      priority: [],
      due: "all",
      label: "",
      attention: undefined,
    }))
  }

  const labelOptions =
    activeLabel && !availableLabels.includes(activeLabel)
      ? [activeLabel, ...availableLabels]
      : availableLabels

  return (
    <section
      aria-label={t.filters.filterButton}
      className="flex flex-col gap-3"
      data-pending={isPending ? "true" : undefined}
    >
      {/* Top row: View Switcher (List / Board) + Active / Archived switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: View switcher [List | Board] */}
        <div
          role="group"
          aria-label={t.board.viewBoardLabel}
          className="inline-flex rounded-lg border border-border bg-card p-1"
        >
          <button
            type="button"
            aria-pressed={query.view !== "board"}
            disabled={isPending}
            onClick={() =>
              navigateTo({
                ...query,
                view: "list",
              })
            }
            className={cn(
              "inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8",
              query.view !== "board"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.board.viewListLabel}
          </button>
          <button
            type="button"
            aria-pressed={query.view === "board"}
            disabled={isPending}
            onClick={() =>
              navigateTo({
                ...query,
                view: "board",
                archive: "active",
              })
            }
            className={cn(
              "inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8",
              query.view === "board"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {t.board.viewBoardLabel}
          </button>
        </div>

        {/* Right: Active / Archived switcher */}
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={t.filters.archiveLabel}
            className="inline-flex rounded-lg border border-border bg-card p-1"
          >
            {TASK_ARCHIVE_FILTERS.map((archiveMode) => {
              const active = activeArchive === archiveMode
              return (
                <button
                  key={archiveMode}
                  type="button"
                  aria-pressed={active}
                  disabled={isPending}
                  onClick={() =>
                    navigateTo({
                      ...query,
                      archive: archiveMode,
                      view: archiveMode === "archived" ? "list" : query.view,
                      attention:
                        archiveMode === "archived" ? undefined : query.attention,
                    })
                  }
                  className={cn(
                    "inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8",
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {t.archiveFilters[archiveMode]}
                </button>
              )
            })}
          </div>

          {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
        </div>
      </div>

      {/* Main toolbar row: search + desktop filter popover / mobile filter sheet + sort */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="relative flex w-full min-w-0 flex-1 items-center"
        >
          <Search
            className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            role="searchbox"
            aria-label={t.filters.searchLabel}
            value={searchText}
            maxLength={TASK_SEARCH_MAX_LENGTH}
            placeholder={t.filters.searchPlaceholder}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="h-11 w-full bg-card pl-9 pr-11 md:h-9 md:pr-9"
          />
          {searchText ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t.filters.searchClear}
              onClick={handleClearSearch}
              className="absolute right-1 size-9 text-muted-foreground hover:text-foreground md:size-7"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {/* Desktop Popover Filter */}
          <div className="hidden md:block">
            <Popover.Root
              open={desktopPopoverOpen}
              onOpenChange={setDesktopPopoverOpen}
            >
              <Popover.Trigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 gap-2 bg-card px-3"
                  />
                }
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                <span>{t.filters.filterButton}</span>
                {popoverFilterCount > 0 ? (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                    {popoverFilterCount}
                  </span>
                ) : null}
              </Popover.Trigger>

              <Popover.Portal>
                <Popover.Positioner
                  align="end"
                  side="bottom"
                  sideOffset={6}
                  className="z-50"
                >
                  <Popover.Popup className="w-[min(92vw,30rem)] origin-(--transform-origin) rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none">
                    <div className="flex flex-col gap-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Type checkboxes */}
                        <fieldset className="flex flex-col gap-2">
                          <legend className="text-xs font-semibold text-muted-foreground">
                            {t.filters.typeLabel}
                          </legend>
                          <div className="flex flex-col gap-1.5">
                            {TASK_TYPES.map((typeVal) => {
                              const checked = selectedTypes.includes(typeVal)
                              return (
                                <label
                                  key={typeVal}
                                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      navigateTo({
                                        ...query,
                                        type: toggleArrayItem(
                                          selectedTypes,
                                          typeVal
                                        ),
                                      })
                                    }
                                    className="size-4 accent-primary"
                                  />
                                  <span>{t.types[typeVal]}</span>
                                </label>
                              )
                            })}
                          </div>
                        </fieldset>

                        {/* Priority checkboxes */}
                        <fieldset className="flex flex-col gap-2">
                          <legend className="text-xs font-semibold text-muted-foreground">
                            {t.filters.priorityLabel}
                          </legend>
                          <div className="flex flex-col gap-1.5">
                            {TASK_PRIORITIES.map((priorityVal) => {
                              const checked =
                                selectedPriorities.includes(priorityVal)
                              return (
                                <label
                                  key={priorityVal}
                                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      navigateTo({
                                        ...query,
                                        priority: toggleArrayItem(
                                          selectedPriorities,
                                          priorityVal
                                        ),
                                      })
                                    }
                                    className="size-4 accent-primary"
                                  />
                                  <span>{t.priorities[priorityVal]}</span>
                                </label>
                              )
                            })}
                          </div>
                        </fieldset>
                      </div>

                      {/* Status checkboxes */}
                      <div className="border-t border-border pt-3">
                        <fieldset className="flex flex-col gap-2">
                          <legend className="text-xs font-semibold text-muted-foreground">
                            {t.filters.statusLabel}
                          </legend>
                          <div className="grid grid-cols-2 gap-1.5">
                            {TASK_STATUSES.map((statusVal) => {
                              const checked = selectedStatuses.includes(statusVal)
                              return (
                                <label
                                  key={statusVal}
                                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      navigateTo({
                                        ...query,
                                        status: toggleArrayItem(
                                          selectedStatuses,
                                          statusVal
                                        ),
                                      })
                                    }
                                    className="size-4 accent-primary"
                                  />
                                  <span>{t.statuses[statusVal]}</span>
                                </label>
                              )
                            })}
                          </div>
                        </fieldset>
                      </div>

                      {/* Due date + Label selects */}
                      <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                          <span>{t.filters.dueLabel}</span>
                          <select
                            aria-label={t.filters.dueLabel}
                            value={activeDue}
                            onChange={(e) =>
                              navigateTo({
                                ...query,
                                due: e.target.value as TaskDueFilter,
                              })
                            }
                            className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {TASK_DUE_FILTERS.map((dueVal) => (
                              <option key={dueVal} value={dueVal}>
                                {t.dueFilters[dueVal]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                          <span>{t.filters.labelFilterLabel}</span>
                          <select
                            aria-label={t.filters.labelFilterLabel}
                            value={activeLabel}
                            onChange={(e) =>
                              navigateTo({
                                ...query,
                                label: e.target.value || undefined,
                              })
                            }
                            className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <option value="">{t.filters.allLabelsOption}</option>
                            {labelOptions.map((labelVal) => (
                              <option key={labelVal} value={labelVal}>
                                {labelVal}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="flex items-center justify-between border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!showChips}
                          onClick={() => {
                            clearAllFilters()
                            setDesktopPopoverOpen(false)
                          }}
                        >
                          {t.filters.resetButton}
                        </Button>
                        <Popover.Close
                          render={
                            <Button type="button" variant="secondary" size="sm" />
                          }
                        >
                          {t.createDialog.success.close}
                        </Popover.Close>
                      </div>
                    </div>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </div>

          {/* Mobile Sheet Trigger */}
          <div className="md:hidden">
            <Button
              type="button"
              variant="outline"
              onClick={openMobileSheet}
              className="min-h-11 gap-2 bg-card px-3.5"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              <span>{t.filters.filterButton}</span>
              {totalFilterCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                  {totalFilterCount}
                </span>
              ) : null}
            </Button>

            <Sheet
              open={mobileSheetOpen}
              onOpenChange={handleMobileSheetOpenChange}
            >
              <SheetContent
                side="right"
                className="w-full max-w-sm gap-0 overflow-hidden p-0"
              >
                <SheetHeader className="shrink-0 border-b border-border pr-12">
                  <SheetTitle>{t.filters.filterSheetTitle}</SheetTitle>
                  <SheetDescription>
                    {t.filters.filterSheetDescription}
                  </SheetDescription>
                </SheetHeader>

                <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
                  {/* Type */}
                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-xs font-semibold text-muted-foreground">
                      {t.filters.typeLabel}
                    </legend>
                    <div className="flex flex-col gap-1">
                      {TASK_TYPES.map((typeVal) => (
                        <label
                          key={typeVal}
                          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted"
                        >
                          <input
                            type="checkbox"
                            checked={mobileDraft.type.includes(typeVal)}
                            onChange={() =>
                              setMobileDraft((prev) => ({
                                ...prev,
                                type: toggleArrayItem(prev.type, typeVal),
                              }))
                            }
                            className="size-4 accent-primary"
                          />
                          <span>{t.types[typeVal]}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Status */}
                  <div className="border-t border-border pt-4">
                    <fieldset className="flex flex-col gap-2">
                      <legend className="text-xs font-semibold text-muted-foreground">
                        {t.filters.statusLabel}
                      </legend>
                      <div className="flex flex-col gap-1">
                        {TASK_STATUSES.map((statusVal) => (
                          <label
                            key={statusVal}
                            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted"
                          >
                            <input
                              type="checkbox"
                              checked={mobileDraft.status.includes(statusVal)}
                              onChange={() =>
                                setMobileDraft((prev) => ({
                                  ...prev,
                                  status: toggleArrayItem(prev.status, statusVal),
                                }))
                              }
                              className="size-4 accent-primary"
                            />
                            <span>{t.statuses[statusVal]}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>

                  {/* Priority */}
                  <div className="border-t border-border pt-4">
                    <fieldset className="flex flex-col gap-2">
                      <legend className="text-xs font-semibold text-muted-foreground">
                        {t.filters.priorityLabel}
                      </legend>
                      <div className="flex flex-col gap-1">
                        {TASK_PRIORITIES.map((priorityVal) => (
                          <label
                            key={priorityVal}
                            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted"
                          >
                            <input
                              type="checkbox"
                              checked={mobileDraft.priority.includes(priorityVal)}
                              onChange={() =>
                                setMobileDraft((prev) => ({
                                  ...prev,
                                  priority: toggleArrayItem(
                                    prev.priority,
                                    priorityVal
                                  ),
                                }))
                              }
                              className="size-4 accent-primary"
                            />
                            <span>{t.priorities[priorityVal]}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>

                  {/* Due & Label */}
                  <div className="flex flex-col gap-3 border-t border-border pt-4">
                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                      <span>{t.filters.dueLabel}</span>
                      <select
                        aria-label={t.filters.dueLabel}
                        value={mobileDraft.due}
                        onChange={(e) =>
                          setMobileDraft((prev) => ({
                            ...prev,
                            due: e.target.value as TaskDueFilter,
                          }))
                        }
                        className="h-11 rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {TASK_DUE_FILTERS.map((dueVal) => (
                          <option key={dueVal} value={dueVal}>
                            {t.dueFilters[dueVal]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                      <span>{t.filters.labelFilterLabel}</span>
                      <select
                        aria-label={t.filters.labelFilterLabel}
                        value={mobileDraft.label}
                        onChange={(e) =>
                          setMobileDraft((prev) => ({
                            ...prev,
                            label: e.target.value,
                          }))
                        }
                        className="h-11 rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">{t.filters.allLabelsOption}</option>
                        {labelOptions.map((labelVal) => (
                          <option key={labelVal} value={labelVal}>
                            {labelVal}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
                      <span>{t.filters.sortLabel}</span>
                      <select
                        aria-label={t.filters.sortLabel}
                        value={mobileDraft.sort}
                        onChange={(e) =>
                          setMobileDraft((prev) => ({
                            ...prev,
                            sort: e.target.value as TaskSort,
                          }))
                        }
                        className="h-11 rounded-lg border border-input bg-background px-3 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {TASK_SORT_OPTIONS.map((sortVal) => (
                          <option key={sortVal} value={sortVal}>
                            {t.sorts[sortVal]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <SheetFooter className="shrink-0 flex-row gap-2 border-t border-border bg-card">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetMobileDraft}
                    className="min-h-11 flex-1"
                  >
                    {t.filters.resetButton}
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    onClick={applyMobileDraft}
                    className="min-h-11 flex-1"
                  >
                    {t.filters.applyButton}
                  </Button>
                </SheetFooter>
              </SheetContent>
            </Sheet>
          </div>

          {/* Sort dropdown (direct access on desktop & tablet; wraps cleanly on mobile) */}
          <div className="min-w-0 flex-1 sm:flex-initial">
            <select
              aria-label={t.filters.sortLabel}
              value={activeSort}
              disabled={isPending}
              onChange={(e) =>
                navigateTo({
                  ...query,
                  sort: e.target.value as TaskSort,
                })
              }
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-11 w-full bg-card px-3 font-normal text-foreground md:h-9 md:w-auto"
              )}
            >
              {TASK_SORT_OPTIONS.map((sortVal) => (
                <option key={sortVal} value={sortVal}>
                  {t.sorts[sortVal]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Removable active filter chips (shown ONLY when filters active) */}
      {showChips ? (
        <div
          aria-label={t.filters.filterButton}
          className="flex flex-wrap items-center gap-2"
        >
          {query.q ? (
            <FilterChip
              label={`${t.filters.chipLabels.search}: "${query.q}"`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.search}: ${query.q}`}
              onRemove={handleClearSearch}
            />
          ) : null}

          {selectedTypes.map((typeVal) => (
            <FilterChip
              key={`type-${typeVal}`}
              label={`${t.filters.chipLabels.type}: ${t.types[typeVal]}`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.type}: ${t.types[typeVal]}`}
              onRemove={() =>
                navigateTo({
                  ...query,
                  type: selectedTypes.filter((v) => v !== typeVal),
                })
              }
            />
          ))}

          {selectedStatuses.map((statusVal) => (
            <FilterChip
              key={`status-${statusVal}`}
              label={`${t.filters.chipLabels.status}: ${t.statuses[statusVal]}`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.status}: ${t.statuses[statusVal]}`}
              onRemove={() =>
                navigateTo({
                  ...query,
                  status: selectedStatuses.filter((v) => v !== statusVal),
                })
              }
            />
          ))}

          {selectedPriorities.map((priorityVal) => (
            <FilterChip
              key={`priority-${priorityVal}`}
              label={`${t.filters.chipLabels.priority}: ${t.priorities[priorityVal]}`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.priority}: ${t.priorities[priorityVal]}`}
              onRemove={() =>
                navigateTo({
                  ...query,
                  priority: selectedPriorities.filter((v) => v !== priorityVal),
                })
              }
            />
          ))}

          {activeDue !== "all" ? (
            <FilterChip
              label={`${t.filters.chipLabels.due}: ${t.dueFilters[activeDue]}`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.due}: ${t.dueFilters[activeDue]}`}
              onRemove={() =>
                navigateTo({
                  ...query,
                  due: "all",
                })
              }
            />
          ) : null}

          {activeLabel ? (
            <FilterChip
              label={`${t.filters.chipLabels.label}: ${activeLabel}`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.label}: ${activeLabel}`}
              onRemove={() =>
                navigateTo({
                  ...query,
                  label: undefined,
                })
              }
            />
          ) : null}

          {query.attention ? (
            <FilterChip
              label={`${t.filters.chipLabels.attention}: ${t.attentionFilters[query.attention]}`}
              removeAriaLabel={`${t.filters.removeChipPrefix} ${t.filters.chipLabels.attention}: ${t.attentionFilters[query.attention]}`}
              onRemove={() =>
                navigateTo({
                  ...query,
                  attention: undefined,
                })
              }
            />
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearAllFilters}
            className="min-h-9 text-xs text-muted-foreground hover:text-foreground md:min-h-7"
          >
            {t.filters.clearAllChips}
          </Button>
        </div>
      ) : null}
    </section>
  )
}

function FilterChip({
  label,
  removeAriaLabel,
  onRemove,
}: {
  label: string
  removeAriaLabel: string
  onRemove: () => void
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-secondary py-1 pl-3 pr-1.5 text-xs font-medium text-secondary-foreground">
      <span className="truncate">{label}</span>
      <button
        type="button"
        aria-label={removeAriaLabel}
        onClick={onRemove}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  )
}
