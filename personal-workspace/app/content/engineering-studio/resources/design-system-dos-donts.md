# Phụ lục C: Bảng Do / Don't trong Design System

---

Bảng tổng hợp thực hành chuẩn mực nên làm và những sai lầm tai hại cần tránh tuyệt đối trong thiết kế hệ thống.

---

## Bảng Tổng Hợp: Những Điều Nên Làm & Điều Cần Tránh

> **Thời lượng:** 1 giờ

> **Nguồn:** design-system-senior-frontend-roadmap.md (## Phụ lục C: nên làm và nên tránh)

### Mục tiêu
- Nắm vững bảng đối chiếu các thực hành tốt nhất (Best Practices) và các phản mẫu (Anti-patterns) trong Design System.

Bảng tóm tắt các nguyên tắc cốt lõi: 1. Nên dùng Semantic tokens - Tránh hardcode màu vật lý trong component. 2. Ưu tiên Composition - Tránh quá nhiều boolean props. 3. Accessibility ngay từ đầu - Tránh chỉ sửa a11y khi QA báo lỗi. 4. Public API rõ ràng - Tránh export tùy tiện các utility nội bộ. 5. Test behavior - Tránh chỉ snapshot markup. 6. Đo performance - Tránh memo hóa mọi component một cách máy móc. 7. Versioning kèm migration - Tránh đổi API không báo trước. 8. Tài liệu đi cùng code - Tránh viết tài liệu sau khi release.

### Điểm cốt lõi
- Tài liệu đi cùng code là cách duy nhất để tài liệu không bị lỗi thời (stale docs).

### Câu hỏi tự đánh giá
1. Kiểm tra lại toàn bộ component bạn đã xây dựng xem có vi phạm bất kỳ điều nào trong cột Tránh (Don't) không.
