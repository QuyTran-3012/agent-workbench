# Kiểm chứng cải thiện prompt Studio

Ngày 2026-11-17 (Asia/Saigon). Phạm vi: kế hoạch `studio-scene-prompts-improvement-plan.md` được người dùng cung cấp, giai đoạn A/B/C. Không bao gồm kế hoạch bổ sung video 107/108, thay pipeline TTS hoặc tự tạo lại media cũ.

## Thay đổi đã triển khai

- Giữ luồng giai đoạn A đã có: draft riêng từng pipeline, chặn submit draft lỗi thời, đóng băng prompt trong payload job; Rewrite/fallback đọc template DB và thư viện đã chọn của đúng owner. Philosophy khôi phục system/user từ đúng bản preview.
- Bổ sung title AI cho tên tạm `video-muse-ai-N`; giữ tên người dùng đã đặt. Style người dùng ưu tiên, style AI chỉ điền khi trống và giới hạn 500 ký tự.
- Muse có `transitionMode` ở schema, DB, editor, worker, dữ liệu clip và snapshot. Dữ liệu cũ mặc định `continue`. Cảnh đầu không có ảnh nối; `cut` bỏ ảnh cuối/continuity đầu vào, vẫn giữ tham chiếu nhân vật và bối cảnh.
- Sửa so sánh continuity để xử lý nhiều câu; đổi mốc thoại, trạng thái cuối hoặc transition vẫn làm clip lỗi thời. Sửa dependency preview để thay continuity/transition cập nhật prompt ngay.
- `StudioClip.prompt` vẫn là prompt cơ sở để so sánh. `sentPrompt` lưu đúng chuỗi gửi của attempt thành công, bao gồm chỉ dẫn tham chiếu/ảnh nối/chat. Từng phiên bản clip hiển thị prompt của chính nó.
- Philosophy dựng prompt một lần trước API call rồi lưu cùng asset. Generate/upload/restore giữ nguyên bộ asset, styleKey và prompt qua lịch sử. Upload và media cũ giữ prompt null; không suy đoán prompt gốc.
- Ảnh AI có prompt được so với builder dùng visual/preset hiện tại, aspect và layout. Thay nội dung preset cùng ID cũng bị phát hiện. Ảnh AI cũ chưa ghi prompt tiếp tục kiểm theo style; ảnh upload không bị so với prompt AI.
- Stage, player, chọn cảnh tạo lại và snapshot cùng dùng kiểm tra ảnh cũ. Ảnh không còn khớp chặn render với `STALE_IMAGE`; người dùng cần tạo lại hoặc upload ảnh phù hợp. Demo đã render vẫn giữ nguyên file.
- UI có preview cả khi chưa có ảnh, prompt ảnh hiện tại/lịch sử và nút copy. Muse giải thích preview còn được worker bổ sung theo attempt; timestamp thoại không thay đổi cơ chế merge CIT.

## Template DB và migration

- Migration cộng thêm: `20261117150000_studio_prompt_provenance`. Thêm `studio_scenes.transition_mode` (default continue, CHECK continue/cut), `image_prompt`, `studio_scene_images.prompt` và `studio_clips.sent_prompt` nullable. Không backfill prompt hoặc thay thời lượng scene cũ.
- Đã `db:generate` bằng Prisma 7.10.1 và `db:deploy` thành công trên DB local `personal_workspace`.
- DB test `personal_workspace_test` còn migration `20261115183000_add_ai_office_clone_core` thất bại từ trước (P3009). Đã chạy riêng SQL migration mới trong transaction trên đúng DB test để kiểm integration Studio; không resolve/reset migration AI Office và không chạy test trên DB dev.
- Hai template `muse_script`/`philosophy_system` đã cập nhật trên DB local sau khi so với bản đã commit, khóa dòng và kiểm nội dung cũ trong một transaction. Script cập nhật dùng compare-and-set khi ghi để tránh đè bản admin sửa giữa lúc đọc và ghi. Không sửa migration seed đã chạy.
- Backup nguyên văn trước cập nhật nằm ngoài Git và ngoài `public/`: `D:/claude-storage-local/backups/studio-prompts/2026-11-17-1794897111177/`. Bản sau nằm trong `app/scripts/studio-prompts/`; template tham khảo/test trong code và tài liệu Muse đã đồng bộ. Runtime vẫn bắt buộc template DB.
- Chính sách thời lượng hiện tại của app vẫn là 5/10/15 cho AI sinh cảnh; editor giữ tương thích 5–15 với scene nhập tay. Adapter Muse nhận chuỗi prompt, không có tham số duration riêng trong `MuseSession.generate`; chưa gửi provider thật để xác nhận độ dài clip đầu ra.
- Outro dùng chung builder ảnh và tỷ lệ/layout; lịch sử prompt lần này chỉ áp dụng ảnh scene, không bổ sung lịch sử outro.

## Kết quả kiểm tra

| Kiểm tra | Kết quả |
|---|---|
| Node | 22.23.4, truyền vào PATH cho cả tiến trình con |
| Prisma generate | Qua |
| Migration local | Qua |
| Typecheck | Qua |
| Test liên quan ban đầu | 233/233 qua; các regression bổ sung và test render UI cũng qua trong full suite |
| Toàn bộ `npm test` | 195/196 file qua; 1.652 test qua, 7 skip do setup suite AI Office lỗi |
| Lỗi full test ngoài Studio | `ai-office-clone/service.integration.test.ts`: thiếu cột `version` của `ai_office_clone_projects` trong DB test |
| `npm run lint` | Qua: 0 lỗi, 3 warning cũ ở realtime và worker test |
| Build | Chưa qua: Turbopack lỗi `node:fs` tại trang AI Office Clone settings/roles |
| Graphify | `update .` thành công, AST local; không chạy LLM. SQL extractor chưa cài nên SQL không có symbol |
| Kiểm UI bằng render component | Qua: chưa có ảnh vẫn có preview/copy, phân biệt prompt gốc/preview, media cũ báo thiếu, clip hiển thị prompt theo phiên bản |
| Bấm/copy trực tiếp trên trình duyệt | Chưa xác minh: Computer Use dừng vì không xác định được URL Chrome đủ chắc chắn để kiểm tra chính sách |
| Chất lượng media/provider thật | Chưa kiểm; mọi dịch vụ AI trong test dùng mock, không phát sinh lượt tạo media thật |

Build lỗi do `role-assignment-table.tsx` (Client Component) import runtime từ `ai-office-clone/roles.ts`, module này import `node:fs`. Không chỉnh module AI Office trong thay đổi này. Lint/Vitest đã bỏ qua `.next-*` cùng `.next` để output QA cũ không bị quét như source.

## Kiểm thử hồi quy đã bao phủ

- Timestamp/noVoice, continuity nhiều câu, trạng thái cuối và continue/cut; payload idea/script truyền dữ liệu tới scene.
- Prompt lưu bằng đúng request thành công; retry sang fresh chat gửi lại ảnh tham chiếu; cut không cắt/đính khung cuối, continue lấy khung cuối đúng clip.
- Prompt ảnh gửi khớp prompt lưu; composition, fullbleed/framed, dọc/ngang; thay visual/preset/tỷ lệ/layout làm ảnh cũ.
- Upload rồi restore giữ prompt lịch sử, không đổi visual hiện tại; dữ liệu owner khác bị ẩn; snapshot trả `STALE_IMAGE`, player/stage không báo sẵn sàng.
- Race cập nhật prompt DB trả conflict thay vì ghi đè nội dung mới.

Chưa commit thay đổi. Các thay đổi có sẵn trong `automation/muse/session.py`, file tạm và kế hoạch bổ sung được giữ nguyên.
