Khi một import chạy được ở máy dev nhưng hỏng trong bản deploy, bạn sẽ kiểm tra manifest, workspace link hay nội dung gói trước? Bài này đi từ đồ thị dependency đến những file mà Node thực sự tìm thấy. Mốc để kể về kinh nghiệm là việc thiết lập Next.js monorepo ở Smart Hub, có shared components, API layer và common styles dùng lại giữa các feature. Xem bài 11.1 để luyện phần kể về dự án.

## objectives

- Vẽ được chiều phụ thuộc giữa app, UI package và API client trong một workspace.
- Giải thích được content-addressable store, virtual store, symlink và giới hạn của layout isolated.
- Dự đoán được việc cài và đóng gói với `workspace:*`, `workspace:^` và `catalog:`.
- Chọn được `dependencies`, `devDependencies` hoặc `peerDependencies` dựa trên nơi package chạy và ai cung cấp dependency.
- Tái hiện được lỗi import chạy nhờ dependency ở root và kiểm chứng package từ tarball trong consumer riêng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| monorepo | /ˈmɑnoʊˌrɛpoʊ/ | repo nhiều dự án | Nhiều app hoặc package cùng nằm trong một repo Git |
| workspace | /ˈwɝkˌspeɪs/ | không gian làm việc | Tập package mà package manager quản lý cùng nhau |
| manifest | /ˈmænəˌfɛst/ | bản khai | `package.json` khai danh tính, dependency, entry point và script của package |
| content-addressable store | /ˈkɑntɛnt əˈdrɛsəbəl stɔr/ | kho định danh theo nội dung | Dùng hash nội dung để lưu và dùng lại file package |
| virtual store | /ˈvɝtʃuəl stɔr/ | kho ảo | Với layout mặc định, `node_modules/.pnpm` chứa các bản package theo đồ thị đã phân giải |
| symbolic link | /sɪmˈbɑlɪk lɪŋk/ | liên kết tượng trưng | Trỏ đường dẫn dependency đến package đã được bố trí |
| hard link | /ˈhɑrd lɪŋk/ | liên kết cứng | Cho nhiều tên file tham chiếu cùng dữ liệu file trên một hệ thống tập tin |
| phantom dependency | /ˈfæntəm dɪˈpɛndənsi/ | phụ thuộc không khai báo | Package import được nhờ cấu trúc cài đặt xung quanh |
| peer dependency | /ˈpɪr dɪˈpɛndənsi/ | phụ thuộc đồng cấp | Library khai dải phiên bản tương thích của dependency mà host cung cấp |
| catalog | /ˈkætəˌlɔɡ/ | danh mục phiên bản | Tập dải phiên bản dùng lại trong các manifest ở workspace |
| lockfile | /ˈlɑkˌfaɪl/ | tệp khóa | Ghi graph đã resolve, gồm phiên bản và ngữ cảnh peer khi cần |
| tarball | /ˈtɑrˌbɔl/ | gói nén tar | Artifact dùng để kiểm tra file và manifest mà consumer thực sự nhận |

## fundamentals

### WHAT: Một repo, nhiều manifest và nhiều đường phát hành

Monorepo tổ chức nhiều dự án trong một repo Git. Với pnpm 10, `pnpm-workspace.yaml` đánh dấu root và liệt kê glob chọn package. `apps/web` có thể dùng `packages/ui`, `packages/api-client` và `packages/styles` qua tên package. Mỗi package có manifest riêng. App gọi API qua client, còn UI dùng chung có thể nhận dữ liệu qua props. Khi cần bàn sâu về ranh giới giữa feature và lớp dùng chung, xem bài 6.1 và 6.3. [pnpm 10, Workspace](https://pnpm.io/10.x/workspaces)

### WHY: Thấy thay đổi xuyên package ngay trong cùng một pull request

Nếu UI package đổi entry point, cùng một pull request có thể sửa consumer, cập nhật lockfile và chạy kiểm tra trên cả hai. App vẫn có thể build và deploy riêng khi artifact mang đủ dependency của nó. Chi phí tăng ở phần xác định package nào cần chạy lại, quyền sở hữu package và phối hợp thay đổi API dùng chung. Một lần đổi lockfile có thể liên quan đến nhiều consumer.

### HOW: Khai cạnh phụ thuộc và giao diện ở đúng chỗ

- App khai `"@demo/ui": "workspace:^"` để buộc pnpm lấy package local theo tên. Cả `workspace:*` và `workspace:^` đều lấy bản local. Khi pack, `workspace:*` chuyển thành phiên bản chính xác của package đích, còn `workspace:^` chuyển thành dải caret của bản đó. Một dải tường minh như `workspace:^2.0.0` đòi hỏi phiên bản local thỏa dải ngay lúc cài.
- Đặt dải phiên bản của thư viện dùng lặp lại ở `catalog` mặc định hoặc `catalogs` có tên. Mỗi package vẫn phải khai nó trong `dependencies`, `devDependencies`, `optionalDependencies` hoặc `peerDependencies` tùy vai trò. Catalog cung cấp dải, còn lockfile lưu kết quả resolve.
- Giữ public API của shared package trong `exports`. Quyết định consumer nhận source để bundler biên dịch hay nhận `dist` đã build. Cách thứ hai cần thứ tự build và kiểm tra file trong artifact. Alias trỏ thẳng tới source trong bundler của app có thể che lỗi package, nên thử import bằng một consumer tối thiểu. [pnpm 10, Catalogs](https://pnpm.io/10.x/catalogs), [Node.js 22, Package entry points](https://nodejs.org/docs/latest-v22.x/api/packages.html#package-entry-points)

### Khi nào dùng, khi nào không

Workspace hợp khi các app thường đổi cùng shared contract, cùng đội review và muốn thử thay đổi chéo package trước khi merge. Với nhiều repo cần quyền truy cập tách biệt hoặc chu kỳ release độc lập, phát hành package có version cho từng consumer có thể đơn giản hơn. Một component nội bộ chỉ dùng ở một feature có thể ở lại feature cho tới khi cần một giao diện dùng chung ổn định.

### Hiểu lầm thường gặp

- Monorepo cho biết code nằm ở đâu. Task runner như Nx hoặc Turborepo bổ sung orchestration và cache task khi cấu hình. Đây là kiến thức bổ trợ phỏng vấn.
- `dependencies` thuộc package cần thư viện lúc chạy. `devDependencies` phục vụ build, lint hoặc test ở môi trường phát triển. Nếu app cần một package lúc chạy và artifact còn import tên package đó, package ấy phải có mặt trong môi trường runtime.
- Nếu UI cần dùng cùng React với host, khai React là peer và để app cung cấp một phiên bản tương thích. UI có thể thêm React vào devDependencies để test riêng. Một thư viện format nội bộ mà UI trực tiếp dùng thường là dependency thường, vì host không cần chia sẻ instance với UI.

## internals

Giả sử `apps/web` dùng UI local và trực tiếp khai `clsx` qua catalog. UI cũng khai `clsx` nếu code của UI import nó. Các ví dụ dùng pnpm 10 với `nodeLinker: isolated` và Node theo realpath mặc định.

| Bước | Việc pnpm hoặc Node làm | Có thể kiểm ở đâu |
|---|---|---|
| 1. Tìm package | pnpm đọc glob workspace và mỗi manifest. Spec `workspace:` giới hạn mục tiêu vào workspace. Spec `catalog:` lấy dải đã khai cho đúng tên | `pnpm-workspace.yaml`, `package.json` |
| 2. Resolve graph | pnpm chọn phiên bản theo spec và lockfile, rồi resolve các peer theo ngữ cảnh consumer. Một version UI từ registry có thể có nhiều snapshot nếu bộ peer khác nhau | `importers` và `snapshots` trong `pnpm-lock.yaml` |
| 3. Dùng lại nội dung | File từ các package registry được lưu theo hash trong content-addressable store. Hai version có file giống nhau có thể dùng lại cùng dữ liệu | `pnpm store path` chỉ ra store đang dùng |
| 4. Tạo layout | Với cấu hình mặc định, file package registry hiện diện trong `node_modules/.pnpm`. Symlink nối dependency direct từ importer và nối các dependency cần thiết quanh mỗi package. Dependency `workspace:` thông thường link tới thư mục workspace | Xem realpath của từng package và cây `node_modules` |
| 5. Resolve import | Node tìm package từ vị trí module đang import và lần ra các `node_modules` cha khi cần. Sau khi tìm thấy package, `exports` giới hạn các entry point nếu được khai | `createRequire` từ module cần kiểm hoặc `import.meta.resolve` trong ESM |

Layout isolated giới hạn các dependency bắc cầu xuất hiện ở `node_modules` công khai. pnpm 10 mặc định vẫn hoist ẩn vào `.pnpm/node_modules`, nơi các package trong virtual store có thể tìm thấy dependency không khai báo. Code trong workspace cũng có thể thấy dependency đặt ở `node_modules` của root do Node đi lên thư mục cha. `publicHoistPattern` có thể đưa một số dependency ra root, còn `shamefullyHoist` mở rộng việc đó cho mọi dependency. Để bắt phantom dependency, so từng import với manifest của chính package chứa import và thử consumer ngoài workspace. [pnpm 10, Symlinked node_modules](https://pnpm.io/10.x/symlinked-node-modules-structure), [pnpm 10, Dependency Hoisting Settings](https://pnpm.io/10.x/settings#dependency-hoisting-settings), [pnpm 10, How peers are resolved](https://pnpm.io/10.x/how-peers-are-resolved)

### Mô hình đơn giản hóa và implementation thực tế

Khi vẽ nhanh, dùng hai mũi tên: importer → package, package → dependency của nó. Content store giữ dữ liệu file để dùng lại. Virtual store biểu diễn cách lắp file và các cạnh của một lần cài. Tùy `packageImportMethod` và filesystem, pnpm 10 có thể đưa file từ store vào virtual store bằng clone, hard link hoặc copy. Symlink nối các đường dẫn trong layout. Peer context có thể tách một package version thành nhiều bản trên layout dù nội dung file dùng lại được. Các chi tiết này thuộc implementation pnpm. Node quyết định cách phân giải tên khi chạy, còn semver và các protocol trong manifest được xử lý ở bước cài. [pnpm 10, packageImportMethod](https://pnpm.io/10.x/settings#packageimportmethod), [Node.js 22, Modules](https://nodejs.org/docs/latest-v22.x/api/modules.html#loading-from-node_modules-folders)

## workflow

```flow
title: Lần một import từ app đến artifact
Tìm importer | Ghi file chứa import và manifest của package sở hữu file đó.
Đọc spec | Xem tên dependency, loại khai báo và dải phiên bản đã yêu cầu.
Đối chiếu lockfile | Xem package được resolve từ workspace hay registry và peer nào được ghép.
Kiểm tra realpath | Resolve từ đúng importer để phát hiện đường đi nhờ node_modules ở root.
Thử consumer riêng | Cài artifact ngoài workspace và gọi public API mà app sẽ dùng.
```

Đọc từ bước đầu rồi dừng ở nơi kết quả lệch kỳ vọng. Nếu pnpm báo lỗi ngay lúc resolve `workspace:`, kiểm tên, glob và range trước. Nếu cài được nhưng import subpath lỗi, xem `exports` và tarball. Nếu package resolve được từ thư mục root, vẫn cần lặp phép đo từ file gọi trong app hoặc library vì điểm xuất phát ảnh hưởng kết quả.

## code

### Ví dụ 1: Link một UI package thật vào hai thư mục có manifest riêng

Trong thư mục trống, chạy `npm init -y` để tạo manifest ở root rồi đặt các file dưới đây. Ví dụ dùng pnpm 10, một app và một thư viện thuần JS để nhìn rõ điểm phân giải.

`pnpm-workspace.yaml`

```yaml
packages:
  - apps/*
  - packages/*
```

`packages/ui/package.json`

```json
{
  "name": "@demo/ui",
  "version": "1.2.0",
  "exports": "./index.mjs"
}
```

`apps/web/package.json`

```json
{
  "name": "@demo/web",
  "version": "1.0.0",
  "private": true,
  "dependencies": { "@demo/ui": "workspace:^" }
}
```

`packages/ui/index.mjs` và `apps/web/check.mjs` lần lượt chứa các dòng sau.

```js
export const badgeLabel = (count) => `${count} drafts`;
```

```js
import { badgeLabel } from "@demo/ui";
console.log(badgeLabel(3));
```

```bash
pnpm install
pnpm --filter @demo/web exec node check.mjs
```

Kết quả là `3 drafts`. pnpm tìm hai workspace member, nối dependency từ web tới UI local, rồi Node mở `index.mjs` theo `exports`. Nếu đóng gói app bằng `pnpm pack`, dependency đó trong manifest của tarball sẽ là `^1.2.0`.

**Lỗi thường gặp** Thêm workspace glob rồi kỳ vọng app tự thấy mọi package mà không khai dependency.

**Ứng dụng production** Đổi API component và cập nhật nơi gọi trong một pull request. Cú pháp `pnpm --filter '@demo/web...'` chọn app cùng dependency workspace của nó. `pnpm --filter '...@demo/ui'` chọn UI cùng các consumer phụ thuộc vào UI. [pnpm 10, Filtering](https://pnpm.io/10.x/filtering)

### Ví dụ 2: Dùng catalog ở hai vị trí của hợp đồng React

Tiếp tục từ workspace ở ví dụ 1. Thêm default catalog như sau.

```yaml
packages:
  - apps/*
  - packages/*
catalog:
  react: ^18.3.1
```

Thay manifest của `packages/ui` bằng block dưới. Thêm `"react": "catalog:"` vào `dependencies` của `apps/web`, giữ khai báo `@demo/ui` đang có.

```json
{
  "name": "@demo/ui",
  "version": "1.2.0",
  "exports": "./index.mjs",
  "peerDependencies": { "react": "catalog:" },
  "devDependencies": { "react": "catalog:" }
}
```

Chạy `pnpm install` ở root, rồi vào `packages/ui` chạy `pnpm pack`. Trong `package/package.json` của tarball, cả hai chỗ khai React đều ghi `^18.3.1`. App lấy dải ở catalog để cung cấp React. UI khai dải tương thích cho consumer và có bản cài để phát triển tại chỗ. Nếu UI đã kiểm thử và hỗ trợ một dải rộng hơn dải dùng để phát triển, có thể khai peer range riêng.

**Lỗi thường gặp** Đổi range trong catalog rồi bỏ qua lockfile hoặc nghĩ mọi package dùng React tự động nhận thay đổi. Chỉ manifest có tham chiếu catalog tương ứng mới nhận range đó.

**Ứng dụng production** Dùng catalog mặc định cho phiên bản chủ lực. Khi cần nâng theo đợt, named catalog như `catalog:react19` cho phép một nhóm consumer chuyển trước sau khi kiểm tương thích.

### Ví dụ 3: Kiểm chứng Node tìm được phantom dependency ở thư mục cha

Block dựng một package giả trong root `node_modules` rồi resolve từ `apps/web`. Dùng resolver thật của Node. Fixture chỉ tái hiện đường tra tên, phần cài đặt không cần pnpm hay registry.

```js run
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "workspace-"));
try {
  const app = join(root, "apps", "web");
  const rootDependency = join(root, "node_modules", "formatter-demo");
  mkdirSync(app, { recursive: true });
  mkdirSync(rootDependency, { recursive: true });
  const manifest = { name: "web", dependencies: {} };
  writeFileSync(join(app, "package.json"), JSON.stringify(manifest));
  writeFileSync(join(rootDependency, "index.cjs"), "exports.label = 'from root';");
  writeFileSync(join(rootDependency, "package.json"), '{"main":"index.cjs"}');

  const resolveFromApp = createRequire(join(app, "entry.cjs"));
  console.log("declared:", Object.hasOwn(manifest.dependencies, "formatter-demo"));
  console.log("loaded:", resolveFromApp("formatter-demo").label);
} finally {
  rmSync(root, { recursive: true, force: true });
}
```
```output
declared: false
loaded: from root
```

`createRequire` bắt đầu từ đường dẫn entry của app. Nó dò các thư mục cha và thấy package ở root. Manifest của app không quyết định việc loader có được tra tên đó hay không.

**Lỗi thường gặp** Dùng phiên Node mở ở root để kết luận mọi package con resolve cùng một đường dẫn.

**Ứng dụng production** Khi tách app khỏi workspace, tạo smoke test chạy đúng file entry trong artifact. Đối chiếu từng dependency runtime với manifest của package import trước khi sửa cài đặt.

## comparison

| Lựa chọn | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| `workspace:*` | Bắt buộc package local, khi pack sinh phiên bản chính xác | Consumer của bản phát hành cần đúng version đó, tăng số lần cập nhật khi release riêng | Package nội bộ thường phát hành cùng nhau |
| `workspace:^` | Bắt buộc package local, tarball khai dải caret để consumer nhận bản tương thích theo semver | Cần giữ quy ước semver, đặc biệt lúc thay đổi API giữa các app | Package có release riêng và contract công khai |
| `catalog:` | Một chỗ quản lý dải version của thư viện dùng lặp lại | Đổi catalog có thể ảnh hưởng nhiều manifest, cần kiểm graph và lockfile | Đồng bộ dependency theo nhóm consumer |
| Dải semver trực tiếp | Đọc manifest là biết chính sách version riêng của package | Nhiều manifest có thể lệch dải theo thời gian | Package cần dải khác hoặc được duy trì độc lập |

## questions

### Q: Monorepo là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: monorepo | project: -

**Ngắn:** Monorepo là một repo chứa nhiều app hoặc package. Cái lợi là có thể sửa shared package và app dùng nó trong cùng một pull request. Nếu mỗi app deploy riêng, tôi sẽ nhìn manifest và bước build của từng app để biết nó cần mang theo gì.

**Sâu:** Với pnpm, workspace tập hợp các package để cài và liên kết qua manifest. Có thể dùng một lockfile chung khi bật `sharedWorkspaceLockfile`, mặc định của pnpm 10. **Bẫy follow-up.** Cùng repo vẫn có thể release riêng. Điều kiện là pipeline build đúng graph và tạo artifact đủ dependency.

### Q: pnpm khác npm ở điểm nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: monorepo | project: -

**Ngắn:** Với pnpm, tôi chú ý hai điểm. Nó dùng store theo nội dung để tái sử dụng file, rồi dùng các link để thể hiện graph cài đặt. Layout isolated mặc định làm code app ít vô tình nhìn thấy dependency bắc cầu hơn cây đã hoist công khai.

**Sâu:** npm cũng có cache và workspace. Khác biệt đang nói nằm ở cách pnpm đưa nội dung đã tải vào virtual store và bố trí đường dẫn nhìn thấy từ importer. **Bẫy follow-up.** Cài cùng version hai lần chưa chắc chỉ có một package instance khi chạy. Nếu ngữ cảnh peer khác nhau thì đường resolve có thể khác.

### Q: Peer dependency là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: monorepo, shared-layer | project: -

**Ngắn:** Peer dependency là lời khai rằng library cần dùng một dependency tương thích trong môi trường của consumer. Ví dụ UI cần dùng React mà app đang render. Tôi khai dải mà UI hỗ trợ và chọn version rõ ràng ở app.

**Sâu:** pnpm 10 mặc định có `autoInstallPeers` cho peer bắt buộc còn thiếu. Khi các yêu cầu của peer xung đột, pnpm không tự chọn một bản thay người dùng. Có thể dùng `strictPeerDependencies: true` để biến peer thiếu hoặc không hợp lệ còn tồn tại thành lỗi cài. **Bẫy follow-up.** Peer range mô tả tính tương thích. Muốn kiểm cùng React instance thì đo đường resolve và xem bundler có đưa thêm một bản React vào bundle hay không. [pnpm 10, Peer Dependency Settings](https://pnpm.io/10.x/settings#peer-dependency-settings)

### Q: workspace protocol dùng để làm gì?
> type: mechanism | difficulty: middle | priority: P1 | skills: monorepo | project: -

**Ngắn:** Tôi dùng `workspace:` để buộc pnpm lấy package local. Nếu không tìm thấy package local phù hợp, install báo lỗi. Khi pack, pnpm đổi spec đó thành dependency spec mà consumer bên ngoài có thể cài.

**Sâu:** `workspace:^` trên UI version `1.2.0` ra `^1.2.0`, còn `workspace:*` ra `1.2.0`. `workspace:^2.0.0` viết sẵn một dải nên local `1.2.0` không thỏa. **Bẫy follow-up.** Pack viết lại spec trong manifest, còn các package phụ thuộc phải được phân phối riêng. Nếu consumer cài từ registry, registry phải có bản thỏa spec.

### Q: Phantom dependency là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: monorepo | project: -

**Ngắn:** Đó là package mình import được dù manifest của package đang gọi chưa khai nó. Thường là do một thư mục cha hoặc cơ chế hoist làm tên đó lộ ra. Tôi sẽ kiểm tra từ file đang import thay vì chạy thử ở root.

**Sâu:** Ngay với `nodeLinker: isolated`, root `node_modules` vẫn nằm trên đường Node đi lên từ `apps/web`. Dependency ở root có thể biến mất khi deploy app riêng. **Bẫy follow-up.** Nếu dependency thường chỉ đứng trong `devDependencies` nhưng app deploy giữ import runtime, cài production-only vẫn có thể làm lỗi lộ ra dù tên đã xuất hiện trong manifest.

### Q: Nếu hai app dùng hai dải React, catalog hay peer sẽ quyết định bản nào?
> type: follow-up | difficulty: middle | priority: P1 | skills: monorepo | project: -

**Ngắn:** Catalog cho biết từng app yêu cầu dải nào. Peer của UI cho biết nó hỗ trợ những bản React nào. Muốn biết bản nào được dùng thật, tôi xem graph đã resolve rồi kiểm từ app nếu còn nghi ngờ.

**Sâu:** Cùng một library đã đóng gói có thể xuất hiện ở nhiều peer context. Hai app render độc lập có thể dùng hai version tương thích với library. **Bẫy follow-up.** Nếu UI workspace đang được link thẳng tới source, cách phân giải từ chính thư mục source và devDependency của UI cũng đáng kiểm. Dùng tarball để kiểm hợp đồng phân phối riêng với cách dev trong workspace.

### Q: pnpm báo cùng một version của UI hai lần trong lockfile, có cần ép dedupe không?
> type: mechanism | difficulty: senior | priority: P1 | skills: monorepo | project: -

**Ngắn:** Tôi sẽ mở phần snapshot để xem hai bản có ghép với bộ peer khác nhau không. Nếu mỗi consumer cần một bộ tương thích riêng, hai snapshot có thể là kết quả đúng. Tôi chỉ đồng bộ dải sau khi kiểm được các consumer chạy chung một bộ.

**Sâu:** Với peer, pnpm cần biểu diễn cả phiên bản package và dependencies thực tế trong ngữ cảnh đó. Gộp số version nhìn thấy trong log chưa trả lời được câu hỏi này. **Bẫy follow-up.** Số snapshot là thông tin graph, còn lượng dữ liệu dùng trên đĩa chịu ảnh hưởng của content-addressable store và cách import file.

### Q: Một shared UI package nên export gì?
> type: practical | difficulty: middle | priority: P1 | skills: shared-layer, monorepo | project: smart-hub

**Ngắn:** Ở Smart Hub tôi thiết lập monorepo Next.js có shared components, API layer và common styles. Nếu phải thiết kế public API của một package, tôi sẽ export các entry point mà consumer cần và kiểm chúng từ một app nhỏ dùng đúng manifest.

**Sâu:** Ví dụ `@demo/ui` cho component, `@demo/ui/styles.css` cho CSS nếu UI chủ ý phân phối CSS riêng. Đường dẫn cần xuất hiện trong `exports` và file phải có trong artifact. **Bẫy follow-up.** Thêm subpath vào `exports` vẫn hỏng nếu bước build hoặc trường `files` bỏ file đích. Xem bài 6.3 cho giao diện component dùng lại.

### Q: Frozen install báo lockfile lệch sau khi sửa catalog, xử lý thế nào?
> type: production | difficulty: middle | priority: P1 | skills: monorepo | project: -

**Ngắn:** Tôi sẽ xác nhận CI và máy dev dùng cùng phiên bản pnpm, rồi cài lại ở môi trường phát triển để cập nhật lockfile. Sau đó tôi xem diff của các importer bị ảnh hưởng và chạy lại frozen install trên cây sạch.

**Sâu:** `pnpm install --frozen-lockfile` dùng lockfile sẵn có và lỗi nếu cần cập nhật nó. Chính sách CI này làm thay đổi graph hiện ra trong pull request. **Bẫy follow-up.** Frozen install thành công mới xác nhận bước cài. Nó chưa kiểm CSS có trong tarball hay runtime resolve đúng entry point. [pnpm 10, Install](https://pnpm.io/10.x/cli/install#--frozen-lockfile)

### Q: Shared API client được dùng bởi hai app, làm sao chọn phạm vi test sau khi đổi contract?
> type: production | difficulty: middle | priority: P1 | skills: shared-layer, monorepo | project: -

**Ngắn:** Tôi sẽ chạy kiểm tra của API client trước rồi kiểm các app phụ thuộc vào nó. Ví dụ nếu response có thể trả một mã lỗi mới, tôi sẽ thử cả cách client chuyển lỗi và cách từng app hiển thị hoặc xử lý lỗi đó.

**Sâu:** Từ graph manifest, filter `...@demo/api-client` chọn package đó và dependents. Mỗi consumer cần script kiểm tương ứng. **Bẫy follow-up.** Consumer dùng alias trỏ thẳng source mà bỏ dependency trong manifest sẽ vắng khỏi graph này. Sửa cạnh phụ thuộc trước khi tin kết quả lọc.

## cases

### Case: Gói format chỉ tìm thấy dependency khi chạy trong workspace
> group: reliability | tech: monorepo | priority: P1 | project: -

#### Scenario
Case minh họa: `@demo/format` import `is-number`. Root cài thư viện này cho một tác vụ riêng, còn bản phân phối chỉ gồm tarball của `@demo/format`.

#### Symptom
`node index.mjs` trong workspace in `true`. Chạy entry đã cài từ tarball bên ngoài workspace ném `ERR_MODULE_NOT_FOUND`.

#### Root Cause
Node tại workspace lần lên root và tìm được thư viện. Manifest của `@demo/format` thiếu dependency runtime nên consumer sạch không cài thư viện đó.

#### Reproduction
Tạo workspace như ví dụ 1, chỉ cần glob `packages/*`. Đặt manifest bên dưới và `index.mjs` vào `packages/format`. File entry gồm `import isNumber from "is-number";` và `console.log(isNumber("42"));`. Ở root chạy `pnpm add -w is-number@7.0.0`. Từ package chạy `node index.mjs` rồi `pnpm pack`. Ở thư mục mới nằm ngoài workspace, chạy `npm init -y` và `pnpm add` với đường dẫn tuyệt đối của tarball. Chạy `node node_modules/@demo/format/index.mjs`. Sau khi sửa manifest, chạy lại `pnpm install` và `pnpm pack`, rồi lặp phép thử ở consumer sạch khác. Bản sau in `true`.

#### Debugging
Thêm `console.log(import.meta.resolve("is-number"))` trước bước thử logic trong workspace để thấy đường đã resolve. Mở manifest nằm trong tarball để xác nhận consumer nhận khai báo nào.

#### Tools
Node.js 22, `pnpm pack`, `pnpm why is-number` tại workspace, công cụ `tar` để đọc artifact.

#### Solution
Khai `is-number` trong `dependencies` của đúng package có import runtime.

#### Code Before
```json
{
  "name": "@demo/format",
  "version": "1.0.0",
  "exports": "./index.mjs"
}
```

#### Code After
```json
{
  "name": "@demo/format",
  "version": "1.0.0",
  "exports": "./index.mjs",
  "dependencies": { "is-number": "7.0.0" }
}
```

#### Trade-off
Khai đúng dependency làm graph phân phối phản ánh chi phí thật của thư viện. Nếu chức năng rất nhỏ, sau khi sửa có thể đánh giá có cần giữ dependency này hay không dựa trên hợp đồng đầu vào cần hỗ trợ.

#### Prevention
Kiểm tra import và manifest theo từng package. Thêm phép thử cài tarball vào consumer nằm ngoài workspace nếu package dự kiến được phân phối.

#### Interview Answer
Nếu ở repo chạy được còn bản đóng gói lỗi, tôi sẽ resolve từ file đang import rồi kiểm manifest trong tarball. Ở đây workspace root che mất một khai báo thiếu. Tôi sẽ khai dependency tại package dùng nó và thử cài lại ở thư mục sạch.

### Case: App chạy bản registry thay vì package local đang sửa
> group: architecture | tech: monorepo | priority: P1 | project: -

#### Scenario
Case minh họa: Một workspace thử fork `is-number` dưới cùng tên. Cấu hình ghi `linkWorkspacePackages: false` và app cần chạy bản local để thử hành vi mới.

#### Symptom
Sửa entry của fork không làm kết quả kiểm tra đổi. App vẫn in `registry` theo phép thử bên dưới.

#### Root Cause
`"7.0.0"` là spec registry thông thường trong cấu hình này. `linkWorkspacePackages: false` để các liên kết local được yêu cầu tường minh qua `workspace:`.

#### Reproduction
Dùng glob `apps/*` và `packages/*` như ví dụ 1, thêm `linkWorkspacePackages: false` vào workspace YAML. Trong `packages/number/package.json` khai `{"name":"is-number","version":"7.0.0","exports":"./index.mjs"}` và trong entry viết `export default "local";`. Trong `apps/web/check.mjs` viết `import value from "is-number";` rồi `console.log(typeof value === "function" ? "registry" : value);`. Bản trước dùng registry có `is-number@7.0.0`. Chạy `pnpm install` rồi `pnpm --filter @demo/web exec node check.mjs`. Lặp lại sau khi sửa để thấy `local`.

#### Debugging
So mục `apps/web` trong lockfile trước và sau. `import.meta.resolve("is-number")` trong app cho thấy đường dẫn đổi từ virtual store sang package local.

#### Tools
pnpm 10, Node.js 22 và diff `pnpm-lock.yaml`.

#### Solution
Dùng `workspace:7.0.0` để buộc đúng version local. Khi app được pack, spec viết lại thành `7.0.0`.

#### Code Before
```json
{
  "name": "@demo/web",
  "version": "1.0.0",
  "private": true,
  "dependencies": { "is-number": "7.0.0" }
}
```

#### Code After
```json
{
  "name": "@demo/web",
  "version": "1.0.0",
  "private": true,
  "dependencies": { "is-number": "workspace:7.0.0" }
}
```

#### Trade-off
Spec exact buộc app cập nhật manifest khi fork đổi version. Nếu đem cấu hình đi phân phối, cần bảo đảm registry của consumer chứa đúng fork dưới tên và version phù hợp, hoặc phát hành fork dưới tên riêng.

#### Prevention
Review source resolution trong lockfile khi thêm liên kết nội bộ. Đặt namespace riêng cho package nội bộ để tránh nhầm với tên public.

#### Interview Answer
Nếu sửa source mà app không đổi, tôi sẽ xem nó đang load package ở đâu. Fixture này vẫn lấy bản registry theo spec `7.0.0`. Tôi dùng `workspace:7.0.0` để thiếu bản local thì install báo ngay.

### Case: Hai bản React đi vào cùng đường render của app
> group: rendering | tech: monorepo, shared-layer | priority: P1 | project: -

#### Scenario
Case minh họa: Một UI library phát hành JS giữ import React. App dùng React 18.3.1 và render component của library qua `react-dom/server`.

#### Symptom
Khi chạy từ consumer, component gọi hook gây lỗi invalid hook call. Resolve React từ app và từ entry của library cho hai đường dẫn khác nhau.

#### Root Cause
Library khai React 18.2.0 là dependency riêng. Hook trong library đọc dispatcher của bản React đó, trong khi renderer đang thiết lập dispatcher của React 18.3.1.

#### Reproduction
Đặt manifest bên dưới vào thư mục gói. `index.mjs` chứa `import React from "react";` và `export function Count() { return React.useState(0)[0]; }`. Chạy `pnpm pack`. Ở consumer riêng dùng pnpm isolated, cài `react@18.3.1`, `react-dom@18.3.1` và tarball bằng đường dẫn tuyệt đối. Chạy file `.mjs` chứa `import React from "react";`, `import { renderToString } from "react-dom/server";`, `import { Count } from "@demo/ui";` và `console.log(renderToString(React.createElement(Count)));`. Sau sửa, pack và cài vào consumer sạch khác, kết quả là `0`.

#### Debugging
Từ file `.mjs` trong consumer, thêm `import { createRequire } from "node:module";`. So `createRequire(import.meta.url).resolve("react")` với `createRequire(import.meta.resolve("@demo/ui")).resolve("react")`. Đọc vị trí lỗi hook để đối chiếu với khả năng gọi hook sai nơi.

#### Tools
Node.js 22, `pnpm why react`, `pnpm pack` và một smoke test render phía server.

#### Solution
Chuyển React sang peer range đã kiểm thử. App cung cấp React, còn file JS của library giữ import React để consumer phân giải.

#### Code Before
```json
{
  "name": "@demo/ui",
  "version": "1.0.0",
  "exports": "./index.mjs",
  "dependencies": { "react": "18.2.0" }
}
```

#### Code After
```json
{
  "name": "@demo/ui",
  "version": "1.0.0",
  "exports": "./index.mjs",
  "peerDependencies": { "react": "^18.2.0" }
}
```

#### Trade-off
App chịu trách nhiệm chọn React nằm trong dải hỗ trợ. Nếu UI cần test trực tiếp tại repo, thêm một devDependency React phục vụ test. Với app dùng bundler, kiểm thêm cấu hình external của library và đường resolve cuối cùng.

#### Prevention
Smoke test component có hook từ gói đã pack. Theo dõi peer range mỗi khi nâng React và kiểm các consumer được hỗ trợ. [React, Invalid Hook Call Warning](https://react.dev/warnings/invalid-hook-call-warning)

#### Interview Answer
Nếu hook hợp lệ mà vẫn lỗi, tôi sẽ so đường resolve React từ app và library. Trong case này mỗi bên đang giữ một bản khác nhau. Tôi chuyển React thành peer, để app cung cấp bản tương thích rồi thử render từ tarball.

### Case: Tarball thiếu stylesheet dù subpath đã được export
> group: deployment | tech: monorepo, shared-layer | priority: P1 | project: -

#### Scenario
Case minh họa: UI cho app nạp stylesheet qua `@demo/ui/styles.css`. Đường dẫn hoạt động khi app link thẳng tới workspace.

#### Symptom
Consumer sạch báo không tìm thấy file CSS khi resolve subpath của tarball. Import JS `@demo/ui` vẫn được.

#### Root Cause
`exports` trỏ đúng file `styles.css` ở working tree. Field `files` chỉ cho `index.mjs` vào tarball. CSS tồn tại lúc link local nhưng vắng ở bản phân phối.

#### Reproduction
Tạo `index.mjs` chứa `export const ready = true;` và `styles.css` chứa `.badge { color: navy; }` cạnh manifest. Chạy `pnpm pack` rồi `tar -tf` với tarball vừa in. Bản lỗi vắng `package/styles.css`. Cài tarball vào consumer sạch và chạy `node -p "require.resolve('@demo/ui/styles.css')"`. Sau sửa, danh sách có `package/styles.css` và cùng lệnh in đường dẫn tới file. Lệnh chỉ kiểm độ phân giải, bundler của app phụ trách nạp CSS.

#### Debugging
So entry trong `exports` với danh sách file trong tarball trước khi chỉnh cấu hình bundler.

#### Tools
`pnpm pack`, `tar -tf` và `require.resolve` trong consumer đã cài.

#### Solution
Thêm stylesheet vào trường `files` để đường dẫn export thực sự có đích.

#### Code Before
```json
{
  "name": "@demo/ui",
  "version": "1.0.0",
  "exports": { ".": "./index.mjs", "./styles.css": "./styles.css" },
  "files": ["index.mjs"]
}
```

#### Code After
```json
{
  "name": "@demo/ui",
  "version": "1.0.0",
  "exports": { ".": "./index.mjs", "./styles.css": "./styles.css" },
  "files": ["index.mjs", "styles.css"]
}
```

#### Trade-off
Allowlist file giúp gói nhỏ và dễ xem, nhưng mỗi asset mới phải được thêm cùng lúc với public entry. Nếu CSS sinh từ build, quy trình pack cần chạy sau bước tạo file.

#### Prevention
Kiểm tra các public entry dự kiến phân phối bằng cài đặt từ tarball và kiểm build consumer đối với asset cần bundler.

#### Interview Answer
Tôi sẽ mở tarball vì link local đọc được cả working tree. Ở đây `exports` ghi đúng đường, nhưng danh sách file đem đi pack thiếu CSS. Tôi thêm file vào gói rồi thử lại từ consumer sạch.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Monorepo (pnpm workspaces) | Technical Skills + Experience | Smart Hub | Thiết lập Next.js monorepo. | Có minh chứng dự án | Kể phạm vi đã làm. Khi được hỏi catalog, peer context hoặc Nx/Turborepo, giải thích như Kiến thức bổ trợ phỏng vấn. |
| Shared components, API layer, common styles | Experience | Smart Hub | Shared components, API layer và common styles được dùng lại giữa các feature. | Có minh chứng dự án | Mô tả những phần dùng chung nếu có dữ kiện thật. Khi nêu `exports` và smoke test tarball, trình bày như phương án trong tình huống giả định. |

## english

### EN: Why keep several packages in one repository?

**VI:** Vì sao để nhiều package trong cùng một repo?

**Answer:** We can change a shared package and its apps in one pull request. Each app can still have its own build and release.

**Answer VI:** Ta có thể sửa package dùng chung và các app trong cùng một pull request. Mỗi app vẫn có thể có build và release riêng.

**Vocabulary:** shared /ʃɛrd/ dùng chung, release /rɪˈlis/ bản phát hành

**Grammar:** `Its apps` chỉ các app sử dụng package vừa nhắc đến.

### EN: What does pnpm reuse across installs?

**VI:** pnpm dùng lại thứ gì giữa các lần cài?

**Answer:** pnpm saves package files in a store based on their content. Different installs can reuse those files from the store.

**Answer VI:** pnpm lưu file package trong store theo nội dung của file. Các lần cài khác nhau có thể dùng lại file từ store.

**Vocabulary:** content /ˈkɑntɛnt/ nội dung, reuse /riˈjuz/ dùng lại

**Grammar:** `Based on` chỉ tiêu chí dùng để lưu file trong câu đầu.

### EN: What happens if a required local workspace package is missing?

**VI:** Điều gì xảy ra nếu thiếu package local được yêu cầu qua `workspace:`?

**Answer:** pnpm stops the install when it cannot find a matching workspace package. I would check the package name, workspace paths, and version range.

**Answer VI:** pnpm dừng cài nếu không tìm được workspace package phù hợp. Tôi sẽ kiểm tên package, các đường dẫn workspace và dải phiên bản.

**Vocabulary:** matching /ˈmætʃɪŋ/ phù hợp, range /reɪndʒ/ dải

**Grammar:** `When it cannot find` nêu điều kiện xảy ra lỗi.

### EN: Why would a UI library declare React as a peer?

**VI:** Vì sao UI library khai React là peer?

**Answer:** The UI library needs to use the React instance from its app. The peer range tells the app which versions the library supports.

**Answer VI:** UI library cần dùng React instance của app. Dải peer cho app biết các phiên bản mà library hỗ trợ.

**Vocabulary:** instance /ˈɪnstəns/ thực thể, support /səˈpɔrt/ hỗ trợ

**Grammar:** `Which versions` mở đầu câu hỏi gián tiếp sau `tells the app`.

### EN: How can a catalog help with a dependency upgrade?

**VI:** Catalog giúp gì khi nâng cấp một dependency?

**Answer:** I can update a version range in one place. Then I check the lockfile and test the packages that use that catalog entry.

**Answer VI:** Tôi có thể cập nhật dải phiên bản tại một chỗ. Sau đó tôi xem lockfile và test các package dùng mục catalog đó.

**Vocabulary:** upgrade /ˈʌpˌɡreɪd/ lần nâng cấp, entry /ˈɛntri/ mục

**Grammar:** `That use that catalog entry` giới hạn nhóm package cần kiểm tra.

### EN: How would you check a package before publishing it?

**VI:** Bạn sẽ kiểm package trước khi phát hành như thế nào?

**Answer:** I would pack it and install the tarball in a clean consumer. Then I would import the public entries that the real app uses.

**Answer VI:** Tôi sẽ pack rồi cài tarball trong một consumer sạch. Sau đó tôi thử import các entry công khai mà app thật dùng.

**Vocabulary:** publish /ˈpʌblɪʃ/ phát hành, clean /klin/ sạch

**Grammar:** `Would + động từ nguyên mẫu` mô tả cách xử lý trong tình huống giả định.

## quick-review

### Key concepts

- Monorepo là cách tổ chức source. Workspace xác định package nào cùng tham gia lần cài. Shared package có manifest, public entry và consumer cụ thể.
- Catalog tập trung dải phiên bản. Lockfile giữ graph đã resolve. `workspace:` yêu cầu lấy package local và được đổi spec khi pack.

### Mechanisms

- Từ manifest, pnpm resolve package và peer context, dùng lại file trong content-addressable store, rồi bố trí graph ở virtual store. Node đọc graph qua đường dẫn và `exports` khi chạy.
- Khai peer cho dependency host cần chia sẻ. Dùng dependency thường khi package tự sở hữu dependency runtime. Dev dependency phục vụ các bước phát triển và kiểm thử package.

### Common mistakes

- Thấy import chạy ở repo rồi kết luận manifest đầy đủ. Node có thể đang nhìn thấy `node_modules` của root.
- Đổi sang `workspace:*` mà quên tarball dùng version chính xác. Thêm `exports` mà bỏ file đích khi pack.

### Production solutions

- Pin phiên bản pnpm dùng trong pipeline, cập nhật lockfile khi đổi graph và dùng frozen install để kiểm tra.
- Resolve từ đúng file import, so peer context, rồi thử gói từ tarball ở ngoài workspace. Dùng filter theo dependents khi sửa hợp đồng dùng chung.

### Interview keywords

- `nodeLinker: isolated`, content-addressable store, virtual store, `workspace:^`, `catalog:`, peer context, phantom dependency, `exports`.

### Câu hỏi đào sâu

- Nếu hai bản package có nội dung giống hệt nhưng peer khác version, chuyện gì có thể khác giữa dung lượng lưu trữ và số instance khi chạy?
- Nếu chỉ bundle của app hỏng còn consumer Node resolve được, bước nào của build hoặc phân phối cần kiểm tiếp?
