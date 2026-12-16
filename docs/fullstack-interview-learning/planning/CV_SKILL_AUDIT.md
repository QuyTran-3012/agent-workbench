# CV Skill Audit

Nguồn: `Tran_Phu_Quy_Software_Engineer.pdf` (Summary, Technical Skills, Engineering Productivity, Experience, Languages). Dữ liệu máy đọc: `src/skills.json`.

- 68 mục: 45 skill từ Technical Skills (Data Visualization tách thêm amCharts 5 và ApexCharts) và 23 năng lực lấy từ Engineering Productivity, Experience, Languages.
- Có minh chứng dự án: 54; Chỉ có trong Technical Skills: 14.
- Skill "Chỉ có trong Technical Skills": không được nói là đã dùng ở dự án nào, trừ khi ứng viên tự bổ sung dữ kiện thật.

## Dữ kiện dự án (theo CV)

| Dự án | Thời gian | Bối cảnh | Vai trò | Team |
|---|---|---|---|---|
| Smart Hub | Jul 2025 to Apr 2026 | AI platform for interior design, Japan | Frontend and backend developer, frontend reviewer | 2 frontend, 2 backend, 2 QC |
| PIM | Oct 2024 to Mar 2025 | Product information management platform, Japan | Frontend and backend developer, reviewer | 4 frontend, 5 backend, 2 QC |
| Smart Exchange | Jan 2023 to present | Foreign exchange risk management SaaS for Japanese companies and banks | Frontend developer and reviewer | 4 frontend, 5 backend, 2 QC |
| DNA Explorer | Aug 2026 to Oct 2026 | Internal web tool that turns raw documents (PDF, DOCX) and source code into a business flow outline that BAs use with clients | CV không ghi riêng | CV không ghi |
| Attainia | Apr 2021 to Jan 2023 | Medical equipment planning platform | CV không ghi riêng (chức danh chung: Frontend Developer, TPS Software) | 6 frontend, 8 backend, 4 QC, 1 BA |
| Kardsys | Oct 2020 to Apr 2021 | Mobile money platform for US users | CV không ghi riêng | CV không ghi |

## Việc đã làm theo từng dự án (nguyên văn)

- **Smart Hub:** Set up the Next.js monorepo, with shared components, an API layer, and common styles reused across features, and reviewed frontend code. Built image-based product search end to end: the Next.js UI showing polygon detection results and the NestJS API behind it. Migrated the visual search backend from OpenSearch to Elasticsearch using AI coding agents with defined verification checks. Built a PDF quotation extraction interface that lets users review and edit extracted tables alongside the source document. Implemented image generation workflows for uploading floor plans, specifying furniture placement, and editing images with text prompts. Used AI coding agents to implement UI with MUI and Tailwind CSS, and reviewed the output.
- **PIM:** Built React screens for configuring web extraction schemas and testing extraction from PDF and web sources, with an embedded PDF viewer and product search. Extended NestJS ETL services to support the platform's product data workflows.
- **Smart Exchange:** Set up the initial frontend project structure. Develop the Vue 3 and TypeScript frontend, including amCharts dashboards with AI-vote forecast bands and saved settings per currency pair. Integrated the single sign-on portal, including password management, coordinated logout, and TOTP reset. Wrote Playwright end-to-end tests for member organization management.
- **DNA Explorer:** Added comment priorities, role-based permissions, assignees, and filters for the feedback workflow. Packaged the Node.js and PostgreSQL app with Docker Compose.
- **Attainia:** Built Vue and Vuex features for user management: role setup, department restrictions, and per-project permissions. Developed product catalog features, including SKU filters, item templates, product associations, and adding items to projects. Built requisition and invoice screens, with payment validation, shipping and billing details, and vendor fields. Extended the REST API for approval workflows: edit and delete validation, workflow substitution, and cancelling or archiving requisitions.
- **Kardsys:** Built Angular flows for domestic and international payments and for account funding via bank transfer, debit card, and payroll deposit.
- **TPS Software (chung, Oct 2020 to present):** Proposed and implemented the frontend architecture for Smart Exchange, Smart Hub, and internal tools, including technical and library decisions. Review and merge pull requests, estimate work in story points, and train new team members.
- **Engineering Productivity:** Turned the SDLC into an agentic development lifecycle (ADLC): each stage from requirements to final review has its own agent role, rules, memory, tool permissions, and human approval gate. Delegated coding to agents and reviewed every diff. Built Claude Code and Codex skills that generate test cases in the QC team's standard format and turn them into automated Jest tests. Write agent skills and local rules based on SonarQube and JavaScript/TypeScript style rules, shared company-wide or specific to a team. Write backend code with AI coding agents: study libraries, real production cases, and module, API, and database design to define agent coding skills and review the output.
- **Trước TPS:** High-tech Zone start-up project, Frontend Developer, Mar 2020 to Sep 2020 (web modules). Tepbac.com, Frontend Intern, Mar 2020 to Jun 2020 (Angular screens for an aquaculture management product).
- **Summary:** 6 years, B2B web applications, mostly Japanese clients; moved from Angular to Vue to React and Next.js; took on backend work with NestJS; about a year of agent-based frontend coding.

## Không có trong CV (chỉ được dạy như kiến thức bổ trợ)

Kubernetes, message broker cụ thể, GraphQL, ORM cụ thể, cloud provider, Redis, Pinia, Nx/Turborepo, CI provider cụ thể, tên model AI, thư viện PDF cụ thể, IdP cụ thể, kiến trúc backend và số liệu vận hành của mọi dự án.

## Bảng skill

| Skill | Nhóm | Mục CV | Dự án | Mức minh chứng | Bài | Ưu tiên |
|---|---|---|---|---|---|---|
| React | Frontend | Technical Skills + Experience | pim | Có minh chứng dự án | 2.1, 2.2, 2.3, 2.4, 2.5, 11.2 | P0 |
| Next.js | Frontend | Technical Skills + Experience | smart-hub | Có minh chứng dự án | 2.6, 2.7, 11.1 | P0 |
| Vue 3 | Frontend | Technical Skills + Experience | smart-exchange, attainia | Có minh chứng dự án | 3.1, 3.2, 3.3, 11.3, 11.5 | P0 |
| Vuex | Frontend | Technical Skills + Experience | attainia | Có minh chứng dự án | 3.3, 11.5 | P1 |
| Vuetify | Frontend | Technical Skills | - | Chỉ có trong Technical Skills | 3.3 | P1 |
| Angular | Frontend | Technical Skills + Experience | kardsys | Có minh chứng dự án | 3.4, 11.5 | P1 |
| TypeScript | Frontend | Technical Skills + Experience | smart-exchange | Có minh chứng dự án | 1.6, 11.3 | P0 |
| JavaScript | Frontend | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 1.1, 1.2, 1.3, 1.4, 1.5, 7.1, 8.4 | P0 |
| HTML | Frontend | Technical Skills | - | Chỉ có trong Technical Skills | 6.6, 7.1 | P2 |
| CSS/SCSS | Frontend | Technical Skills | - | Chỉ có trong Technical Skills | 6.6, 7.1 | P2 |
| React Server Components | Frontend | Technical Skills | - | Chỉ có trong Technical Skills | 2.6, 2.7 | P0 |
| Redux Toolkit | Frontend | Technical Skills | - | Chỉ có trong Technical Skills | 2.4 | P1 |
| Frontend Architecture | Engineering Practices | Technical Skills + Experience | smart-exchange, smart-hub | Có minh chứng dự án | 6.1, 11.3, 11.6 | P0 |
| Component-based Design | Engineering Practices | Technical Skills + Experience | smart-hub | Có minh chứng dự án | 2.3, 3.2, 6.3, 6.5 | P1 |
| Design Patterns | Engineering Practices | Technical Skills | - | Chỉ có trong Technical Skills | 6.2 | P2 |
| Monorepo (pnpm workspaces) | Engineering Practices | Technical Skills + Experience | smart-hub | Có minh chứng dự án | 6.4, 11.1 | P0 |
| Data Visualization | Engineering Practices | Technical Skills + Experience | smart-exchange | Có minh chứng dự án | 7.4 | P2 |
| amCharts 5 | Engineering Practices | Technical Skills + Experience | smart-exchange | Có minh chứng dự án | 7.4, 11.3 | P0 |
| ApexCharts | Engineering Practices | Technical Skills | - | Chỉ có trong Technical Skills | 7.4 | P2 |
| E2E Testing | Engineering Practices | Technical Skills + Experience | smart-exchange | Có minh chứng dự án | 9.2 | P0 |
| Code Review | Engineering Practices | Technical Skills + Experience | smart-hub, engineering-productivity | Có minh chứng dự án | 9.5, 10.4 | P1 |
| Storybook | Engineering Practices | Technical Skills | - | Chỉ có trong Technical Skills | 6.5 | P2 |
| Design Tokens | Engineering Practices | Technical Skills | - | Chỉ có trong Technical Skills | 6.5 | P2 |
| Lighthouse | Engineering Practices | Technical Skills | - | Chỉ có trong Technical Skills | 7.2, 7.3 | P1 |
| Code Splitting | Engineering Practices | Technical Skills | - | Chỉ có trong Technical Skills | 7.3 | P1 |
| Agile/Scrum | Ways of Working | Technical Skills | - | Chỉ có trong Technical Skills | 10.5 | P2 |
| Estimation | Ways of Working | Technical Skills + Experience | - | Có minh chứng dự án | 10.5 | P2 |
| Technical Feasibility Analysis | Ways of Working | Technical Skills | - | Chỉ có trong Technical Skills | 10.5 | P2 |
| Mentoring | Ways of Working | Technical Skills + Experience | - | Có minh chứng dự án | 10.5, 11.6 | P0 |
| Node.js | Backend & Data | Technical Skills + Experience | dna-explorer | Có minh chứng dự án | 4.1, 4.2, 11.4 | P1 |
| NestJS | Backend & Data | Technical Skills + Experience | smart-hub, pim | Có minh chứng dự án | 4.3, 4.4, 4.6, 4.7, 5.6, 11.1, 11.2 | P0 |
| REST APIs | Backend & Data | Technical Skills + Experience | attainia | Có minh chứng dự án | 4.5, 4.6, 4.7, 8.1, 8.4, 11.5, 11.6 | P0 |
| PostgreSQL | Backend & Data | Technical Skills + Experience | dna-explorer | Có minh chứng dự án | 5.1, 5.2, 5.3, 11.4 | P0 |
| Elasticsearch | Backend & Data | Technical Skills + Experience | smart-hub | Có minh chứng dự án | 5.4, 5.5 | P0 |
| OpenSearch | Backend & Data | Technical Skills + Experience | smart-hub | Có minh chứng dự án | 5.5 | P1 |
| Claude Code | AI-assisted Development | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.1 | P1 |
| Codex | AI-assisted Development | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.1 | P1 |
| Agent Skills | AI-assisted Development | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.1, 10.3 | P1 |
| Multi-agent Workflows | AI-assisted Development | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.2 | P0 |
| Playwright | Testing & DevOps | Technical Skills + Experience | smart-exchange | Có minh chứng dự án | 9.2, 11.3 | P0 |
| Jest | Testing & DevOps | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 9.1, 10.4 | P1 |
| Docker | Testing & DevOps | Technical Skills + Experience | dna-explorer | Có minh chứng dự án | 9.3 | P1 |
| Git | Testing & DevOps | Technical Skills + Experience | - | Có minh chứng dự án | 9.4 | P2 |
| CI/CD | Testing & DevOps | Technical Skills | - | Chỉ có trong Technical Skills | 9.4 | P2 |
| SonarQube | Testing & DevOps | Technical Skills + Engineering Productivity | engineering-productivity | Có minh chứng dự án | 9.5 | P2 |
| SDLC/ADLC | AI-assisted Development | Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.2 | P0 |
| Agent rules, memory, tool permissions, human approval gate | AI-assisted Development | Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.3 | P1 |
| AI-generated Test Cases | AI-assisted Development | Engineering Productivity | engineering-productivity | Có minh chứng dự án | 10.4 | P1 |
| AI-assisted Backend Development | AI-assisted Development | Engineering Productivity | engineering-productivity | Có minh chứng dự án | 4.6, 10.4 | P1 |
| MUI | Frontend | Experience | smart-hub | Có minh chứng dự án | 6.6, 11.1 | P0 |
| Tailwind CSS | Frontend | Experience | smart-hub | Có minh chứng dự án | 6.6, 11.1 | P0 |
| Shared components, API layer, common styles | Engineering Practices | Experience | smart-hub | Có minh chứng dự án | 6.4 | P1 |
| Image-based Search, Polygon Detection UI | Project & Domain | Experience | smart-hub | Có minh chứng dự án | 11.1 | P0 |
| OpenSearch → Elasticsearch Migration | Backend & Data | Experience | smart-hub | Có minh chứng dự án | 5.5, 11.1 | P0 |
| PDF Extraction UI, PDF Viewer | Project & Domain | Experience | smart-hub, pim | Có minh chứng dự án | 11.1, 11.2 | P0 |
| AI Image Generation Workflow | Project & Domain | Experience | smart-hub | Có minh chứng dự án | 11.1 | P0 |
| Web Extraction Schema | Project & Domain | Experience | pim | Có minh chứng dự án | 5.6, 11.2 | P0 |
| ETL Services | Backend & Data | Experience | pim | Có minh chứng dự án | 5.6, 11.2 | P0 |
| Forecast bands, saved settings per currency pair | Project & Domain | Experience | smart-exchange | Có minh chứng dự án | 7.4, 11.3 | P0 |
| SSO, Password Management, Coordinated Logout | Project & Domain | Experience | smart-exchange | Có minh chứng dự án | 8.1, 8.2, 11.3 | P0 |
| TOTP Reset | Project & Domain | Experience | smart-exchange | Có minh chứng dự án | 8.2, 11.3 | P0 |
| Role, Department, Project-level Permission | Project & Domain | Experience | dna-explorer, attainia | Có minh chứng dự án | 8.3, 11.4, 11.5 | P1 |
| Docker Compose | Testing & DevOps | Experience | dna-explorer | Có minh chứng dự án | 9.3, 11.4 | P1 |
| Feedback Workflow, Business Flow Outline | Project & Domain | Experience | dna-explorer | Có minh chứng dự án | 11.4 | P1 |
| Approval Workflow, Requisition | Project & Domain | Experience | attainia | Có minh chứng dự án | 11.5 | P1 |
| Product Catalog | Project & Domain | Experience | attainia | Có minh chứng dự án | 11.5 | P1 |
| Payment Validation, Payment Flows | Project & Domain | Experience | attainia, kardsys | Có minh chứng dự án | 4.7, 11.5 | P1 |
| English (technical documents) | Ways of Working | Languages | - | Có minh chứng dự án | 11.6 | P0 |
