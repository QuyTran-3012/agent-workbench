# Ôn phỏng vấn Middle Full Stack

Trang HTML offline, tiếng Việt: 60 bài trong 11 phần, câu hỏi phỏng vấn, production case, simulator, câu trả lời tiếng Anh và phần ánh xạ CV.

## Cách dùng

Mở `index.html` bằng Chrome hoặc Edge. Không cần server, mạng hay cài đặt.

| Trang | Dùng để |
|---|---|
| `index.html` | Mục lục và tiến độ |
| `quick-review.html` | Lộ trình 30 phút, 2, 4, 8 giờ và giới thiệu bản thân |
| `project-interview.html` | Kể lại sáu dự án theo STAR |
| `agent-skills.html` | 70 skill agent trong repo và plugin Claude Code, mỗi cái để làm gì |
| `interview-questions.html` | Ngân hàng câu hỏi, lọc theo phần và mức ưu tiên |
| `production-cases.html` | Ngân hàng tình huống |
| `cv-skill-mapping.html` | Skill trong CV ứng với bài nào |

Tìm kiếm: `Ctrl+K` hoặc `/`. Tiến độ lưu trong trình duyệt (`localStorage`), đổi máy thì dùng nút Export và Import.

Production case là tình huống minh họa để luyện, không phải sự cố thật của dự án. Chỗ ghi `[điền chi tiết thực tế]` là CV không có, bạn tự điền.

## Sửa nội dung

Nội dung nằm ở `src/content/<phần>/<bài>.md`, hai trang phụ ở `src/pages/`. Sửa xong chạy lại (cần Node, không cần `npm install`):

```bash
node src/check.mjs 1.2        # cấu trúc bài và chạy thử code; bỏ tham số để kiểm cả 60 bài
node src/build.mjs            # sinh lại HTML
py -3.11 src/qa.py            # kiểm thử trên trình duyệt (cần Playwright Python và Chrome)
```

Chuẩn viết bài ở `planning/CONTENT_STANDARD.md`, báo cáo ở `reports/`.

## Giới hạn

- Sơ đồ nhiều nút và cạnh khá khó đọc.
- Code framework (React, Vue, Angular, NestJS, Playwright) phần lớn chỉ được đọc rà, không chạy thật.
