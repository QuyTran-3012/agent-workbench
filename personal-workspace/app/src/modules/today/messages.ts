import type { Locale } from "@/lib/i18n"

export type TodayMessages = {
  pageTitle: string
  timezoneLabel: string
  viewTasksButton: string
  tasksSectionTitle: string
  youtubeVideosTitle: string
  youtubeJobsTitle: string
  groups: {
    overdue: string
    today: string
    inProgress: string
  }
  viewAll: string
  emptyTasksNoTickets: string
  emptyTasksCreateButton: string
  emptyTasksNoAttention: string
  emptyTasksViewList: string
  emptyVideos: string
  emptyJobs: string
  emptyNoModulesTitle: string
  emptyNoModulesDescription: string
  goToSettings: string
  sourceErrorTitle: string
  sourceErrorRetry: string
  openSource: string
  recentVideosNotice: string
  jobStatuses: Record<string, string>
}

export const viTodayMessages: TodayMessages = {
  pageTitle: "Hôm nay",
  timezoneLabel: "Giờ Việt Nam (UTC+7)",
  viewTasksButton: "Xem công việc",
  tasksSectionTitle: "Công việc cần chú ý",
  youtubeVideosTitle: "Video gần đây",
  youtubeJobsTitle: "Tác vụ xử lý",
  groups: {
    overdue: "Quá hạn",
    today: "Đến hạn hôm nay",
    inProgress: "Đang làm",
  },
  viewAll: "Xem tất cả",
  emptyTasksNoTickets:
    "Chưa có công việc nào được tạo. Hãy tạo ticket đầu tiên để theo dõi việc cần làm.",
  emptyTasksCreateButton: "Tạo ticket",
  emptyTasksNoAttention:
    "Chưa có việc cần chú ý hôm nay. Mọi việc đều đang theo đúng tiến độ!",
  emptyTasksViewList: "Xem danh sách công việc",
  emptyVideos: "Chưa có video nào gần đây trong YouTube Studio.",
  emptyJobs: "Không có tác vụ nào đang chờ hoặc đang xử lý.",
  emptyNoModulesTitle: "Chào mừng đến với không gian cá nhân",
  emptyNoModulesDescription:
    "Tài khoản của bạn hiện chưa được kích hoạt các phân hệ chức năng. Bạn có thể kiểm tra trạng thái hoặc liên hệ quản trị viên trong phần Cài đặt.",
  goToSettings: "Đến phần Cài đặt",
  sourceErrorTitle: "Không thể tải dữ liệu phân hệ này",
  sourceErrorRetry: "Tải lại",
  openSource: "Mở nguồn",
  recentVideosNotice: "Cập nhật gần nhất",
  jobStatuses: {
    queued: "Đang chờ",
    running: "Đang xử lý",
    failed: "Thất bại",
    completed: "Hoàn tất",
  },
}

export const enTodayMessages: TodayMessages = {
  pageTitle: "Today",
  timezoneLabel: "Vietnam Time (UTC+7)",
  viewTasksButton: "View tasks",
  tasksSectionTitle: "Tasks Requiring Attention",
  youtubeVideosTitle: "Recent Videos",
  youtubeJobsTitle: "Background Tasks",
  groups: {
    overdue: "Overdue",
    today: "Due today",
    inProgress: "In progress",
  },
  viewAll: "View all",
  emptyTasksNoTickets:
    "No tasks created yet. Create your first ticket to start tracking personal tasks.",
  emptyTasksCreateButton: "New ticket",
  emptyTasksNoAttention:
    "No tasks require immediate attention today. Everything is on track!",
  emptyTasksViewList: "View all tasks",
  emptyVideos: "No recent videos in YouTube Studio.",
  emptyJobs: "No background tasks currently queued or running.",
  emptyNoModulesTitle: "Welcome to your personal workspace",
  emptyNoModulesDescription:
    "Your account currently has no active modules enabled. You can review your account status or contact your administrator in Settings.",
  goToSettings: "Go to Settings",
  sourceErrorTitle: "Failed to load module data",
  sourceErrorRetry: "Retry",
  openSource: "Open source",
  recentVideosNotice: "Recently updated",
  jobStatuses: {
    queued: "Queued",
    running: "Running",
    failed: "Failed",
    completed: "Completed",
  },
}

export function getTodayMessages(locale: Locale): TodayMessages {
  return locale === "vi" ? viTodayMessages : enTodayMessages
}
