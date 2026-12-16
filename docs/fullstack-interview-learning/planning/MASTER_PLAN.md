# Full Stack Interview Learning: Implementation Plan

**Goal:** Website HTML offline 60 bài, 11 phần, bao phủ mọi skill trong CV để ôn phỏng vấn Middle Full Stack.

**Architecture:** Nội dung viết bằng Markdown có cấu trúc (`src/content`), metadata ở một nguồn duy nhất (`src/curriculum.json`, `src/skills.json`). `src/check.mjs` kiểm cấu trúc, cú pháp và chạy thật code; `src/build.mjs` sinh HTML tĩnh và data. Trang đã build không cần Node hay server.

**Spec:** `planning/SPEC.md`. Chuẩn nội dung: `planning/CONTENT_STANDARD.md`. Hợp đồng UI: `planning/UI_CONTRACT.md`.

## Ràng buộc chung

- Không backend, database, npm install, dev server, CDN, API ngoài. Mở bằng `file://`.
- Không ghi đè CV và `docs/cv-learning/`.
- Không bịa kinh nghiệm, số liệu, trách nhiệm, công nghệ. Không đưa số điện thoại, email vào site.
- 8-15 Q&A, 3-5 case, 5-10 câu English mỗi bài; code chạy được.

## Khác với cây thư mục trong spec

- Thêm `src/` (nội dung nguồn và bộ build): một nguồn curriculum thống nhất, sửa nội dung không phải sửa HTML.
- `assets/data/*` là `.js` gán vào `window`, vì trình duyệt chặn `fetch` JSON ở `file://`.

## Phân vai

| Vai | Ai làm | Dự phòng khi hết quota |
|---|---|---|
| Plan, audit, chuẩn, giao việc, review, QA cuối | Claude (Opus 5.5) | |
| Nội dung 60 bài và 2 trang tổng hợp | Codex `gpt-6.2-sol`, effort high | subagent Opus 5.5 |
| Build, CSS, JS, simulator | agy `gemini-4-hydrogen-high` | subagent Sonnet 5.5 |

## Thứ tự và phụ thuộc

1. Audit, curriculum, parser, checker, chuẩn (Claude).
2. Song song: U1 build + khung trang; U2, U3 simulator (cùng API trong UI_CONTRACT); C0 bài mẫu 1.1 và 1.2.
3. Review bài mẫu, chỉnh chuẩn. Sau đó các batch nội dung chạy song song, mỗi batch một nhóm file riêng.
4. Mỗi batch: checker, đọc lại kỹ thuật, trả lỗi cho người viết sửa, cập nhật `PROGRESS.md`.
5. Trang `quick-review`, `project-interview`; build đầy đủ; Playwright QA; sửa; báo cáo; ZIP.

## Review focus (dễ hỏng mà checker không bắt)

1. Mở bằng `file://` với LocalStorage bị chặn: trang vẫn dùng được, có thông báo.
2. Import JSON hỏng hoặc id lạ: báo lỗi, giữ nguyên tiến độ.
3. Tìm kiếm tiếng Việt không dấu và ký tự đặc biệt (`<script>`, `C++`): không lỗi, không chèn HTML.
4. Link từ search tới câu hỏi trong `<details>` đang đóng: tự mở và cuộn đúng chỗ dưới header.
5. Mobile 375px: bảng 4-7 cột và code dài không làm trang cuộn ngang.
