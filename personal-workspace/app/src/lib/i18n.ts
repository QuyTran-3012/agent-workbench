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
    tasks: "Công việc",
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
    showcaseHeading:
      "Một không gian làm việc cho học tập, sản xuất video và phát triển sản phẩm.",
    showcaseDescription:
      "Theo dõi lộ trình AI Engineer, chuẩn bị bản dựng YouTube Studio và quản lý công việc hằng ngày trên cùng một hệ thống.",
    pillars: {
      aiEngineerTitle: "Lộ trình AI Engineer",
      aiEngineerDetail: "Checklist thực hành, bài tập và tiến độ theo từng chặng.",
      youtubeTitle: "YouTube Studio",
      youtubeDetail: "Kịch bản phiên bản, tài nguyên và quy trình dựng Remotion.",
      aiStudioTitle: "AI Studio & Sơ đồ tri thức",
      aiStudioDetail: "Khám phá liên kết mã nguồn – tài liệu và kiểm thử thay đổi.",
    },
    showcaseFooter: "Bố cục rõ trạng thái · Song ngữ VI / EN · Giao diện Sáng / Tối",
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
    manageModules: "Phân quyền module",
    manageModulesDescription:
      "Bật hoặc tắt các module mà người dùng này có thể truy cập.",
    noModulesEnabled: "Chưa bật module nào",
    editModules: "Sửa module",
    close: "Đóng",
    confirmUnban:
      "Mở khóa tài khoản này? Người dùng sẽ có thể đăng nhập lại.",
    resetPasswordDescription:
      "Nhập mật khẩu mới cho tài khoản này. Người dùng sẽ dùng mật khẩu này để đăng nhập.",
  },
  graph: {
    description: "Khám phá mối liên hệ giữa mã nguồn và tài liệu của dự án.",
    unavailable: "Chưa có sơ đồ để hiển thị",
    unavailableDescription:
      "Hãy tạo sơ đồ bằng Graphify, sau đó tải lại trang này.",
  },
  studio: {
    title: "YouTube Studio",
    description: "Sản xuất video tự động bằng quy trình AI Muse & Remotion.",
    nav: {
      videos: "Video",
      library: "Thư viện",
      settings: "Cài đặt",
    },
    aiSettings: {
      cardTitle: "Cấu hình AI",
      cardDescription:
        "Cấu hình endpoint OpenAI-compatible để tự động tạo kịch bản và phân cảnh.",
      baseUrlLabel: "Base URL",
      baseUrlDescription:
        "URL endpoint tương thích OpenAI (hỗ trợ HTTPS hoặc HTTP localhost/127.0.0.1).",
      modelLabel: "Mô hình (Model)",
      modelDescription:
        "Tên mô hình AI dùng để viết kịch bản (ví dụ: gpt-5, gpt-4o, claude-3-5-sonnet).",
      apiKeyLabel: "API Key",
      apiKeyDescription:
        "Để trống nếu muốn giữ nguyên khóa hiện tại. Khóa được mã hóa AES-256-GCM an toàn.",
      apiKeyPlaceholder: "Nhập API key mới (sk-...)",
      languageLabel: "Ngôn ngữ thoại mặc định",
      languageDescription:
        "Ngôn ngữ ưu tiên cho kịch bản và lời thoại khi tạo video mới.",
      timeoutLabel: "Thời gian chờ tối đa mỗi clip (giây)",
      timeoutDescription:
        "Giới hạn thời gian tạo mỗi đoạn clip (từ 60 đến 900 giây, mặc định 180s).",
      saveButton: "Lưu cài đặt",
      savedNotice: "Đã lưu cài đặt AI thành công",
      savingNotice: "Đang lưu…",
      errorGeneric:
        "Không thể lưu cài đặt. Vui lòng kiểm tra lại thông tin.",
      errorForbidden: "Bạn không có quyền thực hiện thao tác này.",
      invalidTimeout:
        "Thời gian chờ phải là số nguyên từ 60 đến 900 giây.",
      checkConnectionButton: "Kiểm tra kết nối",
      checkingConnection: "Đang kiểm tra kết nối…",
      checkSuccessModelFound:
        "Kết nối thành công! Đã tìm thấy model trong danh sách.",
      checkSuccessModelNotFound:
        "Kết nối thành công tới endpoint nhưng không tìm thấy model đã cấu hình.",
      checkFailed: "Kiểm tra kết nối thất bại: ",
      checkCancelled: "Đã hủy kiểm tra kết nối.",
      checkNoKey:
        "Chưa có API key. Vui lòng nhập và lưu cài đặt trước khi kiểm tra.",
    },
    library: {
      pageTitle: "Thư viện Studio",
      pageDescription:
        "Quản lý nhân vật và bối cảnh tái sử dụng cho các kịch bản video AI Muse.",
      charactersTab: "Nhân vật",
      settingsTab: "Bối cảnh",
      addCharacterBtn: "Thêm nhân vật",
      addSettingBtn: "Thêm bối cảnh",
      addCharacterTitle: "Thêm nhân vật mới",
      editCharacterTitle: "Chỉnh sửa nhân vật",
      addSettingTitle: "Thêm bối cảnh mới",
      editSettingTitle: "Chỉnh sửa bối cảnh",
      dialogDesc:
        "Quản lý thông tin và hình ảnh đại diện để AI nhận diện khi tạo phân cảnh.",
      nameLabel: "Tên gọi",
      namePlaceholder: "Ví dụ: Mèo Đen Béo",
      nameHelp: "Tối đa 120 ký tự.",
      descLabel: "Mô tả chi tiết",
      descPlaceholder: "Mô tả ngoại hình, trang phục, đặc điểm nhận dạng...",
      descHelp:
        "Tối đa 2000 ký tự. AI sẽ dùng mô tả này để đưa vào prompt sinh video.",
      imageLabel: "Ảnh tham chiếu",
      imageHelp: "Định dạng PNG, JPEG, WebP. Tối đa 5 MB.",
      removeImg: "Gỡ bỏ ảnh",
      saveButton: "Lưu lại",
      savingButton: "Đang lưu...",
      cancelButton: "Hủy",
      deleteButton: "Xóa",
      deletingButton: "Đang xóa...",
      inUseNotice: "Đang dùng ở {count} video, không thể xóa.",
      emptyCharacters: "Chưa có nhân vật nào",
      emptySettings: "Chưa có bối cảnh nào",
      emptyDescCharacters:
        "Thêm các nhân vật tái sử dụng để AI đồng bộ phong cách và lời thoại giữa các cảnh.",
      emptyDescSettings:
        "Thêm các bối cảnh để AI mô tả chính xác không gian cho từng phân cảnh.",
      editBtn: "Sửa",
    },
    videos: {
      title: "YouTube Studio",
      description: "Sản xuất video tự động bằng quy trình AI Muse & Remotion.",
      newVideo: "Tạo video mới",
      noVideos: "Chưa có video nào",
      noVideosDesc:
        "Bắt đầu sản xuất bằng cách tạo video đầu tiên từ ý tưởng của bạn với AI Muse.",
      backToVideos: "Quay lại danh sách video",
      aspectLandscape: "Ngang",
      aspectPortrait: "Dọc",
      status: {
        draft: "Bản nháp",
        writing_script: "Đang viết kịch bản",
        awaiting_review: "Chờ duyệt kịch bản",
        generating_clips: "Đang tạo clips",
        ready: "Hoàn tất",
        failed: "Thất bại",
      },
      form: {
        step1Title: "Bước 1: Chọn quy trình sản xuất",
        step1Desc:
          "Chọn mô hình sản xuất nội dung phù hợp với định dạng video bạn muốn làm.",
        step2Title: "Bước 2: Thông tin video & Kịch bản",
        step2Desc:
          "Cung cấp ý tưởng cốt lõi và định dạng để AI Muse tự động phát triển kịch bản chi tiết.",
        ideaLabel: "Ý tưởng nội dung",
        styleLabel: "Phong cách chung (tùy chọn)",
        aspectLabel: "Tỷ lệ khung hình",
        languageLabel: "Ngôn ngữ thoại & Kịch bản",
        submitButton: "Tạo và cho AI viết kịch bản",
        submittingButton: "Đang tạo video...",
        missingKeyTitle: "Chưa cấu hình API Key AI",
        missingKeyDesc:
          "Bạn cần thiết lập OpenAI-compatible API key trong phần Cài đặt trước khi AI có thể bắt đầu viết kịch bản.",
        goToSettings: "Đến trang Cài đặt AI",
        configureKeyNow: "Thiết lập API key ngay",
      },
      pipelines: {
        ai_muse_title: "AI Muse Video",
        ai_muse_desc:
          "Quy trình AI viết kịch bản, lời thoại từng giây và dựng video bằng Remotion.",
        vietsub_title: "Auto Vietsub",
        vietsub_desc:
          "Tự động phiên âm giọng nói, dịch và chèn phụ đề vào video.",
        news_title: "AI Bản Tin",
        news_desc: "Tạo video tin tức tự động với phát thanh viên AI ảo.",
        blender_title: "Blender 3D",
        blender_desc:
          "Dựng hình chuyển động và diễn hoạt 3D kết hợp Blender.",
        comingSoon: "Sắp có",
      },
    },
    videoDetail: {
      backToVideos: "Quay lại danh sách video",
      videoIdea: "Ý tưởng video",
      artStyle: "Phong cách nghệ thuật",
    },
    job: {
      queued: "Đang xếp hàng chờ AI...",
      writing: "AI đang viết kịch bản...",
      cancel: "Hủy tác vụ",
      retry: "Thử lại kịch bản",
      errorNoKey: "Chưa có API key, vui lòng vào Cài đặt để thêm key.",
      errorBadJson: "AI trả dữ liệu kịch bản không hợp lệ.",
      errorHttp401: "API key sai hoặc đã hết hạn (HTTP 401).",
      errorHttp429: "Vượt giới hạn tốc độ gọi AI (HTTP 429). Vui lòng thử lại sau.",
    },
    scenes: {
      add: "Thêm cảnh mới",
      save: "Lưu kịch bản",
      rewrite: "Cho AI viết lại",
      sendToMuse: "Gửi Muse",
      musePreview: "Prompt sẽ gửi Muse (xem trước)",
      dialogue: "Lời thoại",
    },
    museAccounts: {
      cardTitle: "Tài khoản Muse",
      cardDescription:
        "Quản lý các tài khoản Meta/Muse dùng để sinh video tự động trên máy chủ.",
      addTitle: "Thêm tài khoản mới",
      addDesc:
        "Nhập tên gợi nhớ (1–40 ký tự). Sau khi thêm, hệ thống sẽ mở cửa sổ Chrome trên máy chủ để bạn đăng nhập Meta/Muse.",
      addButton: "Thêm và đăng nhập",
      checkButton: "Kiểm tra",
      reloginButton: "Đăng nhập lại",
      setDefaultButton: "Đặt làm mặc định",
      deleteButton: "Xóa",
      defaultBadge: "Mặc định",
      statusOk: "Đã đăng nhập",
      statusExpired: "Hết phiên",
      statusRestricted: "Bị hạn chế",
      statusUnknown: "Chưa kiểm tra",
      waitingLoginNotice:
        "Đang chờ đăng nhập trên máy chủ: đăng nhập Meta trong cửa sổ Chrome vừa mở, xong thì đóng cửa sổ (tự đóng sau 10 phút).",
      deleteConfirmTitle: "Xác nhận xóa tài khoản Muse",
      deleteConfirmDesc:
        "Thao tác này sẽ xóa vĩnh viễn tài khoản và toàn bộ phiên đăng nhập trên máy chủ.",
      errBusy: "Tài khoản đang có tác vụ xử lý trên máy chủ. Vui lòng chờ.",
      errDuplicate: "Tên tài khoản này đã tồn tại. Vui lòng chọn tên khác.",
      errInvalid: "Tên tài khoản không hợp lệ (từ 1 đến 40 ký tự).",
      noAccounts:
        "Chưa có tài khoản Muse nào. Hãy thêm tài khoản đầu tiên bên dưới để bắt đầu.",
    },
    clips: {
      sectionTitle: "Clip Muse",
      statusNone: "Chưa có clip",
      statusOk: "Đã có clip",
      statusStale: "Đã sửa kịch bản, cần tạo lại clip",
      statusNeedsFix: "Muse 3 lần không ra video, hãy viết lại hành động",
      orientationWarningTitle: "Cảnh báo hướng khung hình clip",
      orientationWarningDesc:
        "Clip có tỷ lệ khung hình ngược với video. Bạn có thể tạo lại cảnh để thử lấy đúng tỷ lệ.",
      regenerateButton: "Tạo lại cảnh này",
      regenerateConfirmTitle: "Tạo lại clip cho cảnh này",
      regenerateConfirmDesc:
        "Muse sẽ tạo phiên bản clip mới cho riêng cảnh này dựa trên prompt hiện tại. Tiếp tục?",
      selectedBadge: "Đang chọn",
      selectVersion: "Chọn bản này",
      versionsTitle: "Các phiên bản đã tạo",
    },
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
      tasks: "Tasks",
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
      showcaseHeading:
        "One workspace for learning, video production, and product building.",
      showcaseDescription:
        "Track your AI Engineer roadmap, prepare YouTube Studio drafts, and organize daily tasks in a single system.",
      pillars: {
        aiEngineerTitle: "AI Engineer Roadmap",
        aiEngineerDetail: "Hands-on checklists, exercises, and milestone progress.",
        youtubeTitle: "YouTube Studio",
        youtubeDetail: "Versioned scripts, assets, and Remotion build workflows.",
        aiStudioTitle: "AI Studio & Knowledge Graph",
        aiStudioDetail: "Explore code–doc connections and verify proposed changes.",
      },
      showcaseFooter: "Clear status · Bilingual EN / VI · Light & Dark themes",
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
      manageModules: "Manage modules",
      manageModulesDescription:
        "Enable or disable modules accessible by this user.",
      noModulesEnabled: "No modules enabled",
      editModules: "Edit modules",
      close: "Close",
      confirmUnban:
        "Restore this account? The user will be able to sign in again.",
      resetPasswordDescription:
        "Enter a new password for this account. The user will use this password to sign in.",
    },
    graph: {
      description:
        "Explore relationships between project code and documentation.",
      unavailable: "No graph available",
      unavailableDescription:
        "Generate a graph with Graphify, then reload this page.",
    },
    studio: {
      title: "YouTube Studio",
      description:
        "Automated video production pipeline with AI Muse & Remotion.",
      nav: {
        videos: "Videos",
        library: "Library",
        settings: "Settings",
      },
      aiSettings: {
        cardTitle: "AI Configuration",
        cardDescription:
          "Configure an OpenAI-compatible endpoint for script and scene generation.",
        baseUrlLabel: "Base URL",
        baseUrlDescription:
          "OpenAI-compatible API endpoint (HTTPS or HTTP localhost/127.0.0.1).",
        modelLabel: "Model",
        modelDescription:
          "AI model identifier for scriptwriting (e.g. gpt-5, gpt-4o).",
        apiKeyLabel: "API Key",
        apiKeyDescription:
          "Leave blank to keep existing key. Stored securely with AES-256-GCM encryption.",
        apiKeyPlaceholder: "Enter new API key (sk-...)",
        languageLabel: "Default Language",
        languageDescription:
          "Preferred language for video scripts and spoken dialogues.",
        timeoutLabel: "Max clip timeout (seconds)",
        timeoutDescription:
          "Maximum generation timeout per clip (60 to 900 seconds, default 180s).",
        saveButton: "Save settings",
        savedNotice: "AI settings saved successfully",
        savingNotice: "Saving…",
        errorGeneric: "Failed to save settings. Please verify input fields.",
        errorForbidden: "You do not have permission to perform this action.",
        invalidTimeout:
          "Timeout must be an integer between 60 and 900 seconds.",
        checkConnectionButton: "Check connection",
        checkingConnection: "Checking connection…",
        checkSuccessModelFound:
          "Connection successful! Model found in list.",
        checkSuccessModelNotFound:
          "Connected to endpoint, but configured model was not found.",
        checkFailed: "Connection check failed: ",
        checkCancelled: "Connection check cancelled.",
        checkNoKey:
          "No API key configured. Please enter and save settings before checking.",
      },
      library: {
        pageTitle: "Studio Library",
        pageDescription:
          "Manage reusable characters and settings for AI Muse video scripts.",
        charactersTab: "Characters",
        settingsTab: "Settings",
        addCharacterBtn: "Add Character",
        addSettingBtn: "Add Setting",
        addCharacterTitle: "Add Character",
        editCharacterTitle: "Edit Character",
        addSettingTitle: "Add Setting",
        editSettingTitle: "Edit Setting",
        dialogDesc:
          "Manage details and reference image for AI scene generation.",
        nameLabel: "Name",
        namePlaceholder: "e.g. Fat Black Cat",
        nameHelp: "Maximum 120 characters.",
        descLabel: "Description",
        descPlaceholder: "Appearance, clothing, distinctive features...",
        descHelp:
          "Max 2000 characters. Used by AI in video generation prompts.",
        imageLabel: "Reference Image",
        imageHelp: "PNG, JPEG, WebP format. Maximum 5 MB.",
        removeImg: "Remove Image",
        saveButton: "Save",
        savingButton: "Saving...",
        cancelButton: "Cancel",
        deleteButton: "Delete",
        deletingButton: "Deleting...",
        inUseNotice: "In use by {count} video(s), cannot delete.",
        emptyCharacters: "No characters yet",
        emptySettings: "No settings yet",
        emptyDescCharacters:
          "Add reusable characters to maintain consistent appearance across scenes.",
        emptyDescSettings:
          "Add settings to help AI accurately describe scene locations.",
        editBtn: "Edit",
      },
      videos: {
        title: "YouTube Studio",
        description:
          "Automated video production pipeline with AI Muse & Remotion.",
        newVideo: "New video",
        noVideos: "No videos yet",
        noVideosDesc:
          "Start production by creating your first video from an idea with AI Muse.",
        backToVideos: "Back to videos",
        aspectLandscape: "Landscape",
        aspectPortrait: "Portrait",
        status: {
          draft: "Draft",
          writing_script: "Writing script",
          awaiting_review: "Awaiting review",
          generating_clips: "Generating clips",
          ready: "Ready",
          failed: "Failed",
        },
        form: {
          step1Title: "Step 1: Choose production pipeline",
          step1Desc:
            "Select the content production workflow that matches your video format.",
          step2Title: "Step 2: Video details & script",
          step2Desc:
            "Provide the core idea and format for AI Muse to develop a detailed script.",
          ideaLabel: "Video idea",
          styleLabel: "Visual style (optional)",
          aspectLabel: "Aspect ratio",
          languageLabel: "Dialogue & script language",
          submitButton: "Create & generate AI script",
          submittingButton: "Creating video...",
          missingKeyTitle: "AI API Key not configured",
          missingKeyDesc:
            "You need to configure an OpenAI-compatible API key in Settings before AI can write scripts.",
          goToSettings: "Go to AI Settings",
          configureKeyNow: "Configure API key now",
        },
        pipelines: {
          ai_muse_title: "AI Muse Video",
          ai_muse_desc:
            "AI scriptwriting, timed dialogue, and Remotion video composition.",
          vietsub_title: "Auto Vietsub",
          vietsub_desc:
            "Automatic speech transcription, translation, and subtitle burning.",
          news_title: "AI Newsroom",
          news_desc: "Automated news videos with virtual AI presenters.",
          blender_title: "Blender 3D",
          blender_desc: "3D motion graphics and animation powered by Blender.",
          comingSoon: "Coming soon",
        },
      },
      videoDetail: {
        backToVideos: "Back to videos",
        videoIdea: "Video idea",
        artStyle: "Art style",
      },
      job: {
        queued: "Job queued, waiting for AI worker...",
        writing: "AI is writing script...",
        cancel: "Cancel job",
        retry: "Retry script",
        errorNoKey:
          "No API key configured. Please visit Settings to set up your key.",
        errorBadJson: "AI returned invalid script format.",
        errorHttp401: "API key is invalid or expired (HTTP 401).",
        errorHttp429: "Rate limit exceeded (HTTP 429). Please retry later.",
      },
      scenes: {
        add: "Add new scene",
        save: "Save scenes",
        rewrite: "Rewrite with AI",
        sendToMuse: "Send to Muse",
        musePreview: "Muse prompt preview",
        dialogue: "Dialogue",
      },
      museAccounts: {
        cardTitle: "Muse Accounts",
        cardDescription:
          "Manage Meta/Muse accounts used to generate automated video clips on server.",
        addTitle: "Add new account",
        addDesc:
          "Enter a memorable name (1–40 chars). A Chrome window will open on the server for Meta/Muse login.",
        addButton: "Add and login",
        checkButton: "Check",
        reloginButton: "Re-login",
        setDefaultButton: "Set as default",
        deleteButton: "Delete",
        defaultBadge: "Default",
        statusOk: "Logged in",
        statusExpired: "Expired",
        statusRestricted: "Restricted",
        statusUnknown: "Not checked",
        waitingLoginNotice:
          "Waiting for login on the server: log in to Meta in the newly opened Chrome window, then close the window (auto-closes after 10 minutes).",
        deleteConfirmTitle: "Confirm Delete Muse Account",
        deleteConfirmDesc:
          "This will permanently delete the account and its login session files on the server.",
        errBusy: "Account is currently busy with a background task. Please wait.",
        errDuplicate: "An account with this name already exists. Please choose another name.",
        errInvalid: "Invalid account name (1 to 40 characters).",
        noAccounts:
          "No Muse accounts yet. Add your first account below to get started.",
      },
      clips: {
        sectionTitle: "Muse Clip",
        statusNone: "No clips",
        statusOk: "Clip ready",
        statusStale: "Script edited, regenerate needed",
        statusNeedsFix: "Muse failed 3 times, rewrite action",
        orientationWarningTitle: "Clip orientation warning",
        orientationWarningDesc:
          "Clip aspect ratio is inverted relative to video. Consider regenerating this scene.",
        regenerateButton: "Regenerate scene",
        regenerateConfirmTitle: "Regenerate Clip for This Scene",
        regenerateConfirmDesc:
          "Muse will generate a new clip version for this scene based on the current prompt. Continue?",
        selectedBadge: "Active",
        selectVersion: "Select",
        versionsTitle: "Generated versions",
      },
    },
    notImplemented: "Not built yet.",
    toggleMenu: "Toggle menu",
    switchLanguage: "Tiếng Việt",
    toggleTheme: "Toggle color theme",
  },
}
