# Design System — Personal Workspace

> Bản đề xuất v0.1, ngày 2026-11-08. Nguồn chuẩn cho giao diện của dự án. Một phần đã triển khai, xem các dòng cập nhật bên dưới; phần còn lại vẫn là đề xuất.

**Cập nhật 2026-11-08:** đã triển khai ngôn ngữ mặc định English và Light/Dark theo yêu cầu mới. Nút chuyển theme ở header auth/app; lựa chọn lưu bằng next-themes. Đã kiểm tra chuyển theme, tải lại, đổi vi/en và ảnh mobile375px trên các trang đăng nhập/tài khoản.

## 1. Mục tiêu và nguyên tắc

Cập nhật Tasks 2026-11-11: form tạo/chi tiết có “Giao cho agent” với gợi ý Antigravity/Codex/Claude, hỗ trợ slug agent khác hoặc để trống. Description hiển thị là “Prompt thực thi” để có thể dùng nguyên văn khi agent nhận việc. Dùng token và trạng thái lưu/lỗi/xung đột hiện có.

Cài đặt → API token Tasks: form tên/quyền/agent/hạn, mặc định quyền thực thi. Token mới chỉ hiện một lần, ban đầu che nội dung, có nút Hiện/Sao chép/Đã lưu và hướng dẫn connect. Danh sách chỉ hiện prefix, vai trò, agent, hạn/trạng thái và nút Thu hồi; không lấy lại được token gốc sau tải trang. Chỉ hiện mục này khi tài khoản có quyền Tasks.

Form tạo token chỉ khóa trong lúc gửi yêu cầu, không khóa khi đang hiển thị token vừa tạo. Sau khi tạo thành công, xóa ô tên để nhập tiếp; mỗi token mới có phần lưu riêng, giữ nguyên cho tới khi người dùng đóng hoặc rời trang. Tạo token tiếp theo không ghi đè token trước.

Website phục vụ làm việc hằng ngày: học AI Engineer, sản xuất video YouTube và học tiếng Anh với agent English theo hướng mới ngày 2026-11-11. English thay phạm vi AI Studio trong thiết kế tiếp theo; code điều hướng hiện chưa đổi. Thiết kế ưu tiên đọc và thao tác nhanh, rõ trạng thái, ít nhiễu; song ngữ Anh/Việt, mặc định tiếng Anh khi chưa lưu lựa chọn.

- Một hành động chính nổi bật trên mỗi màn hình, ví dụ “Bắt đầu học” hoặc “Tạo video”.
- Nội dung thật và tiến độ quan trọng xuất hiện trước thống kê trang trí.
- Các module dùng chung token, component và cách phản hồi; màu module không thay thế màu trạng thái.
- Mặc định giao diện sáng; nút mặt trăng/mặt trời ở đầu trang chuyển Light/Dark, cả trang auth và phần đã đăng nhập. Theme lưu theo trình duyệt; giữ lựa chọn ngôn ngữ đã lưu trong cookie.
- Các lựa chọn dưới đây là đề xuất có thể điều chỉnh khi xem bản phác thảo; không tự đổi bộ token khi thêm trang.

## 2. Nguồn chuẩn và cách dùng skill

Trước khi thiết kế hoặc sửa UI, chỉ đọc các mục liên quan của file này (token/màu, component, quy tắc màn hình đang sửa), không cần đọc cả file. shadcn cung cấp component; UI UX Pro Max và frontend-design chỉ dùng khi làm màn hình hoặc hướng thiết kế mới, không dùng cho sửa nhỏ; Web Design Guidelines chỉ chạy khi người dùng yêu cầu review UI.

Đã thử bộ sinh design system với từ khóa productivity/workspace/dashboard. Nó trả phong cách phẳng và mật độ dashboard hữu ích, nhưng phần bố cục lại nghiêng về landing page. Vì vậy chỉ dùng các gợi ý phù hợp, không áp dụng hero, CTA quảng cáo hoặc scroll reveal vào ứng dụng làm việc.

Theo yêu cầu có hai tài liệu thiết kế chính, file này thay vai trò `design-system/.../MASTER.md` trong ví dụ upstream. Không tạo thêm bản MASTER trùng nội dung. Các trang có khác biệt ghi ngay tại mục quy tắc màn hình bên dưới. File [design-architecture.md](design-architecture.md) quản lý kỹ thuật và ranh giới nghiệp vụ.

### Nguồn tham khảo component (index)

Khi làm UI cần một chi tiết trang trí (loader, toggle, nút hiệu ứng, card, tooltip), có thể tham khảo kho Uiverse (tùy chọn, không bắt buộc tra trước khi viết). Component nền vẫn lấy từ shadcn.

| Nguồn | Vị trí | Giấy phép |
|---|---|---|
| Uiverse Galaxy (~3800 phần tử) | `../claude-storage-local/references/uiverse-galaxy/` tính từ gốc repo (git-ignored; máy mới: `git clone --depth 1 https://github.com/uiverse-io/galaxy.git` vào đó). Xem trực quan: https://uiverse.io/ | MIT, giữ ghi công tác giả |
| Uinest | https://uinest.in/ (chỉ xem trên web, không có repo xác nhận) | Chưa có văn bản giấy phép; hỏi hoặc kiểm tra từng component trước khi dùng |

Thư mục trong Galaxy (số file): `Buttons` 1231, `Cards` 726, `loaders` 718, `Toggle-switches` 260, `Inputs` 226, `Forms` 180, `Checkboxes` 171, `Patterns` 103, `Radio-buttons` 102, `Tooltips` 62, `Notifications` 23. Mỗi file là một phần tử HTML + CSS tên `<tác-giả>_<tên>.html`; dòng chú thích đầu CSS ghi `Tags:`, nên tìm bằng `grep -il "tags:.*<từ khóa>" <thư mục>/*`.

Quy tắc dùng: chọn bản gần nhất với yêu cầu, chuyển thành component React trong `src/components/` (không dán HTML thô), đổi màu/font/bo góc sang token ở mục 4–5, kiểm tra sáng/tối và `prefers-reduced-motion`, giữ dòng ghi công tác giả. Không dùng cho form, bảng hay điều hướng chính.

## 3. Bố cục và điều hướng

| Khu vực | Máy tính | Điện thoại |
|---|---|---|
| Điều hướng | Sidebar 240px, có thể thu gọn | Nút mở drawer, đóng sau khi chọn trang |
| Thanh đầu trang | Tên trang, tìm kiếm theo ngữ cảnh, hành động chính | Tên trang và tối đa một hành động chính |
| Nội dung | Rộng tối đa 1440px, lề 24–32px | Lề 16px, ưu tiên một cột |
| Chi tiết | Trang riêng có link trực tiếp | Trang riêng, giữ hành vi nút quay lại |

Mốc bố cục đề xuất: dưới 768px một cột; 768–1023px gọn; từ 1024px có sidebar đầy đủ. Đây là quy tắc thiết kế, sẽ điều chỉnh theo nội dung thực tế.

Điều hướng mục tiêu: Hôm nay → AI Engineer → YouTube → English → Lịch → Tài nguyên → Cài đặt. Code hiện vẫn có AI Studio; việc đổi quyền và URL thực hiện theo [kế hoạch English](docs/plans/english-agent-plan.md). Ẩn module chưa triển khai. Giữ bộ lọc/tìm kiếm trong URL khi hữu ích; quay lại danh sách phải giữ ngữ cảnh.

## 4. Màu sắc và semantic token

Tên token là hợp đồng thiết kế. Khi khởi tạo shadcn/Tailwind, ánh xạ sang biến theme tương ứng; component không tự gán màu theo từng trang.

| Token | Sáng | Tối | Mục đích |
|---|---|---|---|
| background | `#F8FAFC` | `#0F172A` | Nền ứng dụng |
| surface | `#FFFFFF` | `#1E293B` | Card, bảng, dialog |
| foreground | `#0F172A` | `#F1F5F9` | Chữ chính |
| muted-foreground | `#475569` | `#CBD5E1` | Chữ phụ, không dùng opacity tùy ý |
| primary | `#0F766E` | `#5EEAD4` | Hành động chính, trạng thái chọn |
| primary-foreground | `#FFFFFF` | `#042F2E` | Chữ trên primary |
| border | `#CBD5E1` | `#475569` | Phân tách trang trí; không dùng làm chỉ dấu duy nhất cho input |
| input-border | `#64748B` | `#94A3B8` | Ranh giới điều khiển cần nhìn rõ |
| ring | `#0F766E` | `#5EEAD4` | Focus, dùng khoảng cách viền để phân biệt nền |
| success | `#15803D` | `#86EFAC` | Thành công, kèm nhãn/icon |
| warning | `#92400E` | `#FDE68A` | Cần chú ý, kèm nhãn/icon |
| destructive | `#B91C1C` | `#FCA5A5` | Lỗi hoặc thao tác xóa |

Màu trạng thái success/warning/destructive dùng làm chữ/icon trên surface hoặc nền rất nhạt đã kiểm tra; không mặc định đặt chữ trắng lên các màu pastel ở theme tối. Không dùng màu làm cách truyền đạt duy nhất.

## 5. Chữ, khoảng cách và hình dạng

- Font đề xuất: **Be Vietnam Pro**, fallback `system-ui, sans-serif`; kiểm tra giấy phép khi đưa font vào app, ưu tiên tự phục vụ file font có dấu tiếng Việt.
- Nội dung chính 16px/24px; bảng dữ liệu 14px/20px; chú thích tối thiểu 12px/18px, không dùng cho thông tin quan trọng.
- Tiêu đề trang 28px/36px, tiêu đề khu vực 20px/28px; font weight 400, 500, 600, 700.
- Dãy khoảng cách: 4, 8, 12, 16, 24, 32, 48px. Form/card thường dùng 16–24px, hàng dữ liệu dùng 12–16px.
- Bo góc: input/button 8px, card/dialog 12px. Shadow nhẹ dành cho lớp nổi; card thông thường dùng nền và viền.
- Icon dùng Lucide hoặc bộ SVG nhất quán, thường 16–20px; nút chỉ có icon phải có accessible name và tooltip phù hợp.
- Số liệu dùng tabular numerals. Nội dung dài giới hạn độ rộng đọc, không trải kịch bản đầy toàn bộ màn hình lớn.

## 6. Component và tương tác

| Component | Quy tắc |
|---|---|
| Button | Primary/secondary/ghost/destructive; có loading và disabled rõ ràng; không để bấm gửi trùng |
| Form | Label luôn hiện, lỗi cạnh trường, giữ dữ liệu khi lưu lỗi; validate lại phía server |
| Table | Có sort/lọc/phân trang khi cần; mobile ưu tiên cột chính hoặc chuyển dạng danh sách |
| Card | Thể hiện một đối tượng hoặc nhóm việc; tránh lồng nhiều lớp card |
| Status badge | Tên tiếng Việt, icon hoặc hình dạng bổ sung; không chỉ một chấm màu |
| Dialog | Dùng cho thao tác ngắn; quản lý focus/escape/quay lại vị trí cũ; tác vụ dài mở trang riêng |
| Toast | Xác nhận ngắn, không là nơi duy nhất chứa lỗi quan trọng |
| Progress | Có nhãn trạng thái và số liệu nếu đo được; không giả phần trăm tiến độ |
| Editor | Hiển thị đang lưu/đã lưu/lưu lỗi; thông báo xung đột phiên bản, không tự ghi đè |

Target tương tác trên mobile tối thiểu đề xuất 44×44px. Nút xóa dữ liệu quan trọng cần xác nhận cụ thể hoặc có hoàn tác đáng tin cậy.

## 7. Quy tắc theo màn hình

| Màn hình | Nội dung chính | Hành động chính |
|---|---|---|
| Hôm nay | Buổi học dự kiến, việc video đến hạn, tác vụ đang chạy | Tiếp tục việc đang làm |
| Engineering Studio (đã gộp menu Roadmap cũ) | Phần học, checklist, phần đang học; chưa học/đang học/hoàn thành | Mở bài tiếp theo |
| Chi tiết bài học | Nội dung, bài tập, ghi chú, nhật ký và liên kết video | Ghi kết quả học |
| Bảng video | Kanban và chế độ danh sách; trạng thái và hạn | Tạo video |
| Chi tiết video | Kịch bản phiên bản, tài nguyên, checklist và lịch dự kiến | Lưu hoặc chuyển bước |
| English — đề xuất mới | Buổi học, bài tập, gia sư, ôn tập và tiến độ; chi tiết mục 10 | Bắt đầu hoặc tiếp tục học |
| Tác vụ nền | Trạng thái, bước đang chạy, log tóm tắt, kết quả | Xem kết quả/thử lại/hủy khi hợp lệ |

Kanban phải có phương án chuyển trạng thái bằng menu/nút cho bàn phím và mobile, không chỉ kéo thả. English trên mobile hiển thị nhiệm vụ trước, hỗ trợ gia sư mở theo yêu cầu; không ép bố cục hai cột.

## 8. Trạng thái và phản hồi

- Loading: skeleton phù hợp bố cục, không gây nhảy nội dung.
- Empty: giải thích chưa có dữ liệu và đưa đúng một bước bắt đầu.
- Error: nội dung lỗi dễ hiểu, có cách thử lại, không lộ stack trace/token.
- Saving: báo trạng thái lưu thật; không báo đã lưu trước khi server xác nhận.
- Offline/mất kết nối: hiển thị nội dung còn xem được và thao tác chưa gửi; không tự gắn nhãn hoàn thành.
- Permission denied: thông báo rõ không có quyền, không để lộ nội dung đối tượng.

Chuyển động 120–200ms cho phản hồi ngắn, ưu tiên opacity/transform. Tôn trọng reduced motion; không animation lặp hoặc scroll reveal cho danh sách việc.

## 9. Tiêu chí kiểm tra khi triển khai

- [ ] Kiểm tra 375, 768, 1024 và 1440px; không có tràn ngang toàn trang.
- [ ] Tiếng Việt đủ dấu, tên video dài không phá bố cục.
- [ ] Tất cả luồng chính dùng được bằng bàn phím; focus nhìn rõ và không bị che.
- [ ] Contrast chữ thường mục tiêu ít nhất 4.5:1; điều khiển/thông tin phi văn bản cần thiết mục tiêu ít nhất 3:1.
- [ ] Kiểm tra loading/empty/error/saving/permission cho từng trang.
- [ ] Không tự đánh dấu hoàn thành bài học hoặc đăng video bằng hành động AI.
- [ ] Thử mất kết nối khi lưu kịch bản và đổi trạng thái video.
- [ ] Review thực tế trước khi bật theme tối; kiểm tra cả hover, focus và disabled.

## 10. English — thiết kế luồng học và màn hình v0.1

Ngày 2026-11-11. **Đề xuất thiết kế, chưa triển khai UI**. Nghiệp vụ và quy trình agent theo [english-agent-plan.md](docs/plans/english-agent-plan.md). Đây là nguồn chuẩn giao diện English; không tạo thêm MASTER hoặc bộ màu riêng.

### 10.1. Hướng thiết kế

Đã đọc UI UX Pro Max, hướng dẫn accessibility/tương tác và dữ liệu sản phẩm đi kèm. Mục Language Learning App phù hợp về cấu trúc bài, tiến độ và luyện nói; mục LMS phù hợp cách bố trí phẳng, dễ đọc. Chỉ dùng các ý phù hợp người lớn mới học, giữ token/theme/font mục 4–5. Không áp dụng landing page, bảng xếp hạng hoặc phong cách đồ chơi. Script tìm kiếm chưa chạy được vì môi trường không tìm thấy Python; đây là đối chiếu trực tiếp dữ liệu, không phải kết quả sinh design system.

Một nhiệm vụ mỗi lượt, một hành động chính mỗi màn hình. Câu tiếng Anh trong bài 18–20px, line-height khoảng 1.6; giải thích tiếng Việt 16px. Kiểm tra font có đủ ký tự IPA trên trình duyệt thật. Nhãn app theo vi/en đã chọn; ngôn ngữ giải thích của gia sư là cài đặt riêng, ban đầu tiếng Việt. Không đổi ngôn ngữ toàn app khi mở English.

### 10.2. Các trang và trách nhiệm

Sidebar chung thay AI Studio bằng English. Trong English có năm điểm đến chính, không trải tám chức năng nghiệp vụ thành tám tab.

| Mục vi / en | URL đề xuất | Nội dung | Hành động chính |
|---|---|---|---|
| Học hôm nay / Today | `/english` | Bài dở, thời lượng 15/30/45 phút, mục đến hạn | Tiếp tục học hoặc Bắt đầu học |
| Lộ trình / Roadmap | `/english/roadmap` | Bảy phần gốc, bài con, điều kiện qua bài | Mở bài tiếp theo |
| Ôn tập / Review | `/english/review` | Từ vựng và lỗi đến hạn; một câu hỏi mỗi lần | Ôn ngay |
| Hội thoại / Conversation | `/english/conversation` | Chủ đề sinh hoạt, mục tiêu ngắn, chat chữ | Bắt đầu hội thoại |
| Tiến độ / Progress | `/english/progress` | Bài đã làm, lỗi còn lặp lại, từ đến hạn | Ôn lỗi thường gặp |

Bài học mở trang riêng `/english/lessons/[lessonId]`, giữ phiên để tiếp tục. Cài đặt nằm ở nút có nhãn trên đầu module, dẫn `/english/settings`: thời lượng, ngôn ngữ giải thích, kết nối DeepSeek, lưu/xóa dữ liệu. Audio bổ sung vào bài học/hội thoại sau; bản đầu không có nút micro không hoạt động.

### 10.3. Luồng sử dụng

```mermaid
flowchart TD
    A[Mở English và kiểm tra quyền] --> B{Đã thiết lập học?}
    B -->|Chưa| C[Thời lượng, cách bắt đầu, tùy chọn lưu]
    C --> D[Bắt đầu từ số 0 hoặc khảo sát ngắn]
    B -->|Rồi| E[Học hôm nay: bài dở và mục đến hạn]
    D --> E
    E --> F[Một nhiệm vụ mỗi lần]
    F --> G[Người học trả lời]
    G --> H[Nhận sửa lỗi và thử lại]
    H --> I[Tiếp tục hoặc kết thúc buổi]
    I --> J[Tổng kết kết quả đã lưu và lịch ôn]
```

Thiết lập lần đầu chỉ hỏi thời lượng, bắt đầu từ số 0 hay khảo sát, tùy chọn lưu tiến độ. Không bắt khảo sát hoặc hỏi đời tư. Nếu không lưu, giải thích rằng buổi sau không tiếp tục được lịch sử; không ngầm lưu bài làm vào localStorage.

Chưa có key: hiện “Gia sư chưa được kết nối” và nút Cài đặt kết nối; vẫn xem giáo trình/kết quả cũ. Chưa có quyền: thông báo từ chối, không tải nội dung riêng. Không giả lập phản hồi AI.

### 10.4. Phác thảo Học hôm nay

```text
┌─────────────┬──────────────────────────────────────────────────┐
│ Sidebar app │ English                         Cài đặt học      │
│             │ Hôm nay · Lộ trình · Ôn tập · Hội thoại · Tiến độ│
├─────────────┼──────────────────────────────────────────────────┤
│ AI Engineer │ Học một ít, dùng được ngay                        │
│ YouTube     │ Thời lượng: [15 phút] [30 phút ●] [45 phút]       │
│ English ●   │                                                  │
│ ...         │ TIẾP TỤC BÀI HỌC              CẦN ÔN             │
│             │ Giới thiệu bản thân           Mục đến hạn        │
│             │ Mục tiêu: 3 câu với to be      Từ dữ liệu thật    │
│             │ [Tiếp tục học]                [Xem mục cần ôn]   │
│             │                                                  │
│             │ LẦN TRƯỚC: đã làm gì, lỗi cần ôn, trạng thái lưu │
└─────────────┴──────────────────────────────────────────────────┘
```

Tên bài là ví dụ thiết kế. Không có dữ liệu thì hiện bước bắt đầu, không hiện số liệu mẫu như thật. Có bài dở thì ưu tiên tiếp tục; ôn đến hạn được đề nghị ở đầu buổi. Không tạo phần trăm thành thạo hoặc điểm CEFR từ số tin nhắn.

### 10.5. Phác thảo trang học

```text
DESKTOP
┌──────────────────────────────────────────────────────────────┐
│ ← Học hôm nay   Giới thiệu bản thân   Đã lưu       Kết thúc   │
├────────────────────────────────────┬─────────────────────────┤
│ Hoạt động: Luyện câu               │ Gia sư tiếng Anh · AI   │
│ Mục tiêu: dùng am / is / are        │ Giải thích ngắn theo bài│
│                                    │                         │
│ Viết: Tôi là một lập trình viên.    │ [Gợi ý tiếng Việt]      │
│ Câu trả lời của bạn                 │ [Cho ví dụ khác]        │
│ [                                ] │                         │
│ [Kiểm tra câu trả lời]              │ Hỏi thêm về bài này     │
│                                    │ [                     ] │
│ Phản hồi ngay dưới câu vừa làm      │ [Gửi câu hỏi]           │
│ [Làm lại] hoặc [Câu tiếp theo]      │                         │
└────────────────────────────────────┴─────────────────────────┘

MOBILE
┌─────────────────────────────┐
│ ← English        Kết thúc   │
│ Giới thiệu bản thân         │
│ Hoạt động: Luyện câu        │
│ Đã lưu                      │
│ Mục tiêu và một câu hỏi     │
│ Câu trả lời của bạn         │
│ [                         ] │
│ [Kiểm tra câu trả lời]      │
│ Phản hồi / Làm lại          │
│ [Cần gia sư giúp?]          │
│ Mở giải thích ngay tại đây  │
└─────────────────────────────┘
```

Từ 1024px: nội dung tối đa 1200px, nhiệm vụ khoảng 2/3, gia sư 1/3 với chiều rộng tối thiểu khoảng 300px; dòng bài đọc tối đa 680px. Dưới 1024px chuyển một cột. Mobile mở phần gia sư ngay trong trang bằng disclosure có trạng thái mở/đóng, không làm mất câu đang nhập hoặc buộc đổi tab mới thấy lỗi.

### 10.6. Tương tác và phản hồi

| Trạng thái | Thiết kế và hành vi |
|---|---|
| Chưa trả lời | Label luôn hiện; Enter xuống dòng; Ctrl/Cmd+Enter gửi khi không đang gõ tổ hợp IME |
| Đang kiểm tra | Hiện Đang kiểm tra, chặn gửi trùng; giữ câu đã nhập; có Dừng khi có thể hủy |
| Cần sửa | Câu đúng trước → một lý do tiếng Việt → Làm lại; nhãn Thử lại kèm biểu tượng, không chỉ dùng màu |
| Đúng | Phản hồi ngắn; nút Câu tiếp theo; không tự nhảy khi người học đang đọc |
| Xin gợi ý | Gợi ý tăng dần; đáp án sau thao tác riêng; ghi nhận dùng gợi ý thay vì tính tự làm đúng |
| Chưa chắc lời giải | Nhãn Cần đối chiếu và Báo lời giải sai; không biến nhận xét AI thành đáp án chuẩn |
| Kết thúc | Tổng kết những gì đã lưu; cảnh báo phần chưa lưu; không tự hoàn thành cả bài |

Nội dung ghi rõ Bài học đã kiểm tra hoặc Ví dụ do AI tạo thêm. Bài cố định do code chấm, hội thoại là nhận xét AI. Giảng streaming không thông báo từng token cho screen reader; dùng trạng thái bắt đầu/kết thúc. Không tự cuộn khi người dùng đang đọc phía trên, có nút Xem phản hồi mới.

### 10.7. Quy tắc các trang phụ và lỗi

Lộ trình dùng danh sách bảy phần mở rộng, trạng thái Chưa học/Đang học/Đạt tiêu chí, giải thích điều kiện bằng chữ và cho xem trước. Ôn tập hiển thị câu hỏi trước, thử trả lời rồi mới xem đáp án; cho dừng sớm. Tiến độ lấy số liệu từ bài làm, dùng bảng/danh sách khi dữ liệu ít, chưa cần biểu đồ trang trí.

Cài đặt chia Cách học và Kết nối/Dữ liệu. API key nhập dạng password, sau lưu chỉ hiện hậu tố. Trạng thái kết nối có thời điểm kiểm tra. Xóa lịch sử cần xác nhận cụ thể phần sẽ xóa.

| Tình huống | Cách xử lý |
|---|---|
| Chưa học hoặc chưa có mục đến hạn | Một hướng dẫn bắt đầu hoặc thông báo đã ôn xong; không dùng dữ liệu mẫu |
| Đang tải | Skeleton đúng vùng, không che bài đã đọc được |
| API lỗi/hết hạn mức | Giữ câu vừa nhập; lỗi cạnh yêu cầu; Thử lại hoặc Quay về bài học |
| Lưu lỗi | Chưa lưu được; thử lại chống trùng; không hiển thị Đã lưu |
| Mất mạng | Giữ bản nháp trong bộ nhớ tab, nêu rõ chưa lưu và có thể mất khi đóng tab |
| Phiên hết hạn | Yêu cầu đăng nhập lại; không tiếp tục gửi với phiên cũ |
| Bài đổi phiên bản | Giữ phiên bản của lượt đang làm, không âm thầm thay câu/đáp án |

### 10.8. Điều kiện nghiệm thu thiết kế khi triển khai

- Kiểm tra trang thật ở 375/768/1440px, sáng/tối; không tràn ngang. Bản phác thảo chưa thay thế ảnh QA.
- Mobile giữ sidebar drawer chung, không có thanh cố định che ô nhập khi mở bàn phím; nếu sticky phải chừa khoảng trống/safe area.
- Vùng bấm ưu tiên 44×44 CSS px, khoảng cách 8px; focus rõ, label đủ, dùng được bàn phím và zoom 200%.
- Đúng/sai có chữ hoặc biểu tượng; chữ thường tương phản ít nhất 4.5:1 ở cả hai theme khi đo thực tế.
- Thứ tự đọc: nhiệm vụ → nhập → phản hồi → gia sư; đánh dấu ngôn ngữ cho nội dung Anh/Việt, không tự chuyển focus khi AI trả lời.
- Tôn trọng reduced motion; không bộ đếm áp lực hoặc animation lặp ngăn đọc.

### 10.9. Bước triển khai tiếp theo

Làm lát cắt **Học hôm nay → một bài học → tổng kết**, bằng dữ liệu minh họa có nhãn rõ, ghép vào shell/component hiện tại. Sau đó nối DeepSeek, tool và lưu tiến độ theo kế hoạch nghiệp vụ. Không đánh dấu backend hoặc bài học đã xong chỉ vì có màn hình mẫu. Chụp và xem trang thật desktop/mobile sáng/tối trước nghiệm thu UI.

## 11. Lịch sử thay đổi

| Ngày | Bản | Nội dung | Trạng thái |
|---|---|---|---|
| 2026-11-08 | 0.1 | Bố cục, token, component và quy tắc màn hình ban đầu | Đề xuất để review trước khi code |
| 2026-11-09 | 0.2 | Thêm index nguồn tham khảo component (Uiverse Galaxy, Uinest) ở mục 2 | Đề xuất |
| 2026-11-11 | 0.3 | Thiết kế English thay phạm vi AI Studio, luồng học, màn hình, trạng thái và tiêu chí nghiệm thu ở mục 10 | Đề xuất; chưa đổi code |
