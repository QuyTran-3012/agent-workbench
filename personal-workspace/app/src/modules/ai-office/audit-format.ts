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

/**
 * Returns a readable Vietnamese sentence describing an audit log entry.
 * Fallback for unknown actions: "<action> trên <target>".
 * Never includes values from keys matching /token|secret|password|cookie|key/i.
 */
export function describeAuditEntry(entry: AuditEntryInput): string {
  const action = entry.action
  const before = sanitizeAuditData(entry.before)
  const after = sanitizeAuditData(entry.after)

  if (action === "project.create") {
    const name = safeGet(after, "name")
    return typeof name === "string" ? `Tạo dự án "${name}".` : "Tạo dự án mới."
  }

  if (action === "project.update") {
    const name = safeGet(after, "name")
    return typeof name === "string" ? `Cập nhật dự án "${name}".` : "Cập nhật cấu hình dự án."
  }

  if (action === "project.delete") {
    const name = safeGet(before, "name")
    return typeof name === "string" ? `Xóa dự án "${name}".` : "Xóa dự án."
  }

  if (action === "request.create") {
    const title = safeGet(after, "title")
    return typeof title === "string" ? `Tạo yêu cầu mới "${title}".` : "Tạo yêu cầu mới."
  }

  if (action === "plan.submit") {
    return "Đệ trình kế hoạch thực thi."
  }

  if (action === "plan.approve") {
    return "Phê duyệt kế hoạch thực thi."
  }

  if (action === "plan.revoke") {
    return "Thu hồi phê duyệt kế hoạch thực thi."
  }

  if (action === "design.approve") {
    return "Phê duyệt bản thiết kế."
  }

  if (action === "design.revoke") {
    return "Thu hồi phê duyệt bản thiết kế."
  }

  if (action === "task.add_dependencies") {
    return "Thêm phụ thuộc cho tác vụ."
  }

  if (action === "task.start") {
    return "Bắt đầu thực thi tác vụ."
  }

  if (action === "task.retry") {
    return "Thử lại thực thi tác vụ."
  }

  if (action === "task.retry_rejected") {
    return "Từ chối yêu cầu thử lại tác vụ."
  }

  if (action === "task.blocked") {
    const reason = safeGet(after, "reason")
    return typeof reason === "string" ? `Tác vụ bị chặn: ${reason}.` : "Tác vụ bị đánh dấu chặn."
  }

  if (action === "task.pause_requested") {
    return "Yêu cầu tạm dừng tác vụ."
  }

  if (action === "task.resumed") {
    return "Tiếp tục thực thi tác vụ."
  }

  if (action === "task.cancel_requested") {
    return "Yêu cầu hủy tác vụ."
  }

  if (action === "task.state_changed") {
    const fromState = safeGet(before, "state")
    const toState = safeGet(after, "state")
    if (typeof fromState === "string" && typeof toState === "string") {
      return `Chuyển trạng thái tác vụ từ ${fromState} sang ${toState}.`
    }
    if (typeof toState === "string") {
      return `Chuyển trạng thái tác vụ sang ${toState}.`
    }
    return "Thay đổi trạng thái tác vụ."
  }

  if (action === "task.completed") {
    return "Tác vụ hoàn thành thành công."
  }

  if (action === "task.push") {
    const branch = safeGet(after, "branch")
    return typeof branch === "string"
      ? `Đẩy mã nguồn tác vụ lên nhánh ${branch}.`
      : "Đẩy mã nguồn tác vụ lên git repository."
  }

  if (action === "push.approve") {
    const branch = safeGet(after, "branch")
    return typeof branch === "string"
      ? `Phê duyệt đẩy mã nguồn lên nhánh ${branch}.`
      : "Phê duyệt đẩy mã nguồn lên git."
  }

  if (action === "push.mismatch") {
    return "Phát hiện sai lệch mã nguồn khi đẩy git."
  }

  if (action === "release.create") {
    return "Tạo bản phát hành mới."
  }

  if (action.startsWith("release.approve.")) {
    const scope = action.slice("release.approve.".length)
    return `Phê duyệt phát hành cho phạm vi ${scope}.`
  }

  if (action === "release.approve") {
    return "Phê duyệt bản phát hành."
  }

  if (action === "release.deploy") {
    return "Triển khai bản phát hành."
  }

  if (action === "release.rollback") {
    return "Rollback bản phát hành về phiên bản trước."
  }

  if (action === "release.deploy.unknown") {
    return "Triển khai bản phát hành với kết quả không xác định."
  }

  if (action === "agent_profile.create") {
    const role = safeGet(after, "role")
    return typeof role === "string"
      ? `Tạo cấu hình vai trò agent "${role}".`
      : "Tạo cấu hình vai trò agent."
  }

  if (action === "agent_profile.update") {
    const role = safeGet(after, "role")
    return typeof role === "string"
      ? `Cập nhật cấu hình vai trò agent "${role}".`
      : "Cập nhật cấu hình vai trò agent."
  }

  if (action === "agent_profile.delete") {
    const role = safeGet(before, "role")
    return typeof role === "string"
      ? `Xóa cấu hình vai trò agent "${role}".`
      : "Xóa cấu hình vai trò agent."
  }

  if (action === "agent_profile.seed") {
    return "Khởi tạo dữ liệu mẫu vai trò agent."
  }

  if (action === "skills.rescan") {
    return "Quét lại danh mục kỹ năng của agent."
  }

  if (action === "maintenance.retention_dry_run" || action === "retention_dry_run") {
    return "Chạy thử nghiệm chính sách dọn dẹp dữ liệu lưu trữ."
  }

  if (action === "task.reaped_orphan") {
    return "Thu hồi tiến trình mồ côi của tác vụ."
  }

  if (action === "telegram.unauthorized_access") {
    return "Cảnh báo truy cập trái phép qua bot Telegram."
  }

  if (action === "telegram.deploy.rejected") {
    return "Từ chối yêu cầu triển khai qua Telegram."
  }

  if (action === "telegram.deploy.requested") {
    const env = safeGet(after, "targetEnv")
    return typeof env === "string"
      ? `Yêu cầu triển khai môi trường ${env} qua Telegram.`
      : "Yêu cầu triển khai qua Telegram."
  }

  if (action === "telegram.callback.created") {
    return "Tạo callback tương tác qua Telegram."
  }

  if (action === "telegram.callback.consumed") {
    return "Xử lý callback tương tác qua Telegram."
  }

  // Generic fallback for unknown actions: "<action> trên <target>"
  return `${action} trên ${entry.target}`
}
