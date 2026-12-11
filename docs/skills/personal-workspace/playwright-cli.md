# playwright-cli

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/playwright-cli/`.
- Nguồn: [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli/tree/main/skills/playwright-cli) (Apache-2.0).
- Dùng để điều khiển trình duyệt bằng lệnh shell: mở trang, bấm, điền form, chụp snapshot/screenshot, xem console và request, mock API, ghi trace/video, sinh và sửa test Playwright.
- Ví dụ: “Mở app ở localhost:3000, thử luồng tạo task rồi chụp màn hình kết quả.”
- CLI đã ghim trong `personal-workspace/app` (devDependency `@playwright/cli`): sau `npm install`, chạy từ `app/` bằng `npx --no-install playwright-cli <lệnh>`. Bản global (`npm install -g @playwright/cli`) là tùy chọn, chỉ cài khi người dùng đồng ý.
- Rẻ token hơn Playwright MCP vì snapshot ghi ra file `.playwright-cli/`, agent chỉ đọc phần cần.
- Không gắn vào trình duyệt thật của người dùng (`attach --extension`, `--cdp`) khi chưa được yêu cầu; không commit file `state-save`, snapshot, trace.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
