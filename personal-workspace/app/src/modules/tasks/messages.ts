import type { Locale } from "@/lib/i18n"

import type {
  TaskArchiveFilter,
  TaskAttentionFilter,
  TaskConflictReason,
  TaskDueFilter,
  TaskListQuery,
  TaskPriority,
  TaskSort,
  TaskStatus,
  TaskType,
} from "./types"
import { sanitizeTaskListQuery } from "./validation"

export type TasksErrorResultLike =
  | {
      ok: false
      code: "VALIDATION"
      message: string
      fieldErrors?: Record<string, string>
    }
  | { ok: false; code: "FORBIDDEN"; message: string }
  | { ok: false; code: "NOT_FOUND" }
  | {
      ok: false
      code: "CONFLICT"
      reason: TaskConflictReason
      currentVersion?: number
    }

export type TasksMessages = {
  pageTitle: string
  pageSubtitle: string
  viewListLabel: string
  createButton: string
  loadingLabel: string
  errorTitle: string
  errorDescription: string
  errorRetry: string
  backToTasks: string
  statuses: Record<TaskStatus, string>
  priorities: Record<TaskPriority, string>
  types: Record<TaskType, string>
  dueFilters: Record<TaskDueFilter, string>
  attentionFilters: Record<TaskAttentionFilter, string>
  archiveFilters: Record<TaskArchiveFilter, string>
  sorts: Record<TaskSort, string>
  dueBadge: {
    overduePrefix: string
    today: string
    none: string
  }
  filters: {
    searchLabel: string
    searchPlaceholder: string
    searchClear: string
    archiveLabel: string
    filterButton: string
    filterSheetTitle: string
    filterSheetDescription: string
    sortLabel: string
    typeLabel: string
    statusLabel: string
    priorityLabel: string
    dueLabel: string
    labelFilterLabel: string
    allLabelsOption: string
    noLabelsAvailable: string
    applyButton: string
    resetButton: string
    clearAllChips: string
    removeChipPrefix: string
    chipLabels: {
      search: string
      type: string
      status: string
      priority: string
      label: string
      due: string
      attention: string
    }
  }
  list: {
    tableCaption: string
    columns: {
      key: string
      title: string
      type: string
      status: string
      priority: string
      dueDate: string
      labels: string
      actions: string
    }
    actionsFor: (ticketKey: string) => string
    viewDetail: string
    archiveAction: string
    restoreAction: string
    moreLabels: (count: number) => string
    paginationSummary: (from: number, to: number, total: number) => string
    pageIndicator: (page: number, totalPages: number) => string
    previousPage: string
    nextPage: string
    pageSizeLabel: string
    rowsPerPage: (size: number) => string
    emptyNoTicketsTitle: string
    emptyNoTicketsDescription: string
    emptyNoTicketsAction: string
    emptyFilteredTitle: string
    emptyFilteredDescription: string
    emptyFilteredAction: string
    emptyArchivedTitle: string
    emptyArchivedDescription: string
    emptyArchivedAction: string
    archivedSuccess: (ticketKey: string) => string
    restoredSuccess: (ticketKey: string) => string
    createdBanner: (ticketKey: string, title: string) => string
  }
  confirmArchive: {
    title: (ticketKey: string) => string
    description: (title: string) => string
    confirm: string
    cancel: string
    pending: string
    reloadList: string
  }
  confirmRestore: {
    title: (ticketKey: string) => string
    description: (title: string) => string
    confirm: string
    cancel: string
    pending: string
    reloadList: string
  }
  createDialog: {
    title: string
    description: string
    fields: {
      titleLabel: string
      titleRequiredHint: string
      titlePlaceholder: string
      descriptionLabel: string
      descriptionPlaceholder: string
      typeLabel: string
      statusLabel: string
      priorityLabel: string
      dueDateLabel: string
      dueDateClear: string
      labelsLabel: string
      labelsPlaceholder: string
      labelsAddButton: string
      labelsHint: (maxCount: number, maxLength: number) => string
      removeLabel: (label: string) => string
    }
    submit: string
    submitting: string
    cancel: string
    discardConfirm: {
      message: string
      keepEditing: string
      discard: string
    }
    success: {
      heading: (ticketKey: string) => string
      body: (title: string) => string
      createAnother: string
      close: string
    }
  }
  errors: {
    forbidden: string
    notFound: string
    versionMismatch: (currentVersion?: number) => string
    archivedConflict: string
    notArchivedConflict: string
    network: string
    unknown: string
    validation: Record<string, string>
  }
}

const viMessages: TasksMessages = {
  pageTitle: "Công việc",
  pageSubtitle: "Theo dõi việc cần làm, lỗi và cải tiến cá nhân.",
  viewListLabel: "Danh sách",
  createButton: "Tạo ticket",
  loadingLabel: "Đang tải danh sách công việc",
  errorTitle: "Không thể tải danh sách công việc",
  errorDescription:
    "Đã xảy ra lỗi khi kết nối hoặc đọc dữ liệu. Vui lòng thử tải lại trang.",
  errorRetry: "Thử lại",
  backToTasks: "Quay lại danh sách",
  statuses: {
    backlog: "Tồn đọng",
    to_do: "Cần làm",
    in_progress: "Đang làm",
    in_review: "Chờ duyệt",
    done: "Hoàn thành",
  },
  priorities: {
    low: "Thấp",
    medium: "Trung bình",
    high: "Cao",
    urgent: "Khẩn cấp",
  },
  types: {
    task: "Công việc",
    bug: "Lỗi",
    improvement: "Cải tiến",
  },
  dueFilters: {
    all: "Tất cả hạn",
    overdue: "Quá hạn",
    today: "Hôm nay",
    no_due: "Chưa có hạn",
  },
  attentionFilters: {
    overdue: "Quá hạn",
    today: "Đến hạn hôm nay",
    in_progress: "Đang làm (chưa đến hạn)",
  },
  archiveFilters: {
    active: "Đang hoạt động",
    archived: "Đã lưu trữ",
  },
  sorts: {
    updated_desc: "Cập nhật mới nhất",
    updated_asc: "Cập nhật cũ nhất",
    created_desc: "Mới tạo nhất",
    due_asc: "Hạn sớm nhất",
    due_desc: "Hạn muộn nhất",
    priority_desc: "Ưu tiên cao nhất",
    priority_asc: "Ưu tiên thấp nhất",
  },
  dueBadge: {
    overduePrefix: "Quá hạn",
    today: "Hôm nay",
    none: "Chưa có hạn",
  },
  filters: {
    searchLabel: "Tìm kiếm theo mã hoặc tiêu đề",
    searchPlaceholder: "Tìm mã hoặc tiêu đề (vd. TASK-001)...",
    searchClear: "Xóa từ khóa tìm kiếm",
    archiveLabel: "Trạng thái lưu trữ",
    filterButton: "Bộ lọc",
    filterSheetTitle: "Bộ lọc công việc",
    filterSheetDescription:
      "Chọn điều kiện lọc bên dưới rồi nhấn Áp dụng để cập nhật danh sách.",
    sortLabel: "Sắp xếp",
    typeLabel: "Loại",
    statusLabel: "Trạng thái",
    priorityLabel: "Ưu tiên",
    dueLabel: "Hạn xử lý",
    labelFilterLabel: "Nhãn",
    allLabelsOption: "Tất cả nhãn",
    noLabelsAvailable: "Chưa có nhãn nào",
    applyButton: "Áp dụng",
    resetButton: "Xóa lọc",
    clearAllChips: "Xóa bộ lọc",
    removeChipPrefix: "Bỏ bộ lọc",
    chipLabels: {
      search: "Tìm",
      type: "Loại",
      status: "Trạng thái",
      priority: "Ưu tiên",
      label: "Nhãn",
      due: "Hạn",
      attention: "Nhóm chú ý",
    },
  },
  list: {
    tableCaption: "Danh sách công việc",
    columns: {
      key: "Mã",
      title: "Tiêu đề",
      type: "Loại",
      status: "Trạng thái",
      priority: "Ưu tiên",
      dueDate: "Hạn",
      labels: "Nhãn",
      actions: "Thao tác",
    },
    actionsFor: (ticketKey) => `Thao tác cho ${ticketKey}`,
    viewDetail: "Xem chi tiết",
    archiveAction: "Lưu trữ",
    restoreAction: "Khôi phục",
    moreLabels: (count) => `+${count}`,
    paginationSummary: (from, to, total) => `${from}–${to} / ${total} mục`,
    pageIndicator: (page, totalPages) => `Trang ${page} / ${totalPages}`,
    previousPage: "Trước",
    nextPage: "Sau",
    pageSizeLabel: "Số dòng mỗi trang",
    rowsPerPage: (size) => `${size} dòng`,
    emptyNoTicketsTitle: "Chưa có công việc nào",
    emptyNoTicketsDescription:
      "Tạo ticket đầu tiên để bắt đầu theo dõi công việc, lỗi hoặc cải tiến cá nhân.",
    emptyNoTicketsAction: "Tạo ticket",
    emptyFilteredTitle: "Không có kết quả khớp bộ lọc",
    emptyFilteredDescription:
      "Thử thay đổi từ khóa hoặc xóa một vài điều kiện lọc đang bật.",
    emptyFilteredAction: "Xóa bộ lọc",
    emptyArchivedTitle: "Chưa có ticket nào được lưu trữ",
    emptyArchivedDescription:
      "Các ticket đã lưu trữ sẽ xuất hiện tại đây để bạn tra cứu hoặc khôi phục khi cần.",
    emptyArchivedAction: "Xem ticket đang hoạt động",
    archivedSuccess: (ticketKey) => `Đã lưu trữ ${ticketKey}.`,
    restoredSuccess: (ticketKey) => `Đã khôi phục ${ticketKey}.`,
    createdBanner: (ticketKey, title) => `Đã tạo ${ticketKey}: ${title}`,
  },
  confirmArchive: {
    title: (ticketKey) => `Lưu trữ ${ticketKey}?`,
    description: (title) =>
      `Ticket "${title}" sẽ được chuyển sang danh sách Đã lưu trữ. Bạn có thể khôi phục lại bất cứ lúc nào.`,
    confirm: "Lưu trữ",
    cancel: "Hủy",
    pending: "Đang lưu trữ...",
    reloadList: "Tải lại danh sách",
  },
  confirmRestore: {
    title: (ticketKey) => `Khôi phục ${ticketKey}?`,
    description: (title) =>
      `Ticket "${title}" sẽ quay lại danh sách Đang hoạt động với trạng thái trước khi lưu trữ.`,
    confirm: "Khôi phục",
    cancel: "Hủy",
    pending: "Đang khôi phục...",
    reloadList: "Tải lại danh sách",
  },
  createDialog: {
    title: "Tạo ticket mới",
    description: "Điền thông tin công việc mới. Các trường có dấu * là bắt buộc.",
    fields: {
      titleLabel: "Tiêu đề",
      titleRequiredHint: "*",
      titlePlaceholder: "Ví dụ: Sửa lỗi không đồng bộ ngày đến hạn",
      descriptionLabel: "Mô tả",
      descriptionPlaceholder:
        "Mô tả ngữ cảnh, tiêu chí hoặc ghi chú cần nhớ (tùy chọn)...",
      typeLabel: "Loại",
      statusLabel: "Trạng thái",
      priorityLabel: "Ưu tiên",
      dueDateLabel: "Hạn hoàn thành",
      dueDateClear: "Xóa hạn",
      labelsLabel: "Nhãn",
      labelsPlaceholder: "Nhập nhãn rồi nhấn Enter...",
      labelsAddButton: "Thêm nhãn",
      labelsHint: (maxCount, maxLength) =>
        `Tối đa ${maxCount} nhãn, mỗi nhãn tối đa ${maxLength} ký tự.`,
      removeLabel: (label) => `Bỏ nhãn ${label}`,
    },
    submit: "Tạo ticket",
    submitting: "Đang tạo...",
    cancel: "Hủy",
    discardConfirm: {
      message: "Bạn có nội dung chưa lưu. Bạn chắc chắn muốn đóng và bỏ bản nháp?",
      keepEditing: "Tiếp tục sửa",
      discard: "Bỏ bản nháp",
    },
    success: {
      heading: (ticketKey) => `Đã tạo thành công ${ticketKey}`,
      body: (title) =>
        `Ticket "${title}" đã được lưu và cập nhật vào danh sách công việc.`,
      createAnother: "Tạo ticket khác",
      close: "Đóng",
    },
  },
  errors: {
    forbidden: "Bạn không có quyền truy cập module Công việc.",
    notFound: "Không tìm thấy ticket hoặc dữ liệu không còn tồn tại.",
    versionMismatch: (currentVersion) =>
      currentVersion
        ? `Ticket đã thay đổi trên phiên làm việc khác (phiên bản hiện tại: ${currentVersion}). Vui lòng tải lại danh sách trước khi thử lại.`
        : "Ticket đã được cập nhật trước đó. Vui lòng tải lại danh sách và thử lại.",
    archivedConflict:
      "Ticket đang ở trạng thái Đã lưu trữ nên không thể thực hiện thao tác này.",
    notArchivedConflict:
      "Ticket đã được khôi phục về Đang hoạt động trước đó.",
    network: "Không thể kết nối tới máy chủ. Vui lòng thử lại.",
    unknown: "Đã có lỗi xảy ra. Vui lòng thử lại.",
    validation: {
      TITLE_REQUIRED: "Vui lòng nhập tiêu đề ticket.",
      TITLE_TOO_LONG: "Tiêu đề không được vượt quá 200 ký tự.",
      DESCRIPTION_TOO_LONG: "Mô tả không được vượt quá 20.000 ký tự.",
      INVALID_DUE_DATE: "Ngày đến hạn không hợp lệ (định dạng YYYY-MM-DD).",
      LABEL_EMPTY: "Nhãn không được để trống.",
      LABEL_TOO_LONG: "Mỗi nhãn không được vượt quá 40 ký tự.",
      LABELS_TOO_MANY: "Chỉ được gắn tối đa 10 nhãn.",
      INVALID_TASK_INPUT: "Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.",
    },
  },
}

const enMessages: TasksMessages = {
  pageTitle: "Tasks",
  pageSubtitle: "Track personal work items, bugs, and improvements.",
  viewListLabel: "List",
  createButton: "New ticket",
  loadingLabel: "Loading tasks",
  errorTitle: "Could not load tasks",
  errorDescription:
    "Something went wrong while loading your tasks. Please try again.",
  errorRetry: "Try again",
  backToTasks: "Back to tasks",
  statuses: {
    backlog: "Backlog",
    to_do: "To Do",
    in_progress: "In Progress",
    in_review: "In Review",
    done: "Done",
  },
  priorities: {
    low: "Low",
    medium: "Medium",
    high: "High",
    urgent: "Urgent",
  },
  types: {
    task: "Task",
    bug: "Bug",
    improvement: "Improvement",
  },
  dueFilters: {
    all: "All due dates",
    overdue: "Overdue",
    today: "Due today",
    no_due: "No due date",
  },
  attentionFilters: {
    overdue: "Overdue",
    today: "Due today",
    in_progress: "In progress (not due today)",
  },
  archiveFilters: {
    active: "Active",
    archived: "Archived",
  },
  sorts: {
    updated_desc: "Recently updated",
    updated_asc: "Least recently updated",
    created_desc: "Newest created",
    due_asc: "Earliest due",
    due_desc: "Latest due",
    priority_desc: "Highest priority",
    priority_asc: "Lowest priority",
  },
  dueBadge: {
    overduePrefix: "Overdue",
    today: "Today",
    none: "No due date",
  },
  filters: {
    searchLabel: "Search by key or title",
    searchPlaceholder: "Search key or title (e.g. TASK-001)...",
    searchClear: "Clear search query",
    archiveLabel: "Archive filter",
    filterButton: "Filters",
    filterSheetTitle: "Filter tasks",
    filterSheetDescription:
      "Select filter criteria below, then click Apply to update the list.",
    sortLabel: "Sort",
    typeLabel: "Type",
    statusLabel: "Status",
    priorityLabel: "Priority",
    dueLabel: "Due date",
    labelFilterLabel: "Label",
    allLabelsOption: "All labels",
    noLabelsAvailable: "No labels yet",
    applyButton: "Apply",
    resetButton: "Reset",
    clearAllChips: "Clear filters",
    removeChipPrefix: "Remove filter",
    chipLabels: {
      search: "Search",
      type: "Type",
      status: "Status",
      priority: "Priority",
      label: "Label",
      due: "Due",
      attention: "Focus group",
    },
  },
  list: {
    tableCaption: "Tasks list",
    columns: {
      key: "Key",
      title: "Title",
      type: "Type",
      status: "Status",
      priority: "Priority",
      dueDate: "Due date",
      labels: "Labels",
      actions: "Actions",
    },
    actionsFor: (ticketKey) => `Actions for ${ticketKey}`,
    viewDetail: "View details",
    archiveAction: "Archive",
    restoreAction: "Restore",
    moreLabels: (count) => `+${count}`,
    paginationSummary: (from, to, total) => `${from}–${to} of ${total}`,
    pageIndicator: (page, totalPages) => `Page ${page} of ${totalPages}`,
    previousPage: "Previous",
    nextPage: "Next",
    pageSizeLabel: "Rows per page",
    rowsPerPage: (size) => `${size} rows`,
    emptyNoTicketsTitle: "No tasks yet",
    emptyNoTicketsDescription:
      "Create your first ticket to start tracking personal tasks, bugs, and improvements.",
    emptyNoTicketsAction: "New ticket",
    emptyFilteredTitle: "No matching tasks",
    emptyFilteredDescription:
      "No tickets match the current search or filters. Try adjusting or clearing filters.",
    emptyFilteredAction: "Clear filters",
    emptyArchivedTitle: "No archived tasks",
    emptyArchivedDescription:
      "Archived tickets appear here so you can review or restore them whenever needed.",
    emptyArchivedAction: "View active tasks",
    archivedSuccess: (ticketKey) => `Archived ${ticketKey}.`,
    restoredSuccess: (ticketKey) => `Restored ${ticketKey}.`,
    createdBanner: (ticketKey, title) => `Created ${ticketKey}: ${title}`,
  },
  confirmArchive: {
    title: (ticketKey) => `Archive ${ticketKey}?`,
    description: (title) =>
      `Ticket "${title}" will be moved to Archived tasks. You can restore it anytime.`,
    confirm: "Archive",
    cancel: "Cancel",
    pending: "Archiving...",
    reloadList: "Reload list",
  },
  confirmRestore: {
    title: (ticketKey) => `Restore ${ticketKey}?`,
    description: (title) =>
      `Ticket "${title}" will return to Active tasks with its previous status intact.`,
    confirm: "Restore",
    cancel: "Cancel",
    pending: "Restoring...",
    reloadList: "Reload list",
  },
  createDialog: {
    title: "Create new ticket",
    description: "Fill in ticket details. Fields marked * are required.",
    fields: {
      titleLabel: "Title",
      titleRequiredHint: "*",
      titlePlaceholder: "e.g. Fix due-date timezone formatting",
      descriptionLabel: "Description",
      descriptionPlaceholder:
        "Add context, acceptance criteria, or notes (optional)...",
      typeLabel: "Type",
      statusLabel: "Status",
      priorityLabel: "Priority",
      dueDateLabel: "Due date",
      dueDateClear: "Clear date",
      labelsLabel: "Labels",
      labelsPlaceholder: "Type a label and press Enter...",
      labelsAddButton: "Add label",
      labelsHint: (maxCount, maxLength) =>
        `Up to ${maxCount} labels, max ${maxLength} characters each.`,
      removeLabel: (label) => `Remove label ${label}`,
    },
    submit: "Create ticket",
    submitting: "Creating...",
    cancel: "Cancel",
    discardConfirm: {
      message: "You have unsaved changes. Discard this draft and close?",
      keepEditing: "Keep editing",
      discard: "Discard draft",
    },
    success: {
      heading: (ticketKey) => `Created ${ticketKey}`,
      body: (title) =>
        `Ticket "${title}" has been saved and added to your tasks.`,
      createAnother: "Create another",
      close: "Close",
    },
  },
  errors: {
    forbidden: "You do not have permission to access Tasks.",
    notFound: "Ticket not found or no longer accessible.",
    versionMismatch: (currentVersion) =>
      currentVersion
        ? `This ticket changed elsewhere (current version: ${currentVersion}). Reload the list before trying again.`
        : "This ticket changed elsewhere. Reload the list and try again.",
    archivedConflict:
      "This ticket is archived and cannot be modified until restored.",
    notArchivedConflict: "This ticket was already restored.",
    network: "Could not reach the server. Please try again.",
    unknown: "Something went wrong. Please try again.",
    validation: {
      TITLE_REQUIRED: "Please enter a ticket title.",
      TITLE_TOO_LONG: "Title must be 200 characters or less.",
      DESCRIPTION_TOO_LONG: "Description must be 20,000 characters or less.",
      INVALID_DUE_DATE: "Invalid due date (expected YYYY-MM-DD).",
      LABEL_EMPTY: "Label cannot be empty.",
      LABEL_TOO_LONG: "Each label must be 40 characters or less.",
      LABELS_TOO_MANY: "You can attach up to 10 labels.",
      INVALID_TASK_INPUT: "Invalid input. Please check the highlighted fields.",
    },
  },
}

const MESSAGES: Record<Locale, TasksMessages> = {
  vi: viMessages,
  en: enMessages,
}

export function getTasksMessages(locale: Locale): TasksMessages {
  return MESSAGES[locale]
}

export function translateTaskValidationCode(
  code: string,
  locale: Locale
): string {
  const dict = MESSAGES[locale].errors.validation
  return dict[code] ?? dict.INVALID_TASK_INPUT
}

export function translateTaskErrorResult(
  failure: TasksErrorResultLike,
  locale: Locale
): string {
  const { errors } = MESSAGES[locale]
  switch (failure.code) {
    case "FORBIDDEN":
      return errors.forbidden
    case "NOT_FOUND":
      return errors.notFound
    case "CONFLICT":
      if (failure.reason === "ARCHIVED") return errors.archivedConflict
      if (failure.reason === "NOT_ARCHIVED") return errors.notArchivedConflict
      return errors.versionMismatch(failure.currentVersion)
    case "VALIDATION":
      return translateTaskValidationCode(failure.message, locale)
  }
}

export function normalizeQueryArray<T extends string>(
  value: T | T[] | undefined
): T[] {
  if (!value) return []
  return Array.isArray(value) ? value : [value]
}

export function hasActiveTaskFilters(query: TaskListQuery): boolean {
  return Boolean(
    query.q ||
      normalizeQueryArray(query.type).length > 0 ||
      normalizeQueryArray(query.status).length > 0 ||
      normalizeQueryArray(query.priority).length > 0 ||
      query.label ||
      (query.due && query.due !== "all") ||
      query.attention
  )
}

export function countActiveTaskFilters(query: TaskListQuery): number {
  let count = 0
  if (query.q) count += 1
  count += normalizeQueryArray(query.type).length
  count += normalizeQueryArray(query.status).length
  count += normalizeQueryArray(query.priority).length
  if (query.label) count += 1
  if (query.due && query.due !== "all") count += 1
  if (query.attention) count += 1
  return count
}

export function buildTasksUrl(query: Partial<TaskListQuery>): string {
  const params = new URLSearchParams()

  if (query.q?.trim()) params.set("q", query.q.trim())

  const types = normalizeQueryArray(query.type)
  if (types.length > 0) params.set("type", types.join(","))

  const statuses = normalizeQueryArray(query.status)
  if (statuses.length > 0) params.set("status", statuses.join(","))

  const priorities = normalizeQueryArray(query.priority)
  if (priorities.length > 0) params.set("priority", priorities.join(","))

  if (query.label?.trim()) params.set("label", query.label.trim())

  if (query.due && query.due !== "all") params.set("due", query.due)

  if (query.attention) {
    params.set("attention", query.attention)
  } else if (query.archive === "archived") {
    params.set("archive", "archived")
  }

  if (query.sort && query.sort !== "updated_desc") {
    params.set("sort", query.sort)
  }

  if (query.page && query.page > 1) {
    params.set("page", String(query.page))
  }

  if (query.pageSize && query.pageSize !== 20) {
    params.set("pageSize", String(query.pageSize))
  }

  const qs = params.toString()
  return qs ? `/tasks?${qs}` : "/tasks"
}

export function sanitizeTasksReturnTo(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/tasks"
  const trimmed = raw.trim()
  if (
    !trimmed.startsWith("/tasks") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  ) {
    return "/tasks"
  }

  try {
    const url = new URL(trimmed, "https://app.local")
    if (
      url.origin !== "https://app.local" ||
      (url.pathname !== "/tasks" && url.pathname !== "/tasks/")
    ) {
      return "/tasks"
    }

    const rawRecord: Record<string, string | string[]> = {}
    url.searchParams.forEach((value, key) => {
      const existing = rawRecord[key]
      if (existing === undefined) {
        rawRecord[key] = value
      } else if (Array.isArray(existing)) {
        existing.push(value)
      } else {
        rawRecord[key] = [existing, value]
      }
    })

    const sanitized = sanitizeTaskListQuery(rawRecord)
    return buildTasksUrl(sanitized)
  } catch {
    return "/tasks"
  }
}

export function buildTaskDetailHref(
  ticketKey: string,
  returnTo?: string | null
): string {
  const base = `/tasks/${encodeURIComponent(ticketKey)}`
  const safeReturnTo = sanitizeTasksReturnTo(returnTo)
  if (safeReturnTo === "/tasks") {
    return base
  }
  return `${base}?returnTo=${encodeURIComponent(safeReturnTo)}`
}
