# Phần 5: Kiến trúc và Performance

Monorepo Turborepo, ranh giới package, ESM/CJS, Tree-shaking, Bundle Budget, RSC hydration và Semantic Versioning.

> **Thời gian:** Tuần 11–13

## Mục tiêu

- Thiết lập cấu trúc Monorepo chuẩn bằng pnpm workspace và Turborepo, phân chia ranh giới các gói: `tokens`, `primitives`, `react`, `icons`.
- Cấu hình xuất khẩu gói hiện đại: `exports` trong `package.json`, phân tách ESM và CJS, cờ `sideEffects: false` hỗ trợ Tree-shaking.
- Phân tích kích thước bundle (Bundle Analyzer) và thiết lập ngân sách kích thước (Bundle Budget) chặn đứng mã phình to trong CI.
- Tương thích với React Server Components (RSC) và tránh lỗi Hydration trong Next.js.
- Tự động hoá phát hành phiên bản: Semantic Versioning (SemVer) và công cụ Changesets.
- Tách các package: tokens, primitives, components trong một pnpm monorepo.
- Tạo pipeline GitHub Actions kiểm tra bundle budget và tự động phát hành qua Changesets.

## Kiến trúc Monorepo, Tree-shaking, Bundle Budget & Release Changesets

> **Thời lượng:** 4 giờ

Một lỗi kinh điển của các thư viện UI: Người dùng chỉ `import { Button }` nhưng bundler kéo theo toàn bộ 500 icon SVG và hàng chục component khác làm bundle tăng vọt 500KB. Nguyên nhân là do cấu trúc barrel file (`index.ts`) bừa bãi và thiếu khai báo `sideEffects`. Trong kiến trúc Monorepo chuyên nghiệp, ta tách biệt các gói nhỏ, build đa định dạng hỗ trợ cả Next.js và Vite, có CI tự động kiểm tra kích thước bundle theo từng commit.

### Danh mục trọng tâm
- [ ] pnpm workspace, Turborepo, ranh giới package
- [ ] ESM exports, peer dependencies, tree shaking
- [ ] Phân tích bundle, cách nạp CSS, code splitting
- [ ] SSR, ranh giới React Server Components, hydration
- [ ] Semantic Versioning, Changesets, tự động hóa release

### Ví dụ thực tế: Quy tắc Cấm Barrel Index trong Personal Workspace

Personal Workspace (`AGENTS.md` mục Commands): Nghiêm cấm sử dụng barrel file `index.ts`, mọi import đều phải dẫn trực tiếp đến file module cụ thể (ví dụ `@/modules/tasks/repository`). Điều này giúp Turbopack biên dịch siêu nhanh và triệt tiêu hoàn toàn nguy cơ kéo nhầm các dependency nặng vào client bundle.

### Điểm cốt lõi
- Barrel file là kẻ thù số một của hiệu năng build và khả năng tree-shaking.
- Changesets giúp nhiều lập trình viên cùng đóng góp tính năng mà không bị xung đột phiên bản hay quên ghi changelog.

### Cạm bẫy & Đánh đổi
- Khai báo sai `peerDependencies` dẫn đến việc ứng dụng của người dùng bị cài 2 bản React khác nhau trong `node_modules`, gây lỗi crash hook huyền bí.

## Monorepo Sẵn Sàng Production & CI Pipeline

> **Thời lượng:** 4 giờ

Hoàn thành kiến trúc kho mã nguồn monorepo sẵn sàng cho doanh nghiệp, đảm bảo các ứng dụng tiêu thụ có thể nạp components mượt mà ở cả môi trường SSR lẫn CSR.

### Điểm cốt lõi
- Kiến trúc Monorepo tốt giúp chia sẻ mã nguồn tức thì giữa các team mà không cần publish lên npm công khai ở từng lần sửa lỗi.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Tree Shaking & SideEffects Flag** | Kỹ thuật loại bỏ mã nguồn thừa khi đóng gói | Cơ chế bundler dựa trên cấu trúc tĩnh của ES Modules (import/export) để loại bỏ các hàm, component không được sử dụng khỏi bundle cuối cùng. Yêu cầu tránh dùng export default bừa bãi và khai báo `sideEffects: false` trong package.json. |

## Thực hành

### Sản phẩm bàn giao: Monorepo sẵn sàng production, có pipeline release
Kho mã nguồn Monorepo hoàn chỉnh cấu hình Turborepo, pnpm workspaces, changeset và bundle size guardrail.

## Kiểm tra tự đánh giá

1. Cấu hình trường `exports` trong `package.json` để hỗ trợ cả `import` (ESM) và `require` (CommonJS) kèm type definitions `.d.ts`.
2. Làm thế nào để phân phối CSS trong một package npm: nên đóng gói CSS đi kèm từng JS component hay xuất một file CSS riêng biệt?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 5: Kiến trúc và Performance (tuần 11–13))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 5: Kiến trúc và Performance (tuần 11–13) - Việc cần xong)
