# Hạ tầng Browser Python dùng chung (`automation.browser`)

Mô-đun quản lý trình duyệt Playwright Chrome dùng chung cho các tác vụ Python trong `personal-workspace` (bao gồm crawler prompt, kiểm tra web tự động, hoặc tác vụ thu thập dữ liệu trong tương lai).

---

## 1. Nguyên tắc thiết kế & Ranh giới bảo mật

1. **Chỉ duy nhất `automation.browser` được khởi tạo Playwright / Browser Context**:
   - Các adapter crawler hoặc tác vụ khác tuyệt đối không tự gọi `sync_playwright()` hay `chromium.launch()`.
   - Sử dụng trình duyệt Chrome đã cài sẵn trên máy thông qua `channel="chrome"`.
2. **Khóa Profile bằng `realpath` (`ProfileLock`)**:
   - Ngăn chặn triệt để xung đột `Default/LOCK` khi có hai tiến trình hoặc lịch chạy tự động cùng mở chung một thư mục profile Chrome.
   - Sử dụng kernel file-locking (`msvcrt` trên Windows, `fcntl` trên POSIX) kết hợp kiểm tra đường dẫn thật `os.path.realpath`.
3. **Chính sách Mạng & Chống SSRF (`NetworkPolicy`)**:
   - Ép buộc giao thức `https://`, cấm userinfo (`user:pass@host`).
   - Lọc theo domain allowlist (`allowed_page_hosts`, `allowed_media_hosts`).
   - Chặn phân giải DNS trỏ vào dải IP nội bộ/private/loopback/link-local/multicast để chống SSRF.
4. **Phát hiện Thử thách Bot / Cloudflare (`ChallengeDetector`)**:
   - Khi phát hiện Cloudflare Turnstile, trang 403 "Just a moment...", gọi ngay callback `on_challenge` để chuyển trạng thái sang `waiting_for_user`.
   - **Tuyệt đối không** tự động giải hoặc bypass CAPTCHA.
5. **Vòng đời & Dọn dẹp Tiến trình (`BrowserLifecycle`)**:
   - Tự động hủy tác vụ khi quá thời gian `timeout_sec`.
   - Đóng trang và context có thời gian ân hạn 5 giây (`grace_period_sec`).
   - Dọn sạch cây tiến trình con nếu Chrome bị treo.
6. **Không chứa selector hay logic nghiệp vụ**:
   - Không chứa bất kỳ CSS/XPath selector nào của các trang web cụ thể.
   - Không import app DB, Prisma client, crawler adapters, hay YouTube Studio.
   - Caller chỉ truyền cấu hình dạng dữ liệu và typed callable, không truyền mã thực thi tùy ý.

---

## 2. Hướng dẫn sử dụng cho các tác vụ Python khác

### Khởi tạo phiên trình duyệt không profile (Incognito)

```python
from automation.browser import (
    BrowserCallbacks,
    NetworkPolicy,
    launch_browser_session,
)

policy = NetworkPolicy(
    allowed_page_hosts={"example.com", "www.example.com"},
    block_private_ips=True,
)

callbacks = BrowserCallbacks(
    on_challenge=lambda url, status, title: print(f"Challenge at {url}"),
    logger=print,
)

with launch_browser_session(
    headless=True,
    network_policy=policy,
    callbacks=callbacks,
    timeout_sec=30.0,
) as session:
    page = session.new_page()
    page.goto("https://example.com")
    print(page.title())
```

### Khởi tạo phiên với Persistent Profile riêng biệt

```python
from automation.browser import ProfileLockedError, launch_browser_session

profile_dir = "D:/claude-storage-local/profiles/my-task-profile"

try:
    with launch_browser_session(
        profile_dir=profile_dir,
        headless=False,
        timeout_sec=120.0,
    ) as session:
        page = session.new_page()
        page.goto("https://target-site.com")
        # Kiểm tra challenge
        if session.check_page_challenge(page):
            print("Bot challenge detected, pausing for user verification.")
except ProfileLockedError as e:
    print(f"Profile is in use by PID {e.owner_pid}: {e}")
```

---

## 3. Bộ kiểm thử Unit Test

Chạy bộ unit test độc lập (có mock, không cần mở Chrome thật):

```powershell
python -m unittest discover -s personal-workspace/automation/browser/tests -p "test_*.py"
```

## 4. Tải nhạc Pixabay theo filter

Downloader dùng Playwright ở `automation/pixabay/download_music.py`, chỉ tải tối đa
20 track qua nút `Free Download` chính thức của Pixabay và ghi `manifest.json` cùng
thư mục output:

```powershell
python automation/pixabay/download_music.py `
  --genre ambient `
  --mood peaceful `
  --movement slow `
  --duration 30-120 `
  --theme "music for videos" `
  --limit 3 `
  --output downloads/pixabay-philosophy
```

Nếu Pixabay thay đổi URL filter, dùng URL đã tạo từ trình duyệt:

```powershell
python automation/pixabay/download_music.py `
  --search-url "https://pixabay.com/music/search/theme/music%20for%20videos/?duration=30-120" `
  --limit 3
```

Script dừng khi gặp CAPTCHA/Cloudflare; không tự động bypass challenge.
