// Dùng được cả ở server lẫn client; đọc cookie ở server nằm trong get-locale.ts.
export type Locale = "vi" | "en"

export const LOCALE_COOKIE = "locale"

// English is the default; an explicit Vietnamese preference is preserved.
export function toLocale(value: string | undefined): Locale {
  return value === "vi" ? "vi" : "en"
}

const vi = {
  nav: {
    home: "Hôm nay",
    aiEngineer: "AI Engineer",
    youtube: "YouTube Studio",
    aiStudio: "AI Studio",
    calendar: "Lịch",
    resources: "Tài nguyên",
    settings: "Cài đặt",
    users: "Quản lý người dùng",
    knowledgeGraph: "Sơ đồ tri thức",
  },
  auth: {
    signIn: "Đăng nhập",
    signUp: "Đăng ký",
    signOut: "Đăng xuất",
    signInDescription: "Đăng nhập để tiếp tục học và làm nội dung của bạn.",
    signUpDescription:
      "Tạo tài khoản riêng. Quản trị viên sẽ bật các module bạn cần.",
    email: "Email",
    password: "Mật khẩu",
    confirmPassword: "Nhập lại mật khẩu",
    name: "Tên",
    noAccount: "Chưa có tài khoản?",
    haveAccount: "Đã có tài khoản?",
    invalidCredentials: "Email hoặc mật khẩu không đúng",
    passwordTooShort: "Mật khẩu phải có ít nhất 8 ký tự",
    passwordTooLong: "Mật khẩu không được quá 128 ký tự",
    passwordMismatch: "Mật khẩu nhập lại không khớp",
    emailTaken: "Email này đã được đăng ký",
    invalidEmail: "Nhập địa chỉ email hợp lệ",
    nameRequired: "Vui lòng nhập tên",
    passwordRequired: "Vui lòng nhập mật khẩu",
    genericError: "Không thể thực hiện. Vui lòng thử lại.",
    pending: "Đang xử lý…",
    tooManyRequests: "Bạn thao tác quá nhanh. Vui lòng chờ rồi thử lại.",
    accountBanned: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
  },
  account: {
    title: "Tài khoản của tôi",
    profileTitle: "Thông tin cá nhân",
    profileDescription: "Cập nhật tên hiển thị trong ứng dụng.",
    emailDescription: "Email dùng để đăng nhập, chưa hỗ trợ thay đổi tại đây.",
    saveName: "Lưu tên",
    changePassword: "Đổi mật khẩu",
    passwordDescription:
      "Nhập mật khẩu hiện tại để đặt mật khẩu mới. Các phiên khác sẽ được đăng xuất.",
    currentPassword: "Mật khẩu hiện tại",
    newPassword: "Mật khẩu mới",
    saved: "Đã lưu tên",
    passwordUpdated: "Đã đổi mật khẩu",
    wrongCurrentPassword: "Mật khẩu hiện tại không đúng",
    avatarTitle: "Ảnh đại diện",
    avatarDescription:
      "Chọn ảnh PNG, JPEG hoặc WebP. Ảnh được cắt vuông và thu nhỏ trước khi lưu.",
    chooseAvatar: "Chọn ảnh",
    removeAvatar: "Xóa ảnh",
    avatarSaved: "Đã cập nhật ảnh đại diện",
    avatarInvalid: "Không đọc được ảnh này. Hãy chọn ảnh PNG, JPEG hoặc WebP.",
  },
  admin: {
    title: "Quản lý người dùng",
    description:
      "Quản lý quyền module và trạng thái tài khoản. Hôm nay và Cài đặt luôn được bật.",
    role: "Vai trò",
    status: "Trạng thái",
    active: "Hoạt động",
    banned: "Đã khóa",
    createdAt: "Ngày tạo",
    modules: "Module được bật",
    ban: "Khóa tài khoản",
    unban: "Mở khóa",
    setPassword: "Đặt mật khẩu mới",
    confirmBan:
      "Khóa tài khoản này? Các phiên đăng nhập của người dùng sẽ bị thu hồi.",
    forbidden: "Bạn không có quyền thực hiện thao tác này",
    adminProtected:
      "Không thể thay đổi tài khoản quản trị viên bằng thao tác này",
    invalidModule: "Module không hợp lệ hoặc luôn được bật",
    passwordTooShort: "Mật khẩu phải có ít nhất 8 ký tự",
    passwordUpdated: "Đã đặt mật khẩu mới",
    save: "Lưu",
    cancel: "Hủy",
    previousPage: "Trang trước",
    nextPage: "Trang sau",
    pageLabel: "Trang",
    noUsers: "Chưa có người dùng",
    actions: "Thao tác",
    adminRole: "Quản trị viên",
    userRole: "Người dùng",
    passwordLabel: "Mật khẩu mới",
    confirmPasswordReset: "Đặt mật khẩu mới cho tài khoản này?",
  },
  graph: {
    description: "Khám phá mối liên hệ giữa mã nguồn và tài liệu của dự án.",
    unavailable: "Chưa có sơ đồ để hiển thị",
    unavailableDescription:
      "Hãy tạo sơ đồ bằng Graphify, sau đó tải lại trang này.",
  },
  notImplemented: "Chưa triển khai.",
  toggleMenu: "Đóng/mở menu",
  // Nút đổi ngôn ngữ ghi tên ngôn ngữ sẽ chuyển sang.
  switchLanguage: "English",
  toggleTheme: "Đổi giao diện sáng/tối",
}

export type Dictionary = typeof vi
export type NavKey = keyof Dictionary["nav"]

export const dictionaries: Record<Locale, Dictionary> = {
  vi,
  en: {
    nav: {
      home: "Today",
      aiEngineer: "AI Engineer",
      youtube: "YouTube Studio",
      aiStudio: "AI Studio",
      calendar: "Calendar",
      resources: "Resources",
      settings: "Settings",
      users: "User management",
      knowledgeGraph: "Knowledge Graph",
    },
    auth: {
      signIn: "Sign in",
      signUp: "Sign up",
      signOut: "Sign out",
      signInDescription:
        "Sign in to continue learning and creating your content.",
      signUpDescription:
        "Create your own account. An administrator will enable the modules you need.",
      email: "Email",
      password: "Password",
      confirmPassword: "Confirm password",
      name: "Name",
      noAccount: "Don't have an account?",
      haveAccount: "Already have an account?",
      invalidCredentials: "Incorrect email or password",
      passwordTooShort: "Password must contain at least 8 characters",
      passwordTooLong: "Password must not exceed 128 characters",
      passwordMismatch: "Passwords do not match",
      emailTaken: "This email is already registered",
      invalidEmail: "Enter a valid email address",
      nameRequired: "Please enter your name",
      passwordRequired: "Please enter your password",
      genericError: "Unable to complete the request. Please try again.",
      pending: "Processing…",
      tooManyRequests: "Too many requests. Please wait and try again.",
      accountBanned:
        "Your account has been suspended. Please contact an administrator.",
    },
    account: {
      title: "My account",
      profileTitle: "Personal information",
      profileDescription: "Update your display name in the application.",
      emailDescription: "Your sign-in email cannot be changed here yet.",
      saveName: "Save name",
      changePassword: "Change password",
      passwordDescription:
        "Enter your current password to set a new one. Your other sessions will be signed out.",
      currentPassword: "Current password",
      newPassword: "New password",
      saved: "Name saved",
      passwordUpdated: "Password changed",
      wrongCurrentPassword: "Incorrect current password",
      avatarTitle: "Profile picture",
      avatarDescription:
        "Choose a PNG, JPEG or WebP image. It is cropped to a square and resized before saving.",
      chooseAvatar: "Choose image",
      removeAvatar: "Remove image",
      avatarSaved: "Profile picture updated",
      avatarInvalid:
        "This image could not be read. Choose a PNG, JPEG or WebP image.",
    },
    admin: {
      title: "User management",
      description:
        "Manage module access and account status. Today and Settings are always enabled.",
      role: "Role",
      status: "Status",
      active: "Active",
      banned: "Suspended",
      createdAt: "Created at",
      modules: "Enabled modules",
      ban: "Suspend account",
      unban: "Restore account",
      setPassword: "Set new password",
      confirmBan:
        "Suspend this account? The user's sign-in sessions will be revoked.",
      forbidden: "You do not have permission to perform this action",
      adminProtected: "The administrator account is protected from this action",
      invalidModule: "This module is invalid or always enabled",
      passwordTooShort: "Password must contain at least 8 characters",
      passwordUpdated: "New password saved",
      save: "Save",
      cancel: "Cancel",
      previousPage: "Previous page",
      nextPage: "Next page",
      pageLabel: "Page",
      noUsers: "No users yet",
      actions: "Actions",
      adminRole: "Administrator",
      userRole: "User",
      passwordLabel: "New password",
      confirmPasswordReset: "Set a new password for this account?",
    },
    graph: {
      description:
        "Explore relationships between project code and documentation.",
      unavailable: "No graph available",
      unavailableDescription:
        "Generate a graph with Graphify, then reload this page.",
    },
    notImplemented: "Not built yet.",
    toggleMenu: "Toggle menu",
    switchLanguage: "Tiếng Việt",
    toggleTheme: "Toggle color theme",
  },
}
