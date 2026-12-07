# Phần 11: Luyện phỏng vấn

Khung phỏng vấn System Design 45–60 phút, kỹ năng trình bày suy nghĩ (think out loud), phỏng vấn thử (mock interview) và 3 câu chuyện STAR.

> **Thời gian:** Tuần 20

## Mục tiêu

- Làm chủ cấu trúc 4 bước của buổi phỏng vấn System Design: 1. Đặt câu hỏi làm rõ (5p) -> 2. Ước lượng tài nguyên (5p) -> 3. Thiết kế tổng thể High-Level (15p) -> 4. Đi sâu vào chi tiết & Đánh đổi (20p).
- Kỹ năng Think-out-loud: Vừa vẽ sơ đồ vừa giải thích tư duy mạch lạc.
- Chuẩn bị 3 câu chuyện kỹ thuật theo mô hình STAR (Situation, Task, Action, Result) về: 1. Một quyết định kiến trúc khó khăn; 2. Một sự cố production nghiêm trọng; 3. Dẫn dắt team kỹ thuật vượt qua xung đột.

## Quy trình Phỏng vấn 45–60 Phút & Phương pháp STAR

> **Thời lượng:** 4 giờ

Phỏng vấn System Design không phải là một bài kiểm tra trắc nghiệm tìm ra đáp án đúng duy nhất, mà là một cuộc trao đổi kỹ thuật mô phỏng cách hai kỹ sư cùng hợp tác giải quyết một bài toán phức tạp. Người phỏng vấn muốn thấy: Khả năng làm rõ yêu cầu mập mờ, tư duy có cấu trúc, cách bảo vệ quan điểm có cơ sở và thái độ cầu thị khi nhận phản hồi.

### Danh mục trọng tâm
- [ ] Quy trình 45–60 phút: hỏi làm rõ, ước lượng, thiết kế tổng thể, đi sâu, tổng kết
- [ ] Nói to khi vẽ; luyện bằng ghi âm hoặc nhờ AI đóng vai người phỏng vấn
- [ ] 3 buổi mock interview, ghi lại phần bị hỏi vặn và phần trả lời yếu
- [ ] Chuẩn bị 3 câu chuyện thật (STAR) về quyết định kỹ thuật, sự cố và dẫn dắt team
- [ ] Viết 1 bài hoặc làm 1 video giải thích một bài thiết kế (nối với youtube-channel/)

### Ví dụ thực tế: Câu chuyện STAR từ Personal Workspace

Ví dụ giả định để luyện STAR (cần thay bằng trải nghiệm và số đo thật khi phỏng vấn): Sự cố rò rỉ bộ nhớ khi render clip Remotion trên worker máy chủ cá nhân -> Hành động: Cách ly tiến trình con, gắn memory limit và timeout cho ffmpeg -> Kết quả: Hệ thống chạy liên tục 30 ngày không crash, giảm 60% thời gian xử lý video.

### Điểm cốt lõi
- Dành khoảng 5 phút đầu để làm rõ phạm vi và yêu cầu trước khi vẽ chi tiết; điều chỉnh theo thời lượng và hướng dẫn của người phỏng vấn.

### Cạm bẫy & Đánh đổi
- Bảo vệ thiết kế thiếu căn cứ khi người phỏng vấn đã gợi ý hoặc chỉ ra lỗ hổng; cần kiểm tra giả định, ghi nhận đánh đổi và điều chỉnh khi có bằng chứng.

## Kiểm tra tự đánh giá

1. Thực hiện 3 buổi Mock Interview ghi âm lại: nghe lại để đánh giá ngữ điệu, từ ngữ chuyên ngành và cách phân bổ thời gian.

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 11: Luyện phỏng vấn (tuần 20))

## Liên quan

- [Bài 14: Senior Frontend System Design & Engineering Leadership](/engineering-studio/lessons/14)
- [Bài 28: System Design at Scale](/engineering-studio/lessons/28)
- [Bài 30: Architecture Trade-offs & ADR](/engineering-studio/lessons/30)
