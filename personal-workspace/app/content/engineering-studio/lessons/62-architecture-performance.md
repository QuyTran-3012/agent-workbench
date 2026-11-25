# Phần 5: Kiến trúc và Performance

Monorepo Turborepo, ranh giới package, ESM/CJS, Tree-shaking, Bundle Budget, RSC hydration và Semantic Versioning.

> **Thời gian:** Tuần 11–13

## Mục tiêu

- Thiết lập cấu trúc Monorepo chuẩn bằng pnpm workspace và Turborepo, phân chia ranh giới các gói: `tokens`, `primitives`, `react`, `icons`.
- Cấu hình xuất khẩu gói hiện đại: `exports` trong `package.json`, phân tách ESM và CJS, khai báo `sideEffects` chính xác để hỗ trợ Tree-shaking; giữ lại các module có side effect như CSS hoặc polyfill.
- Phân tích kích thước bundle (Bundle Analyzer) và thiết lập ngân sách kích thước (Bundle Budget) chặn đứng mã phình to trong CI.
- Tương thích với React Server Components (RSC) và tránh lỗi Hydration trong Next.js.
- Tự động hoá phát hành phiên bản: Semantic Versioning (SemVer) và công cụ Changesets.
- Tách các package: tokens, primitives, components trong một pnpm monorepo.
- Tạo pipeline GitHub Actions kiểm tra bundle budget và tự động phát hành qua Changesets.

## Kiến trúc Monorepo, Tree-shaking, Bundle Budget & Release Changesets

> **Thời lượng:** 4 giờ

Một lỗi kinh điển của các thư viện UI: Người dùng chỉ `import { Button }` nhưng bundler kéo theo toàn bộ 500 icon SVG và hàng chục component khác làm bundle tăng vọt 500KB. Cần kiểm tra chuỗi re-export qua barrel file (`index.ts`), định dạng module, cấu hình bundler và khai báo `sideEffects` để tìm nguyên nhân. Barrel file không mặc nhiên vô hiệu hóa tree-shaking nếu bundler phân tích được ES Modules và side effect. Trong kiến trúc Monorepo chuyên nghiệp, ta tách biệt các gói nhỏ, build đa định dạng hỗ trợ cả Next.js và Vite, có CI tự động kiểm tra kích thước bundle theo từng commit.

### Danh mục trọng tâm
- [ ] pnpm workspace, Turborepo, ranh giới package
- [ ] ESM exports, peer dependencies, tree shaking
- [ ] Phân tích bundle, cách nạp CSS, code splitting
- [ ] SSR, ranh giới React Server Components, hydration
- [ ] Semantic Versioning, Changesets, tự động hóa release

### Ví dụ thực tế: Quy tắc Cấm Barrel Index trong Personal Workspace

Personal Workspace (`AGENTS.md` mục Commands): Nghiêm cấm sử dụng barrel file `index.ts`, mọi import đều phải dẫn trực tiếp đến file module cụ thể (ví dụ `@/modules/tasks/repository`). Điều này giúp giới hạn đồ thị import và giảm nguy cơ kéo dependency nặng vào client bundle. Vẫn cần kiểm tra ranh giới server/client và đo kết quả build thay vì coi import trực tiếp là bảo đảm tuyệt đối.

### Điểm cốt lõi
- Barrel file có thể mở rộng đồ thị import và làm tăng công việc của bundler. Đo bundle và xem chuỗi dependency để quyết định có cần tách điểm nhập hay không.
- Changesets giúp nhiều lập trình viên cùng đóng góp tính năng mà không bị xung đột phiên bản hay quên ghi changelog.

### Cạm bẫy & Đánh đổi
- Khai báo sai `peerDependencies` dẫn đến việc ứng dụng của người dùng bị cài 2 bản React khác nhau trong `node_modules`, có thể gây lỗi invalid hook call khó chẩn đoán.

## Monorepo Sẵn Sàng Production & CI Pipeline

> **Thời lượng:** 4 giờ

Hoàn thành kiến trúc kho mã nguồn monorepo sẵn sàng cho doanh nghiệp, kiểm chứng các ứng dụng tiêu thụ nạp component đúng ở cả SSR lẫn CSR, bao gồm ranh giới client và quá trình hydration.

### Điểm cốt lõi
- Kiến trúc Monorepo tốt giúp chia sẻ mã nguồn tức thì giữa các team mà không cần publish lên npm công khai ở từng lần sửa lỗi.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Tree Shaking & SideEffects Flag** | Kỹ thuật loại bỏ mã nguồn thừa khi đóng gói | Cơ chế bundler dựa trên cấu trúc tĩnh của ES Modules (import/export) để loại bỏ các hàm, component không được sử dụng khỏi bundle cuối cùng. Cần dùng đầu ra ES Modules mà bundler phân tích được và khai báo `sideEffects` đúng thực tế trong package.json. `export default` vẫn có thể được tree-shake; không gán `sideEffects: false` cho các file CSS hoặc polyfill cần chạy chỉ để tạo tác dụng phụ. |

## Thực hành

### Sản phẩm bàn giao: Monorepo sẵn sàng production, có pipeline release
Kho mã nguồn Monorepo hoàn chỉnh cấu hình Turborepo, pnpm workspaces, changeset và bundle size guardrail.

## Kiểm tra tự đánh giá

1. Cấu hình trường `exports` trong `package.json` để hỗ trợ cả `import` (ESM) và `require` (CommonJS) kèm type definitions `.d.ts`.
2. Làm thế nào để phân phối CSS trong một package npm: nên đóng gói CSS đi kèm từng JS component hay xuất một file CSS riêng biệt?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 5: Kiến trúc và Performance (tuần 11–13))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 5: Kiến trúc và Performance (tuần 11–13) - Việc cần xong)

## Liên quan

- [Bài 10: Frontend Architecture & Design Patterns](/engineering-studio/lessons/10): ranh giới module và dependency.
- [Bài 12: Advanced Frontend Systems](/engineering-studio/lessons/12): SSR, hydration và khả năng mở rộng frontend.
