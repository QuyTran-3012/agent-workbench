# Ôn nhanh trước phỏng vấn

Chọn lộ trình theo thời gian còn lại. Luôn làm P0 trước. Đọc to câu trả lời, đừng chỉ đọc bằng mắt.

## Lộ trình 30 phút

| Phút | Việc làm |
|---|---|
| 0–5 | Đọc to phần giới thiệu bản thân bên dưới, hai lần. |
| 5–15 | Chọn một dự án gần nhất (Smart Hub), kể theo STAR trong trang Phỏng vấn dự án. |
| 15–25 | Mở khối Ôn nhanh của các bài 1.3, 2.2, 2.6, 4.4, 5.2, 8.1. |
| 25–30 | Xem mục "Dữ kiện cần bổ sung" và chốt câu trả lời cho từng dòng. |

## Lộ trình 2 giờ

1. 15 phút: giới thiệu bản thân và ba dự án gần nhất (Smart Hub, PIM, Smart Exchange).
2. 45 phút: Ôn nhanh bài P0 của frontend: 1.1–1.3, 1.6, 2.1, 2.2, 2.5–2.7, 6.1.
3. 40 phút: Ôn nhanh bài P0 của backend: 4.3–4.5, 5.2–5.4, 8.1, 8.2.
4. 20 phút: tự trả lời năm Production Case ở trang Cases, che đáp án trước khi xem.

## Lộ trình 4 giờ

1. Làm hết lộ trình 2 giờ.
2. 45 phút: với mỗi bài P0, trả lời miệng ba câu hỏi ở trang Câu hỏi, rồi so đáp án.
3. 30 phút: 9.2, 10.2 và phần AI trong CV (agent rules, human approval gate, cách review diff).
4. 45 phút: tập System Design ở bài 11.6 và kể lại hai dự án 11.1, 11.3 không nhìn ghi chú.

## Lộ trình 8 giờ

1. Buổi 1 (2 giờ): JavaScript, TypeScript, React, Next.js. Chạy lại code ví dụ và đoán kết quả trước khi bấm.
2. Buổi 2 (2 giờ): NestJS, REST, PostgreSQL, Elasticsearch, bảo mật.
3. Buổi 3 (2 giờ): Vue, Angular, performance, testing, Docker, CI/CD.
4. Buổi 4 (2 giờ): phỏng vấn thử trọn vẹn: giới thiệu, hai dự án, một bài system design, câu hỏi hành vi. Ghi âm và nghe lại.

## Giới thiệu bản thân (tiếng Anh, khoảng một phút)

> I'm a software engineer with about six years of experience building B2B web applications, mostly for Japanese clients. I started with Angular, moved to Vue, and now work with React and Next.js. Over time I also took on backend work with NestJS.
>
> Recently I worked on Smart Hub, an AI platform for interior design, where I set up the Next.js monorepo and built image-based product search from the UI to the API. I've also been on Smart Exchange, a foreign exchange risk management product, where I develop the Vue 3 frontend and review code.
>
> For about a year I've used coding agents in my daily work. I define the rules and approval steps, delegate the coding, and review every diff.

Bản tiếng Việt để hiểu ý: khoảng sáu năm làm web B2B, chủ yếu khách Nhật; đi từ Angular sang Vue rồi React/Next.js, nhận thêm backend NestJS; gần đây làm Smart Hub và Smart Exchange; khoảng một năm làm việc với coding agent và tự review mọi thay đổi.

## Từ khóa nên nói được

- **Frontend:** reconciliation, stale closure, hydration mismatch, Server Components, code splitting, layered architecture.
- **Backend:** dependency injection, request lifecycle, idempotency, N+1, EXPLAIN ANALYZE, isolation level, deadlock.
- **Search:** inverted index, mapping, analyzer, reindex, alias.
- **Bảo mật:** session so với JWT, HttpOnly, CSRF, OAuth 2.0, OpenID Connect, TOTP, RBAC.
- **Quy trình:** auto-waiting, flaky test, verification checks, human approval gate, story point.

## Câu hỏi dự án hay gặp

1. Phần nào trong dự án là do chính bạn làm?
2. Quyết định kỹ thuật khó nhất là gì, bạn đã bỏ phương án nào?
3. Lỗi production đáng nhớ nhất, bạn tìm ra nguyên nhân bằng cách nào?
4. Nếu làm lại từ đầu, bạn đổi điều gì?
5. Bạn kiểm tra code do agent viết ra sao?

## Dữ kiện cá nhân cần bổ sung

CV không ghi những điều sau. Điền trước khi đi phỏng vấn, và nếu không nhớ thì nói là không nhớ, đừng đoán số.

- Một số liệu thật cho mỗi dự án (thời gian phản hồi, số người dùng, khối lượng dữ liệu): `[điền chi tiết thực tế]`
- Một sự cố thật bạn đã xử lý: triệu chứng, nguyên nhân, cách sửa: `[điền chi tiết thực tế]`
- Vai trò và quy mô team ở DNA Explorer, Attainia, Kardsys: `[điền chi tiết thực tế]`
- CI provider, cloud và cách deploy đã dùng: `[điền chi tiết thực tế]`
- Một lần bất đồng khi review và cách giải quyết: `[điền chi tiết thực tế]`
- Lý do muốn chuyển việc và điều tìm kiếm ở công ty mới: `[điền chi tiết thực tế]`
