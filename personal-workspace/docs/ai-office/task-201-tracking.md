# TASK-201 (P2) tracking

Nhật ký lỗi pipeline AI Office gặp khi chạy TASK-201 và cách đã sửa. Cột "Đã sửa" ghi file.

| # | Lúc (local) | Stage | Triệu chứng | Nguyên nhân | Đã sửa |
|---|---|---|---|---|---|
| 1 | 2026-11-28 13:08 | verification | `ENOENT … TASK-201/mekong-contractors/mekong-contractors/app` | `verificationScripts.appDir` ghi từ gốc repo, pipeline ghép thêm thư mục project | `task-execution.ts` thêm `projectRelativeAppDir`, dùng ở `pipeline.ts` cho verification và browserQa |
| 2 | 2026-11-28 14:23 | implementation (fix rerun) | "the fix run changed nothing in the worktree" dù agy đã sửa file | Fingerprint dùng `git diff HEAD`, không thấy nội dung file chưa track (mọi file P2 là mới) | `pipeline.ts` `worktreeFingerprint` băm thêm file chưa track |
| 3 | 2026-11-28 14:49 | implementation (rework, attempt 3) | `Agent heartbeat timed out (reaped by supervisor)` sau 15 phút | agy viết test stream vô hạn (`tests/db/p02-login-rate-limit.test.ts`) trong khi route `[...all]/route.ts` còn đọc cả body bằng `request.clone().text()` trước khi kiểm 16 KB. Test ngốn RAM (cgroup peak 54 GB, swap 7.5 GB), mất kết nối DB; pg-boss phát `error` không có listener nên worker sập (exit 1, 14:48), heartbeat của agy mất theo | `src/server/job-queue/client.ts`: thêm `boss.on("error")` ghi log, không sập; `ops/systemd/personal-workspace-ai-office.service`: `MemoryMax=20G`, `MemorySwapMax=2G`, `OOMPolicy=continue` (cài lại bằng `tools/install-ai-office-service.sh`). Lỗi code của agy (`clone().text()`) để agy tự sửa ở lần rework sau, do giờ test chết nhanh thay vì treo máy |
| 4 | 2026-11-28 16:48 | git (attempt 6, sau final-review approve) | `git: Changes outside project folder: node_modules/.vite/vitest/..., node_modules/.vitest-cache/...`; task bị đẩy về implementation dù agy không thể sửa | Bước `git` lần đầu chạy thật. Thư mục gốc worktree có `node_modules/` (cache vitest do lệnh test chạy từ gốc repo) chưa được ignore, `commitTaskBranch` coi là thay đổi ngoài thư mục project | `git-policy.ts`: bỏ qua `node_modules/`, `.vite/`, `.vitest-cache/` ở gốc repo khi kiểm phạm vi; thêm test trong `git-policy.test.ts` |

## Các lần retry

- Attempt 1 (13:08): FAILED ở verification, lỗi #1.
- Attempt 2 (14:14): FAILED sau lần rework, lỗi #2.
- Attempt 3 (14:28): verification, security, final-review chạy qua; final-review yêu cầu sửa; rework bị lỗi #3 lúc 14:49 (FAILED).
- Attempt 4 (14:51): lỗi #3 không lặp lại, agy sửa trong 4-6 phút mỗi vòng. 4 vòng final-review của TASK-201 (6, 4, 3, 3 finding; 11/16 là security) rồi FAILED lúc 15:20 vì "final review still requests changes after 2 fix cycle". Còn lại 1 finding developer (secret/URL auth staging) và 1 finding `Owner: human` (thiếu bằng chứng TASK-102 COMPLETED trước Start và log db:generate).
- Attempt 5 (15:20): resume ở final-review. Vòng sửa 1 xử lý 2 finding; review sau đó đòi `requireCustomer` mặc định `true`, ngược với vòng 15:12 (đã sửa thành `false`). Vòng sửa 2 xong, review 15:40 lại bắt 3 finding security mới. FAILED lúc 15:40 vì "final review still requests changes after 2 fix cycle".
- Dừng retry theo yêu cầu: chỉ ghi vấn đề, không sửa thêm.

## Vấn đề của quy trình, chưa sửa

Tổng cộng 6 lần final-review trên 3 attempt. Số finding: 6, 4, 3, 3, 2, 3. Gần như toàn bộ là loại security, nằm ở `route.ts`, `auth.ts`, `rate-limit.ts`, `guards.ts`.

| # | Vấn đề | Bằng chứng | Hướng xử lý đề xuất (chưa làm) |
|---|---|---|---|
| A | Review không hội tụ: mỗi vòng reviewer là agent mới, review lại toàn bộ và đẻ finding mới ở chỗ chưa từng nêu | Vòng 15:12 nêu `update-user` dùng cookie cache, `autoSignInAfterVerification`; vòng 15:40 nêu `/list-sessions` dùng cookie cache, đếm rate-limit dùng chung, `name` chèn vào email. Cả hai đều là lớp lỗi "cookie cache" và "đầu vào không tin cậy" nhưng nêu từng điểm một | Bật `AI_OFFICE_SELECTIVE_RERUN=on` để review vòng 2 trở đi là delta (đã có code ở T3). Hiện mode là `shadow` nên vẫn full review mỗi vòng |
| B | Reviewer tự mâu thuẫn giữa các vòng | `requireCustomer` mặc định: 15:12 đòi `false` (docs dòng 23 chỉ bắt xác minh ở bước xác thực công trình), 15:33 đòi `true` | Cho reviewer đọc finding và quyết định của vòng trước; hoặc người chốt quyết định thiết kế |
| C | Không phân mức độ finding | Hardening và việc của task sau (plugin admin thuộc P02-B) nằm cùng "Must fix" nên kích hoạt rework | Tách "Must fix" và "Follow-up" trong prompt final-review, chỉ Must fix mới cho `Verdict: changes` |
| D | Agy chỉ sửa đúng chỗ được nêu, không sửa cả lớp lỗi | Giới hạn body: sửa JSON xong, vòng sau lại bắt form-urlencoded; sửa IP xong, vòng sau bắt dev login hỏng | Thêm vào prompt rework: tìm và sửa mọi chỗ cùng lớp lỗi trong phạm vi file |
| E | Task P2 quá rộng cho một task | Một task gồm Better Auth, phân quyền, email, rate-limit, username, migration (13 nhóm file) | Chia task trong plan |
| F | Finding `Owner: human` về bằng chứng TASK-102 COMPLETED lặp lại dù DB ghi COMPLETED | Attempt 4 và 5 đều có | Cung cấp bằng chứng này cho reviewer qua context, hoặc cho phép bỏ qua nếu trạng thái COMPLETED trong DB |
| G | Ngân sách vòng sửa cố định (3 vòng sửa, 2 vòng review) khiến task FAILED dù còn finding nhỏ | Attempt 4 và 5 FAILED vì "after 2 fix cycle" | Quyết định nên "approve có điều kiện" khi chỉ còn Follow-up |

## Bản sửa đã áp dụng khi chạy (chưa commit)

- `task-execution.ts`, `pipeline.ts`: `projectRelativeAppDir` (lỗi #1) và fingerprint hash cả file chưa track (lỗi #2).
- `src/server/job-queue/client.ts`: listener `error` cho pg-boss (lỗi #3).
- `ops/systemd/personal-workspace-ai-office.service`: `MemoryMax=20G`, `MemorySwapMax=2G`, `OOMPolicy=continue`.
- `scripts/ai-office/retry-task.ts` + lệnh `npm run ai-office:retry-task`.

## Đã áp dụng cho vấn đề quy trình (agy làm, orchestrator đã kiểm 2026-11-28)

| Vấn đề | Đã làm | Ở đâu |
|---|---|---|
| A (không hội tụ) | Bật `AI_OFFICE_SELECTIVE_RERUN=on`: từ vòng 2 review là delta | `ops/systemd/personal-workspace-ai-office.service`, đã cài lại và restart worker |
| B, F (đảo quyết định, thiếu bằng chứng) | Chốt quyết định `requireCustomer` mặc định `false` vào acceptance P02-A | `mekong-contractors/ai-office-plans/p02-accounts-admin/acceptance.md` |
| C, G (không phân mức độ, hết ngân sách) | Prompt final-review tách `## Must fix` / `## Follow-up`; chỉ Must fix mới `Verdict: changes` | `pipeline.ts` |
| D (chỉ sửa đúng dòng) | Prompt rework yêu cầu sửa cả lớp lỗi, cấm test chạy vô hạn | `pipeline.ts` |
| E (task quá rộng) | Chưa làm (cần chia task trong plan) | |

Gate: vitest 72 file, 786 test pass, 1 skip; typecheck pass. Chưa chạy lại TASK-201 và chưa commit.
- Attempt 6 (16:39): prompt Must fix/Follow-up và delta review đã hoạt động: final-review đầu còn 1 Must fix (841k token input), review lần 2 chỉ 258k token input và cho qua; fail ở bước git (lỗi #4).
- Attempt 7 (16:52): final-review đầu 1 Must fix (đăng ký lộ email đã có tài khoản), agy sửa, review delta 613k token input cho qua. Bước git qua (lỗi #4 đã hết), **TASK-201 COMPLETED 17:05**, tích hợp `mekong-contractors` (sha 3469276) và pipeline tự push nhánh đó lên origin (`pushed: true`).
- Tổng: 7 attempt, 4 lỗi pipeline (#1 đến #4), 9 lần final-review.

## Sau khi COMPLETED: chạy container Docker (17:08 đến nay)

- Deploy tự động của pipeline tạo container `mekong-contractors-app` (cổng 3200, sha 3469276, project compose `mekong-contractors-app`, compose và `.env` nằm trong worktree tích hợp, không phải repo chính).
- Container thiếu `BETTER_AUTH_SECRET` và `BETTER_AUTH_URL` nên `/api/auth/get-session` trả 500 ("BETTER_AUTH_SECRET is required..."). Đã thêm hai biến vào `.env` của worktree tích hợp (người dùng tự làm) và tạo lại container.
- Sau đó lỗi mới: `BETTER_AUTH_URL must use https in production`. Container chạy `next start` (production) nên auth từ chối `http://localhost:3200`. Đây là hệ quả của finding "cấu hình auth" mà agy đã sửa; chưa có cách chạy đăng nhập qua http local. Cần quyết định: cho phép http với loopback (localhost, 127.0.0.1) hoặc đặt HTTPS (Caddy) phía trước. Sửa app Mekong phải qua task AI Office, chưa làm.
