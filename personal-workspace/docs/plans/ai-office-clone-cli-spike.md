# Báo cáo Nghiên cứu Kỹ thuật CLI, Model và Ranh giới Cô lập (CLI Spike T0)

- Ngày hoàn thành: 2026-11-15 (Cập nhật sau Codex review)
- Thuộc mốc: Milestone M1 — Core Platform
- Phạm vi: Task T0 (`.delegate/tasks/2026-11-15-ai-office-clone/T0.brief.md`)
- Trạng thái: Đã cập nhật phân định probe thật vs suy luận spec; loại bỏ toàn bộ permission bypass; phần smoke test có quota chờ phê duyệt riêng theo brief.

---

## 1. Mục tiêu và Phương pháp tiếp cận

Báo cáo này thiết lập nền tảng kỹ thuật cho module **AI Office Clone** (`personal-workspace/app/src/modules/ai-office-clone/`), phục vụ việc điều phối 3 CLI trên máy host:
1. `claude` (Claude Code CLI của Anthropic)
2. `codex` (OpenAI Codex CLI)
3. `agy` (Google Antigravity CLI)

### Nguyên tắc an toàn và kiểm thử
- **Bảo toàn hạn ngạch (Zero-Quota First):** Toàn bộ phép đo thực tế trong đợt spike này được thực hiện bằng các lệnh cấu hình, phiên bản, trạng thái đăng nhập và truy vấn quota RPC nội bộ (`models`, `auth status`, `login status`, `account/rateLimits/read`), tuyệt đối không tiêu hao token/quota gọi mô hình khi chưa có chỉ thị duyệt mở smoke test.
- **Minh bạch nguồn gốc dữ liệu (Provenance):** Phân định rạch ròi giữa dữ liệu trích xuất thật (`real_capture_no_quota`) và dữ liệu suy luận từ tài liệu/đặc tả (`spec_derived_unverified`). Các capability chưa qua live smoke không được coi là sự thật đã kiểm chứng.
- **Fail-Closed:** Các adapter ở T4 và T8 khi cần sử dụng một capability chưa được xác minh trong live smoke phải áp dụng nguyên tắc fail-closed (chặn lại và báo lỗi), không tự giả định chạy thành công.
- **Bảo mật tuyệt đối (Secret Redaction & No Bypass):** Không lưu trữ secret; loại bỏ toàn bộ khuyến nghị về cờ bypass quyền (`--dangerously-skip-permissions`, `danger-full-access`).

---

## 2. Bảng tổng hợp năng lực 3 CLI trên môi trường thực tế

| Tiêu chí | `claude` (Anthropic) | `codex` (OpenAI) | `agy` (Google Antigravity) |
|---|---|---|---|
| **Phiên bản ghim thực tế** | `2.1.319 (Claude Code)` | `codex-cli 0.167.0` | `1.5.9` |
| **Đường dẫn thực thi (Windows)** | `C:\Users\yukit\AppData\Roaming\npm\claude.cmd` | `C:\Users\yukit\AppData\Roaming\npm\codex.cmd` | `C:\Users\yukit\.gemini\bin\agy.exe` |
| **Cần shell wrapper (Windows)** | Có (`shell: true` cho `.cmd`) | Có (`shell: true` cho `.cmd`) | Không (chạy trực tiếp `.exe`) |
| **Lệnh kiểm tra auth không tốn quota** | `claude auth status --json` (mã 0 nếu đã login, 1 nếu chưa) | `codex login status` (mã 0) | `agy models` (mã 0 khi login hợp lệ) |
| **Trạng thái auth đo được lúc spike** | `loggedIn: false` [Đo thật] | `Logged in using ChatGPT` [Đo thật] | `Đã đăng nhập` (trả về 6 model) [Đo thật] |
| **Kiểm tra quota không tốn model token** | Chưa có endpoint nội bộ zero-quota | `codex app-server` RPC `account/rateLimits/read` [Đo thật] | Tránh `agy -p /usage` (bài học 2026-11-08 tốn 49k token); dùng `agy models` |
| **Hình thức chuyển giao prompt** | Argv hoặc stdin [Suy luận spec] | Stdin qua `-` [Suy luận spec] | Argv dạng `--print=<text>` [Suy luận spec] |
| **Định dạng luồng realtime** | Stream-json (NDJSON) [Chưa xác minh live] | JSONL stdout (`--json`) [Chưa xác minh live] | Stream-json [Chưa xác minh live] |
| **Cơ chế khôi phục phiên (Resume)** | `--resume <session-id>` [Chưa xác minh live] | `codex exec resume <thread_id> -` [Chưa xác minh live] | `--conversation <id>` [Chưa xác minh live] |
| **Cờ chọn Model** | `--model <name>` (Model chưa đo vì chưa login) | `-m <name>` (Các model mục 5.4 chưa đo live) | `--model <name>` (`gemini-3.8-flash-high` có trong catalog) |
| **Cờ chọn Reasoning Effort** | Không có cờ CLI (theo model) | `-c model_reasoning_effort=<level>` [Chưa xác minh live] | `--effort <level>` [Chưa xác minh live] |
| **Mức độ Sandbox tích hợp** | Giới hạn công cụ (`--tools`, `--bare`) | `read-only`, `workspace-write` (bỏ `danger-full-access`) | `--sandbox` (cần kiểm chứng riêng) |

---

## 3. Phân tích chi tiết từng CLI

### 3.1. Claude Code CLI (`claude`)

- **Phiên bản & Vị trí:** `2.1.319`, cài qua npm global tại `%APPDATA%\npm\claude.cmd`.
- **Cơ chế gọi Non-Interactive:**
  - Cờ kích hoạt headless: `-p` hoặc `--print`.
  - Định dạng luồng: `--output-format stream-json`.
  - **Chính sách quyền:** Tuyệt đối KHÔNG khuyến nghị `--dangerously-skip-permissions`. Quyền thực thi công cụ trong headless phải được cấu hình qua danh sách công cụ cụ thể (`--tools` hoặc `--allowedTools`) và phải được kiểm chứng trong T4/T8.
  - Lệnh mẫu cơ bản:
    ```bash
    claude -p "<prompt>" --output-format stream-json
    ```
- **Kiểm tra đăng nhập:** Lệnh `claude auth status --json` là probe đo thật (exit code 1, `{"loggedIn": false, "authMethod": "none"}`). Do tài khoản chưa đăng nhập, danh mục model khả dụng và model mặc định chưa thể đo đạc qua zero-quota; các adapter T4 phải xử lý fail-closed khi gặp trạng thái chưa login này.
- **Khôi phục phiên & Luồng sự kiện:** Hỗ trợ `--resume <session-id>` được suy luận từ help text; định dạng sự kiện và cấu trúc JSONL thực tế cần xác minh trong live turn.
- **Nạp Skill & Rule:**
  - Quy tắc: `CLAUDE.md` trong thư mục làm việc.
  - Skill: `.claude/skills/` và plugin.
  - Bổ sung chỉ thị: `--append-system-prompt "<chỉ thị>"` hoặc `--append-system-prompt-file <path>`.

---

### 3.2. OpenAI Codex CLI (`codex`)

- **Phiên bản & Vị trí:** `0.167.0`, cài qua npm global tại `%APPDATA%\npm\codex.cmd`.
- **Cơ chế gọi Non-Interactive:**
  - Lệnh con: `exec`.
  - Xuất sự kiện: `--json` (in các dòng JSONL ra stdout, suy luận spec chưa đo live).
  - Ghi nhận thông điệp cuối: `-o <đường_dẫn_file>`.
  - Truyền prompt an toàn nhất qua stdin bằng đối số `-`.
  - Thư mục làm việc: `-C <worktree_dir>`.
  - **Chế độ Sandbox:** Chỉ cho phép `read-only` và `workspace-write`. Chế độ `danger-full-access` bị cấm hoàn toàn trong AI Office Clone. Lưu ý rằng `workspace-write` trên Windows chỉ cô lập đường dẫn ghi file, không tạo nên hộp cát bảo mật toàn diện về bộ nhớ tiến trình hay truy cập mạng.
  - Lệnh mẫu chuẩn:
    ```bash
    codex exec --json -o final.txt -s workspace-write -C "D:\Claude-storage-worktrees\codex-ai-office-clone-T0" -
    ```
- **Kiểm tra đăng nhập & Quota:**
  - `codex login status` là probe đo thật (exit code 0, `Logged in using ChatGPT`).
  - `codex app-server` RPC `account/rateLimits/read` là probe đo thật với 0 token (gói Plus, cửa sổ ngắn đã dùng 7%, cửa sổ dài đã dùng 47%).
  - Các model đề xuất trong plan §5.4 (`gpt-6-luna`, `gpt-6.1-sol`) chưa được đo bằng live smoke; adapter T4 không được coi chúng là fact đã xác minh.
- **Khôi phục phiên:** Hỗ trợ `codex exec resume <thread_id> -`. Cờ suy nghĩ `-c model_reasoning_effort=...` phải đặt sau `resume`.
- **Nạp Skill & Rule:** Tự động đọc `AGENTS.md` tại thư mục làm việc; quét skill tại `.agents/skills`.

---

### 3.3. Google Antigravity CLI (`agy`)

- **Phiên bản & Vị trí:** `1.5.9`, nhị phân thực thi native độc lập tại `C:\Users\yukit\.gemini\bin\agy.exe`.
- **Cơ chế gọi Non-Interactive:**
  - Headless print mode: Cần truyền tham số dạng `--print=<prompt>` (viết liền dấu `=`), tránh dạng `["--print", prompt]` vì nếu prompt bắt đầu bằng cờ `-`, agy sẽ chặn và in help.
  - Định dạng luồng: `--output-format stream-json` (suy luận spec, chưa đo live).
  - Ghim thư mục làm việc: `--add-dir <absolute_path>` (bắt buộc đường dẫn tuyệt đối).
  - Ghi log theo dõi: `--log-file <path_to_log>`.
  - **Chính sách Sandbox & Quyền:** Cờ `--sandbox` áp dụng các hạn chế terminal. Không coi việc kết hợp `--sandbox` với `--dangerously-skip-permissions` là an toàn; tính chất overlay và ranh giới quyền của `agy` trên Windows cần được kiểm chứng runtime độc lập.
  - Lệnh mẫu chuẩn:
    ```bash
    C:\Users\yukit\.gemini\bin\agy.exe --add-dir "D:\Claude-storage-worktrees\codex-ai-office-clone-T0" --model gemini-3.8-flash-high --effort high --output-format stream-json --log-file agy.log --print="<brief_content>"
    ```
- **Kiểm tra đăng nhập & Model:**
  - Lệnh `agy models` là probe đo thật (exit code 0), xác nhận kết nối và trả về 6 model khả dụng, trong đó có `gemini-3.8-flash-high`. Tuy nhiên, việc sinh nội dung thực tế bằng model này chưa qua live smoke.
  - Tránh tuyệt đối `agy -p /usage`.
- **Khôi phục phiên:** `--conversation <id>` hoặc cờ `--continue` (`-c`).
- **Nạp Skill & Rule:** `AGENTS.md` và `.agents/skills`.

---

## 4. Phân tích Ranh giới Cô lập (Isolation & Sandbox Boundary)

> [!CAUTION]
> **Kết luận kiến trúc bắt buộc:** Worktree riêng và biến môi trường sạch **HOÀN TOÀN KHÔNG ĐỦ** để tạo nên một sandbox an toàn cho code không tin cậy.

### 4.1. Bản chất phân định
1. **Worktree chỉ là ranh giới quản lý Git:** Git worktree tách biệt trạng thái file checkout giữa các branch khác nhau nhằm ngăn chặn xung đột ghi đè code khi làm việc song song. Nó không có bất kỳ cơ chế nào ngăn tiến trình đọc ra ngoài cây thư mục của nó hoặc tác động lên các file/dịch vụ khác trên hệ thống.
2. **Kế thừa Credential từ Host:** Cả 3 CLI đều được thiết kế như công cụ trợ lý chạy trực tiếp trên máy người dùng:
   - `claude` kế thừa cấu hình từ `%USERPROFILE%\.claude` và DPAPI Windows Credential Manager.
   - `codex` kế thừa token ChatGPT từ `%USERPROFILE%\.codex`.
   - `agy` sử dụng OAuth token từ keyring của hệ điều hành và `%USERPROFILE%\.gemini`.
   Nếu cố tình tạo một môi trường cô lập hoàn toàn không cho đọc profile/keyring, cả 3 CLI sẽ lập tức báo lỗi mất xác thực.

### 4.2. Khung quy tắc cô lập cho AI Office Clone
Do việc chạy các CLI diễn ra trực tiếp trên máy host Windows của người dùng (không qua hypervisor hay container đã cô lập hạt nhân), hệ thống phải áp dụng các phòng tuyến kiểm soát chặt chẽ ở cấp độ Backend Orchestrator:
- **Nguyên tắc 1 (Zero Host Secrets in Process Env):** Khi spawn subprocess, chỉ truyền danh sách biến môi trường tối thiểu. Tuyệt đối không truyền `DATABASE_URL`, mật khẩu Postgres, khóa bí mật Telegram hay token dịch vụ của app vào CLI.
- **Nguyên tắc 2 (Backend Authority):** CLI không có quyền tự chuyển trạng thái SDLC, không có quyền tự kích hoạt deploy và không thể tự ý đẩy nhánh lên remote. Mọi bước chuyển đều phải do Orchestrator xác thực thông qua database transaction và chữ ký duyệt (approval digest).
- **Nguyên tắc 3 (Cắt cây tiến trình triệt để trên Windows):** Sử dụng lệnh `taskkill /pid <PID> /t /f` để đảm bảo khi hết thời gian chạy hoặc khi bấm Hủy/Dừng, toàn bộ các tiến trình con do CLI sinh ra đều bị hủy triệt để.
- **Nguyên tắc 4 (Kiểm tra kết quả khách quan):** Không bao giờ tin báo cáo tự khai của CLI. Mọi cổng nghiệm thu phải do backend tự thực thi lệnh test độc lập (`npx vitest run ...`) trên worktree và phân tích exit code thực tế.
- **Nguyên tắc 5 (Loại bỏ Permission Bypass):** Không sử dụng các cờ bypass quyền toàn cục trong các pipeline tự động. Các capability chưa qua kiểm chứng phải tuân thủ chính sách fail-closed.

---

## 5. Danh mục Fixture đã tạo và Phân loại Provenance

Toàn bộ các fixture chuẩn hóa phục vụ cho các adapter ở các task kế tiếp nằm tại:
`personal-workspace/app/src/modules/ai-office-clone/adapters/fixtures/`

| File Fixture | Mục đích | Phân loại Provenance |
|---|---|---|
| `claude-capabilities.json` | Năng lực, cờ và hợp đồng gọi của Claude Code | Version & Auth: `real_capture_no_quota`; Model/Stream/Exit codes: `spec_derived_unverified` |
| `codex-capabilities.json` | Năng lực, quota RPC và hợp đồng gọi của Codex | Version, Login & RateLimits RPC: `real_capture_no_quota`; Models/Stream: `spec_derived_unverified` |
| `agy-capabilities.json` | Năng lực, danh mục model và hợp đồng gọi của Antigravity | Version, Auth & Models: `real_capture_no_quota`; Stream/Resume: `spec_derived_unverified` |
| `stream-events-sample.json` | Mẫu sự kiện streaming chuẩn hóa ánh xạ 3 CLI sang event nội bộ | `simulated_spec_derived` (chưa đo live) |
| `error-scenarios.json` | Đặc tả 5 kịch bản lỗi và hành động xử lý của orchestrator | Auth probe: `real_capture_no_quota`; Runtime errors: `spec_derived_unverified` |
| `isolation-boundary-spec.json` | Đặc tả ranh giới sandbox và bảo vệ credential | `architectural_spike_and_audit` |

---

## 6. Phần chưa xác minh và Điều kiện mở Smoke Test

Theo đúng quy định nghiêm ngặt tại `plan.md` và `T0.brief.md`, các nội dung sau **chưa được chạy thực tế để bảo vệ quota**:
1. **Chạy thử Prompt có tốn Token (Live Smoke Test):** Chưa thực hiện bắn prompt "trả về OK" qua live LLM API trên cả 3 CLI.
2. **Cơ chế Stream và Resume thực tế:** Định dạng chunk thực tế của stream-json và việc trích xuất session/thread id trong quá trình chạy chưa được đo live.
3. **Điều kiện để kích hoạt Smoke Test:**
   - Phải có phê duyệt rõ ràng từ người dùng.
   - Phải chạy trong một worktree cô lập tạm thời, không chứa secret.
   - Thiết lập thời gian chờ tối đa 60 giây.
   - Ghi nhận chi phí token thực tế trước và sau khi chạy.
   - Khi chưa đủ điều kiện, toàn bộ adapter ở M1 sẽ sử dụng chế độ giả lập (`fake adapter`) để bảo đảm hệ thống vận hành hoàn chỉnh mà không tốn chi phí.
