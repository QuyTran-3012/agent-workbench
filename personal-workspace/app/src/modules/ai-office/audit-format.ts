const SECRET_KEY_REGEX = /token|secret|password|cookie|key/i

export interface AuditEntryInput {
  action: string
  target: string | null
  before: unknown
  after: unknown
}

/**
 * Strips any property matching /token|secret|password|cookie|key/i recursively.
 */
export function sanitizeAuditData<T>(data: T): T {
  if (data === null || data === undefined) return data
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeAuditData(item)) as unknown as T
  }
  if (typeof data === "object") {
    const sanitized: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(data)) {
      if (SECRET_KEY_REGEX.test(k)) {
        continue
      }
      sanitized[k] = sanitizeAuditData(v)
    }
    return sanitized as T
  }
  return data
}

function safeGet(obj: unknown, key: string): unknown {
  if (SECRET_KEY_REGEX.test(key)) return undefined
  if (typeof obj === "object" && obj !== null) {
    return (obj as Record<string, unknown>)[key]
  }
  return undefined
}

export type AuditLocale = "vi" | "en"

/**
 * Returns a readable sentence describing an audit log entry, in the given locale (default Vietnamese).
 * Fallback for unknown actions: "<action> trên <target>" / "<action> on <target>".
 * Never includes values from keys matching /token|secret|password|cookie|key/i.
 */
export function describeAuditEntry(entry: AuditEntryInput, locale: AuditLocale = "vi"): string {
  const tr = (vi: string, en: string) => (locale === "en" ? en : vi)
  const action = entry.action
  const before = sanitizeAuditData(entry.before)
  const after = sanitizeAuditData(entry.after)
  const str = (obj: unknown, key: string) => {
    const v = safeGet(obj, key)
    return typeof v === "string" ? v : undefined
  }

  switch (action) {
    case "project.create": {
      const name = str(after, "name")
      return name ? tr(`Tạo dự án "${name}".`, `Created project "${name}".`) : tr("Tạo dự án mới.", "Created a new project.")
    }
    case "project.update": {
      const name = str(after, "name")
      return name
        ? tr(`Cập nhật dự án "${name}".`, `Updated project "${name}".`)
        : tr("Cập nhật cấu hình dự án.", "Updated project settings.")
    }
    case "project.delete": {
      const name = str(before, "name")
      return name ? tr(`Xóa dự án "${name}".`, `Deleted project "${name}".`) : tr("Xóa dự án.", "Deleted a project.")
    }
    case "request.create": {
      const title = str(after, "title")
      return title
        ? tr(`Tạo yêu cầu mới "${title}".`, `Created request "${title}".`)
        : tr("Tạo yêu cầu mới.", "Created a new request.")
    }
    case "plan.submit":
      return tr("Đệ trình kế hoạch thực thi.", "Submitted the execution plan.")
    case "plan.approve":
      return tr("Phê duyệt kế hoạch thực thi.", "Approved the execution plan.")
    case "plan.revoke":
      return tr("Thu hồi phê duyệt kế hoạch thực thi.", "Revoked the execution plan approval.")
    case "design.approve":
      return tr("Phê duyệt bản thiết kế.", "Approved the design.")
    case "design.revoke":
      return tr("Thu hồi phê duyệt bản thiết kế.", "Revoked the design approval.")
    case "task.add_dependencies":
      return tr("Thêm phụ thuộc cho tác vụ.", "Added dependencies to the task.")
    case "task.remove_dependency":
      return tr("Gỡ một phụ thuộc của tác vụ.", "Removed a dependency from the task.")
    case "task.start":
      return tr("Bắt đầu thực thi tác vụ.", "Started the task.")
    case "task.retry":
      return tr("Thử lại thực thi tác vụ.", "Retried the task.")
    case "task.retry_rejected":
      return tr("Từ chối yêu cầu thử lại tác vụ.", "Rejected a retry request for the task.")
    case "task.blocked": {
      const reason = str(after, "reason")
      return reason ? tr(`Tác vụ bị chặn: ${reason}.`, `Task blocked: ${reason}.`) : tr("Tác vụ bị đánh dấu chặn.", "Task marked as blocked.")
    }
    case "task.pause_requested":
      return tr("Yêu cầu tạm dừng tác vụ.", "Requested to pause the task.")
    case "task.resumed":
      return tr("Tiếp tục thực thi tác vụ.", "Resumed the task.")
    case "task.cancel_requested":
      return tr("Yêu cầu hủy tác vụ.", "Requested to cancel the task.")
    case "task.state_changed": {
      const fromState = str(before, "state")
      const toState = str(after, "state")
      if (fromState && toState) {
        return tr(`Chuyển trạng thái tác vụ từ ${fromState} sang ${toState}.`, `Task state changed from ${fromState} to ${toState}.`)
      }
      if (toState) return tr(`Chuyển trạng thái tác vụ sang ${toState}.`, `Task state changed to ${toState}.`)
      return tr("Thay đổi trạng thái tác vụ.", "Task state changed.")
    }
    case "task.completed":
      return tr("Tác vụ hoàn thành thành công.", "Task completed successfully.")
    case "task.push": {
      const branch = str(after, "branch")
      return branch
        ? tr(`Đẩy mã nguồn tác vụ lên nhánh ${branch}.`, `Pushed the task code to branch ${branch}.`)
        : tr("Đẩy mã nguồn tác vụ lên git repository.", "Pushed the task code to the git repository.")
    }
    case "push.approve": {
      const branch = str(after, "branch")
      return branch
        ? tr(`Phê duyệt đẩy mã nguồn lên nhánh ${branch}.`, `Approved pushing the code to branch ${branch}.`)
        : tr("Phê duyệt đẩy mã nguồn lên git.", "Approved pushing the code to git.")
    }
    case "push.mismatch":
      return tr("Phát hiện sai lệch mã nguồn khi đẩy git.", "Detected a code mismatch while pushing to git.")
    case "release.create":
      return tr("Tạo bản phát hành mới.", "Created a new release.")
    case "release.approve":
      return tr("Phê duyệt bản phát hành.", "Approved the release.")
    case "release.deploy":
      return tr("Triển khai bản phát hành.", "Deployed the release.")
    case "release.rollback":
      return tr("Rollback bản phát hành về phiên bản trước.", "Rolled the release back to the previous version.")
    case "release.deploy.unknown":
      return tr("Triển khai bản phát hành với kết quả không xác định.", "Deployed the release with an unknown result.")
    case "agent_profile.create": {
      const role = str(after, "role")
      return role
        ? tr(`Tạo cấu hình vai trò agent "${role}".`, `Created agent role profile "${role}".`)
        : tr("Tạo cấu hình vai trò agent.", "Created an agent role profile.")
    }
    case "agent_profile.update": {
      const role = str(after, "role")
      return role
        ? tr(`Cập nhật cấu hình vai trò agent "${role}".`, `Updated agent role profile "${role}".`)
        : tr("Cập nhật cấu hình vai trò agent.", "Updated an agent role profile.")
    }
    case "agent_profile.delete": {
      const role = str(before, "role")
      return role
        ? tr(`Xóa cấu hình vai trò agent "${role}".`, `Deleted agent role profile "${role}".`)
        : tr("Xóa cấu hình vai trò agent.", "Deleted an agent role profile.")
    }
    case "agent_profile.seed":
      return tr("Khởi tạo dữ liệu mẫu vai trò agent.", "Seeded the default agent role profiles.")
    case "skills.rescan":
      return tr("Quét lại danh mục kỹ năng của agent.", "Rescanned the agent skill catalog.")
    case "maintenance.retention_dry_run":
    case "retention_dry_run":
      return tr("Chạy thử nghiệm chính sách dọn dẹp dữ liệu lưu trữ.", "Ran a dry run of the data retention cleanup policy.")
    case "task.reaped_orphan":
      return tr("Thu hồi tiến trình mồ côi của tác vụ.", "Reaped an orphaned task process.")
    case "telegram.unauthorized_access":
      return tr("Cảnh báo truy cập trái phép qua bot Telegram.", "Unauthorized access attempt through the Telegram bot.")
    case "telegram.deploy.rejected":
      return tr("Từ chối yêu cầu triển khai qua Telegram.", "Rejected a deploy request from Telegram.")
    case "telegram.deploy.requested": {
      const env = str(after, "targetEnv")
      return env
        ? tr(`Yêu cầu triển khai môi trường ${env} qua Telegram.`, `Requested a ${env} deploy through Telegram.`)
        : tr("Yêu cầu triển khai qua Telegram.", "Requested a deploy through Telegram.")
    }
    case "telegram.callback.created":
      return tr("Tạo callback tương tác qua Telegram.", "Created a Telegram interaction callback.")
    case "telegram.callback.consumed":
      return tr("Xử lý callback tương tác qua Telegram.", "Handled a Telegram interaction callback.")
  }

  if (action.startsWith("release.approve.")) {
    const scope = action.slice("release.approve.".length)
    return tr(`Phê duyệt phát hành cho phạm vi ${scope}.`, `Approved the release for scope ${scope}.`)
  }

  // Generic fallback for unknown actions
  return tr(`${action} trên ${entry.target}`, `${action} on ${entry.target}`)
}
