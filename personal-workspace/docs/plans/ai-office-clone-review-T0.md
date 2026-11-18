# Codex review lần 2 — T0 AI Office Clone

- Ngày: 2026-11-15
- Branch/worktree: `codex/ai-office-clone-T0` / `D:/Claude-storage-worktrees/codex-ai-office-clone-T0`
- Kết quả: **đạt findings đã yêu cầu; chấp nhận review nội dung. Cần tích hợp worktree theo quy trình trước khi chuyển done.**

## Findings cũ

- Claude recommended argv không bật permission bypass; có warning rằng bypass không được dùng và cần whitelist.
- Codex `allowedSandboxModes` chỉ còn `read-only` và `workspace-write`; `danger-full-access` bị loại trừ, kèm giới hạn Windows.
- Agy không còn khẳng định sandbox+bypass là an toàn; runtime sandbox Windows cần xác minh.
- Claude model catalog/default chưa probe; Codex model catalog spec-proposed/unverified; stream, resume, exit code gắn `spec_derived_unverified`.
- Spike/report ghi live smoke chưa chạy, worktree không phải OS sandbox, adapter cần fail-closed.

## Kiểm tra

- JSON: cả 6 fixture parse được.
- Allowlist: chỉ report T0, spike doc và sáu fixture (8 file), đúng brief.
- Codex sandbox modes và model provenance đã được kiểm tra trực tiếp.
- `git diff --check` mã 0. Lưu ý file đang untracked nên lệnh này không kiểm nội dung untracked; JSON parsing là kiểm cú pháp thực.
- Không chạy npm gates vì chỉ thay docs/fixture; không chạy live smoke, đúng brief.

## Điều kiện tích hợp

Các artifact vẫn untracked trên branch base `06116e9`; không có commit nên không thể xác minh Git diff so với commit cha theo cách thông thường. Không commit/push hoặc thay đổi ACL. Khi tích hợp, stage đúng 8 file allowlist, inspect cached diff rồi commit T0 riêng; không đưa report/review doc vào commit sản phẩm nếu convention muốn giữ chúng chỉ trong job folder. Sau khi integration xác nhận sạch, cập nhật T0 thành done và dùng capability chỉ ở trạng thái verified/spec-derived tương ứng.