# Runbook: project memory của AI Office

Memory của project là các bài học đã duyệt, nằm trong repo của project (`memory.md` cho phần bắt buộc, `ai-office/memory/index.yaml` và `ai-office/memory/topics/*.md` cho từng entry). Bản MVP chỉ sinh patch; không có gì tự ghi vào repo.

## Bật tắt

- `AI_OFFICE_MEMORY_MODE=off|on` (mặc định `off`). Tắt thì không đọc memory, không đổi prompt, không bắt candidate, không thêm artifact.
- Bật mode `on` cần các cờ rules và scope đã chạy. Chọn memory chỉ trả entry khi task có `execution.tags` khớp.

## Vòng đời của một bài học

1. Agent ghi `memory-candidates.json` trong thư mục artifact của stage. Sau khi task xong (COMPLETED hoặc FAILED) pipeline đọc file này. File hỏng hoặc thiếu thì ghi 0 candidate và không đổi kết quả task.
2. Candidate bị quét: có chỉ thị kiểu prompt-injection, secret hoặc sai project thì vào quarantine, không duyệt được.
3. Người duyệt mở panel Memory của project (admin). Panel hiện đủ lesson (đã che secret), bằng chứng, tag và file áp dụng, tức đúng nội dung sẽ vào patch. Candidate chờ duyệt đứng đầu danh sách (tối đa 50, kèm tổng số). Chấp nhận hoặc từ chối; chấp nhận tạo đúng một patch artifact `patch-<candidateId>.json` có `baseDigest`. Không file nào của project bị đổi.
4. Người duyệt tự áp patch vào repo project bằng tay (xem dưới), commit và đưa vào nhánh mà task sau cắt từ đó.
5. Task sau chỉ nhận entry đã nằm trong repo, đúng project, có tag khớp. Candidate chưa tích hợp không bao giờ xuất hiện trong prompt.

## Áp patch bằng tay

Patch là JSON `{ baseDigest, ops: [...] }`:

- `create`: ghi file topic `ai-office/memory/topics/<id>.md` với `text`.
- `append-entry`: nối khối YAML vào cuối `ai-office/memory/index.yaml`. Thay `contentHash: "<sha256-lf of topic file, filled on integration>"` bằng sha256 của file topic sau khi đổi CRLF thành LF (`sha256sum` trên bản LF). Để nguyên placeholder thì entry bị bỏ qua vì hash không khớp.
- `supersede-entry` (`<cũ> -> <mới>`): đổi `status` của entry cũ thành `superseded`.

## Giới hạn cần biết

- Khóa duyệt là file `projects/<key>/memory/.review.lock` (tạo bằng O_EXCL), dùng chung giữa web, worker và nhiều instance. Khóa cũ hơn 60 giây coi là của tiến trình đã chết và bị lấy lại; chờ quá 10 giây thì trả `conflict`.
- Một patch đang mở làm mọi lần chấp nhận khác trên cùng index trả `conflict` cho tới khi patch đó được áp và digest đổi. Áp patch trước rồi mới duyệt candidate kế tiếp, hoặc bấm **Rút bản vá** (`decision: "withdraw"`): patch bị xóa, candidate quay lại chờ duyệt, sự kiện `memory.patch_withdrawn`. Patch đã tích hợp (entry `mem-<id>` có trong index) thì không rút được.
- Agent không được sửa `ai-office/memory/**` trong task: git policy chặn mọi diff vào đó, kể cả file mới.
- Chấp nhận hai lần cùng một candidate trả `duplicate` với cùng `patchArtifactId`.
- Budget: phần `memory.md` bắt buộc và topic có budget riêng; vượt thì entry bị bỏ và ghi trong report của snapshot.
- Snapshot đóng băng một lần mỗi run; resume dùng lại manifest cũ, retry (run mới) đóng băng bản mới và ghi `memoryDelta`.

## Nghiệm thu đã chạy

`app/src/modules/ai-office/project-memory-acceptance.test.ts`: ba scenario (form state/focus, API transaction, job idempotency), mỗi cái đi hết candidate, duyệt, áp patch tay, task sau chọn đúng entry; chưa tích hợp, bị từ chối, tag khác hoặc project khác thì không có entry.

## Chưa làm

Kiểm panel trên trình duyệt thật (bàn phím, đổi project nhanh, 409) và chọn project pilot cùng người duyệt: cần người dùng đăng nhập admin và quyết định.
