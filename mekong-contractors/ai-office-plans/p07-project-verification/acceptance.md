# Nghiệm thu P07 · Xác thực email một khách mỗi bài

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P07-A · Xác thực email một khách mỗi bài

Kết quả §3: Một verifier/email mỗi bài đã xong; email verified match, token một lần 14 ngày/resend void, đổi email trước lần xác thực đầu hoặc sau decline/withdraw; unique postId trong transaction. Decline/withdraw cho thay email trên cùng record; edit sau verified vẫn reverify cùng khách; public username; provider email/Mailpit. Hai concurrent accepts chỉ một thắng, sai email/expired/void token bị từ chối. Sau decline/withdraw, mời B thay invitedEmail/verifier, token mới/void token cũ, invited/Đã xong chưa xác thực; A không còn quyền thao tác, một record/postId và VerificationEvent giữ cả hai. Tranh chấp xác thực đã duyệt 2026-11-27: Admin-only revoke có reason, transaction revoked/status/event/outbox hai email; non-admin/missing reason/Admin set verified bị từ chối, invite lại cùng/khác email được.

D-01: owner bài đã xong gửi link xác thực tới đúng một email; tài khoản customer active có email verified bằng invitedEmail mới accept/decline/withdraw. Unique postId trên một verification record trong transaction; một active invite/post, token hash một lần hạn 14 ngày, resend void link cũ, chỉ đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; khi đang verified không thêm người. Sửa bài verified hạ về Đã xong chưa xác thực và chính customer đó reverify bằng token mới cùng record, giữ lịch sử. Public chỉ username, không email/token. Email qua provider abstraction P02-A, Mailpit dev, gửi sau commit qua outbox/worker concurrency 1. Test hai accept độc lập đồng thời chỉ một thành công, sai email, token hết hạn/void/đã dùng, edit rồi cùng khách reverify; chống contractor tự-confirm.

Chờ: P02-A, P04-A; schema tuần tự sau P06-A nếu sửa schema, nếu không sau P05-B.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p07_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p07-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p07-a.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run test -- tests/db/p07-concurrent-accepts.test.ts tests/db/p07-email-token-reverify.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p07-verifier-replacement.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p07-admin-revoke.test.ts
```

Bắt buộc tests/db/p07-concurrent-accepts.test.ts: hai accept khác idempotency key đồng thời → một ghi thành công/một conflict; unique postId không cho hai verifier. tests/db/p07-email-token-reverify.test.ts: sai email hoặc email chưa verified bị từ chối, token expired/void/consumed bị từ chối; resend void link trước; edit verified → finished_unverified → chính customer cũ reverify; decline/withdraw gỡ verified, chỉ username public. Mailpit nhận link, email send sau commit; provider lỗi retry không tạo record mới.

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

Sau decline hoặc withdraw, contractor được mời email B thay khách cũ trên cùng record unique postId: thay invitedEmail/verifier hiện hành trong transaction, cấp token mới và vô hiệu token cũ, state về invited, bài giữ/trở về Đã xong chưa xác thực. VerificationEvent/audit giữ lịch sử cả khách cũ và B, không xóa; token cũ và khách cũ không còn quyền thao tác. Khi đang verified không đổi email; edit sau verified vẫn reverify cùng customer, không dùng edit để đổi người.

Test mới `tests/db/p07-verifier-replacement.test.ts` chạy cả decline và withdraw: lưu id record ban đầu; mời B trên đúng id đó, state invited/bài Đã xong chưa xác thực; old token bị void và A dù có phiên hợp lệ cũng bị từ chối accept/decline/withdraw hoặc replay thao tác cũ; B email verified accept thành công. Query theo postId vẫn đúng một record, event/audit còn invite/decline hoặc accept/withdraw của A và invite/accept của B, không xóa lịch sử. Test giữ nguyên regression edit sau verified vẫn cùng customer reverify.


D-01 đã duyệt 2026-11-27: thêm POST /api/v1/admin/verifications/{id}/revocations (path đề xuất), Admin-only trên server, reason bắt buộc và đối chiếu report hiện hành. Transaction khóa post → verification: verification hiện hành thành revoked, vô hiệu token, bài finished_unverified, ghi VerificationEvent/audit và outbox email cho contractor cùng verifier; chụp recipient trước khi sửa state để re-invite không đổi người nhận thông báo cũ. Email qua abstraction P02-A sau commit. Invalidate ISR, gỡ username/badge hiện hành; giữ unique postId/lịch sử. Sau revoke contractor mời email khác hoặc cùng khách bằng token mới trên record cũ. Non-admin/reason rỗng bị từ chối; Admin không được set verified. Retry idempotent không tạo thêm event hoặc thêm hai email nữa; liên hệ hai bên ngoài app qua email/phone, không chat/SLA.

`tests/db/p07-admin-revoke.test.ts`: guest/non-admin bị từ chối; reason thiếu/rỗng bị từ chối; Admin revoke hợp lệ → revoked + Đã xong chưa xác thực, một VerificationEvent/audit và đúng hai email queued cho contractor/verifier; không send trong transaction. Token cũ không dùng được; contractor re-invite B hoặc cùng A trên cùng record, token mới accept được; Admin payload set verified bị từ chối. Retry không nhân đôi event/email; đối chiếu ISR/badge/username bị gỡ.

## P07-B · Màn mời email và phản hồi xác thực

Kết quả §3: T04 mời một email/resend cho bài đã xong; C03/C04 email-match/verified, accept/decline/withdraw, link 14 ngày, edit rồi cùng khách reverify; không auto accept sau login. Sau decline/withdraw, mời B thay invitedEmail/verifier, token mới/void token cũ, invited/Đã xong chưa xác thực; A không còn quyền thao tác, một record/postId và VerificationEvent giữ cả hai.

T04 nhập một email cho bài đã xong, gửi/resend/vô hiệu link trước, đổi email trước lần xác thực đầu hoặc sau decline/withdraw hoặc Admin gỡ xác thực; C03/C04 login/email verified match, accept/decline/withdraw và reverify cùng khách. Hiển thị hạn 14 ngày, sai email/hết hạn/đã dùng/void, không auto accept sau login. Verification link riêng không dùng làm share URL công khai.

Chờ: P02-C, P04-C, P07-A.

Browser QA / E2E: Nhà thầu mời một email cho bài đã xong; Mailpit nhận link; customer email verified đúng người accept/decline/withdraw, token 14 ngày/resend/hết hạn; edit rồi cùng khách reverify. Với cả decline và withdraw: contractor mời email B, A/token cũ bị từ chối, B accept; vẫn một record/postId và lịch sử cả hai khách.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p07-b.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-b.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-verifier-replacement.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-b.spec.ts --grep "axe serious-critical"
```

Sau decline hoặc withdraw, contractor được mời email B thay khách cũ trên cùng record unique postId: thay invitedEmail/verifier hiện hành trong transaction, cấp token mới và vô hiệu token cũ, state về invited, bài giữ/trở về Đã xong chưa xác thực. VerificationEvent/audit giữ lịch sử cả khách cũ và B, không xóa; token cũ và khách cũ không còn quyền thao tác. Khi đang verified không đổi email; edit sau verified vẫn reverify cùng customer, không dùng edit để đổi người.

E2E mới `tests/e2e/p07-verifier-replacement.spec.ts`: đi bằng UI contractor/A/B và Mailpit cho cả decline và withdraw; đổi email chỉ khi được phép, link/actor A cũ bị từ chối, B accept, public chỉ username B. Không tự accept sau login và không dùng edit để thay người; chụp ~1440 px/~390 px các trạng thái đổi lời mời.


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p07-b.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.

## P07-C · Nhãn xác thực và username công khai

Kết quả §3: G03/T02 cùng revision chỉ hiện username và nhãn verified hiện hành; edit/withdraw gỡ nhãn, tách Admin account approval/publication/xác thực. Sau Admin revoke gỡ nhãn hiện hành; A04 Gỡ xác thực do P05-C sở hữu, không sửa Admin files tại P07-C.

G03/T02 nhãn verification theo cùng revision và chỉ public username; tách account approval/publication/D-03. Decline/withdraw/edit gỡ verified hiện hành, Đã xác thực chỉ bởi customer. Sửa cùng G03 nên sau P05-C đã merge; không gộp phần share/status trình bày của P09.

Chờ: P03-C, P04-C, P07-A, P05-C (cùng file G03).

Browser QA / E2E: So revision/username G03/T02 trước/sau accept, decline/withdraw/edit; không email/token hoặc badge toàn contractor.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p07-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-c.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p07-c.spec.ts --grep "axe serious-critical"
```


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p07-c.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.
