# Plan: tách menu Vận hành khỏi AI Office (mức 3)

Trạng thái: đã duyệt 2026-11-22 (mức 3), đang triển khai.

## Mục tiêu

AI Office đang chứa cả phần làm việc (SDLC) lẫn phần giám sát cả hệ thống. Tách thành:

- **AI Office**: Overview, Work, Releases, Audit, Settings (Settings chia hai nhóm: Agents và Kết nối).
- **Vận hành** (menu lớn mới, chỉ admin, `/operations`): Services và Jobs.
- **Resources > Crawling data**: nhận trang Batches (màn hình theo dõi batch crawl).

## Cây menu sau khi tách

```
Sidebar
├─ Home, Roadmap, Tasks
├─ AI Office            /ai-office
│   ├─ Overview
│   ├─ Work
│   ├─ Releases
│   ├─ Audit
│   └─ Settings
│       ├─ Agents       roles, clis, skills, rules, workflows
│       └─ Kết nối      projects, telegram
├─ Vận hành (mới)       /operations
│   ├─ Services         = Runtime + số job đang chạy mỗi worker
│   └─ Jobs             Running, Queue, History (batch crawl: lọc Source = Crawl)
├─ YouTube
├─ Resources
│   ├─ Prompts
│   └─ Crawling data
│       └─ Batches      /resources/crawling-data/batches (chuyển từ AI Office)
└─ Settings, Users, Knowledge graph
```

## Đường dẫn

| Cũ | Mới | Cách làm |
|---|---|---|
| `/ai-office/runtime` | `/operations/services` | chuyển trang, giữ chuyển hướng |
| `/ai-office/jobs` | `/operations/jobs` | chuyển trang, giữ chuyển hướng; `?view=workers` về Services |
| `/ai-office/batches` | `/resources/crawling-data/batches` | chuyển trang, giữ chuyển hướng |
| `/operations` | `/operations/services` | trang chuyển hướng |

API giữ nguyên (`/api/ai-office/runtime/**`, `/api/ai-office/jobs/**`) để không đổi hợp đồng và không phải sửa ops agent. Chỉ trang và menu đổi.

## Quyết định thiết kế

1. Menu `operations` nằm sau `ai-office` trong `navItems`, icon `Activity`, thuộc `ADMIN_ROUTES` (chỉ admin, không bật theo người dùng).
2. Chuyển hướng khai báo trong `src/lib/legacy-redirects.ts` (mảng thuần, có test) và nạp vào `next.config.ts`; không dùng chuyển hướng vĩnh viễn (`permanent: false`).
3. **Services** = bảng Runtime hiện có, thêm cột "Job đang chạy" và "Job xong gần nhất" lấy từ `/api/ai-office/jobs/workers`. Khung nhìn Workers của Jobs bỏ (trùng), thẻ "Workers down" trên Jobs thành link sang Services.
4. Batches chuyển nguyên màn hình theo dõi (`CrawlMonitoringSection`) sang `/resources/crawling-data/batches`, dùng quyền đọc Prompts như các trang Resources khác; trang Crawling data có nút dẫn tới.
5. Settings của AI Office vẫn nằm ở `/ai-office/settings/<tab>`; chỉ nhóm lại hai hàng tab có nhãn nhóm. Trang đích mặc định của Settings giữ `projects`.
6. Khóa từ điển cũ (`aiOffice.nav.runtime/jobs/batches`) giữ lại nếu còn trang dùng; không dọn hàng loạt.

## Task (tuần tự, cùng một nhóm file i18n)

| ID | Việc |
|---|---|
| T1 | Nền: mục `operations` trong `navItems`, `ADMIN_ROUTES`, từ điển, layout + thanh tab Vận hành, trang `/operations`, chuyển hướng cũ |
| T2 | Chuyển Runtime sang `/operations/services` và thêm cột job |
| T3 | Chuyển Jobs sang `/operations/jobs`, bỏ khung nhìn Workers |
| T4 | Chuyển Batches sang `/resources/crawling-data/batches` |
| T5 | Dọn thanh tab AI Office (bỏ 3 tab), nhóm Settings thành Agents và Kết nối |
| T6 | Tài liệu và mục lục |
| O1 | Orchestrator: kiểm chuyển hướng bằng curl, xem trên trình duyệt, gate đầy đủ, Graphify |

## Rủi ro

- Link đã lưu tới đường dẫn cũ: giữ chuyển hướng ít nhất một thời gian.
- Phân quyền: `operations` phải chỉ admin truy cập cả ở sidebar, layout và trang; test phải khóa điều này.
- Dev server giữ bản menu cũ gây lỗi hydration: `docker compose restart web` sau khi nhận code.
- `runbook.md` đang có thay đổi chưa commit của người dùng: task không sửa file này, chỉ liệt kê chỗ còn nhắc đường dẫn cũ.
