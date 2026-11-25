# Capstone 12 — Design System Dùng Chung cho 3 Ứng Dụng

Xây dựng hệ thống thiết kế hoàn chỉnh dùng chung cho AI Video Dashboard, Admin Panel và Customer Portal.

## Mục tiêu

- Xây dựng monorepo hoàn chỉnh gồm: apps (Storybook, Video Dashboard, Admin Panel, Customer Portal) và packages (tokens, primitives, react, icons, eslint-config).
- 15–20 components có tài liệu đầy đủ trong Storybook.
- Light/Dark và 2 brand theme khác nhau.
- Đạt chuẩn accessibility WCAG 2.2 AA có kiểm thử tự động.
- Thử thách cuối cùng: Đổi màu thương hiệu hoặc API của Button, nâng version các package, migrate cả 3 app mà không làm gãy bất kỳ bài test nào.

## Yêu cầu đề bài (Checklist)

- [ ] 15–20 component có tài liệu
- [ ] Light/Dark và hai brand theme
- [ ] Đánh giá accessibility theo WCAG 2.2 AA
- [ ] Unit, interaction, E2E và visual regression test
- [ ] Storybook và hướng dẫn sử dụng
- [ ] Baseline performance và ngân sách bundle
- [ ] Package exports, semantic versioning, changelog
- [ ] Migration plan, chính sách deprecation

## Tổng quan kiến trúc

Dự án Capstone kết hợp kỹ năng kiến trúc giao diện, đóng gói phần mềm và thiết kế khả năng mở rộng của một Senior Frontend Engineer. Bài tập yêu cầu bạn giải thích cách lãnh đạo và vận hành một nền tảng giao diện khi hướng tới quy mô hàng chục kỹ sư và hàng triệu người dùng cuối; việc hoàn thành bài tập chưa phải bằng chứng hệ thống đã phục vụ quy mô đó.

## Điểm cốt lõi

- Một hệ thống thiết kế thành công là khi các kỹ sư sản phẩm cảm thấy công việc của họ nhanh hơn, an tâm hơn và ít phải bận tâm về CSS lẻ tẻ.

## Cạm bẫy & Đánh đổi

- Cố gắng nhét logic nghiệp vụ của một app cụ thể vào trong component của design system dùng chung.

## Câu hỏi tự đánh giá

1. Thực hiện bài kiểm tra cuối: Đổi API của Button, chạy Changesets sinh changelog và migrate cả 3 ứng dụng mẫu.
