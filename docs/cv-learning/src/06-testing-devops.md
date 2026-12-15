# Testing & DevOps

Ôn Playwright và Jest bằng cách chọn tầng kiểm thử phù hợp cho từng lỗi. Sau đó dùng Docker để dựng môi trường lặp lại được và Git để lần dấu thay đổi hoặc phục hồi một bản phát hành. Cuối cùng, đặt các bước kiểm tra và triển khai vào CI/CD, quy trình tích hợp và phân phối liên tục, rồi dùng SonarQube để đánh giá chất lượng mã trước khi tích hợp.

## Playwright

### Là gì

Playwright là bộ công cụ tự động hóa trình duyệt mã nguồn mở do Microsoft duy trì. Playwright Test bổ sung trình chạy kiểm thử, quản lý môi trường cho mỗi bài test và báo cáo. Ví dụ dùng `@playwright/test` 1.x.

Tài liệu chính thức: https://playwright.dev/docs/test-fixtures

### Dùng để làm gì

Dùng cho end-to-end testing (E2E), tức kiểm tra luồng hoàn chỉnh qua trình duyệt, như lưu dữ liệu rồi mở lại trang. Dùng Jest cho quy tắc thuần hoặc nhánh lỗi dễ kiểm tra trong Node.js. Cypress là một lựa chọn khác cho kiểm thử trình duyệt.

### Kiến thức cần học

- [ ] **Locator và web-first assertion.** Locator mô tả cách tìm phần tử theo vai trò, tên hoặc test ID. Assertion như `toBeVisible()` đợi và kiểm tra lại trong giới hạn thời gian để UI có thể cập nhật.
- [ ] **Browser context và fixture.** Mỗi context là một phiên trình duyệt tách biệt cookie và dữ liệu phiên. Fixture tạo và dọn tài nguyên như `page` theo vòng đời test hoặc worker, tức tiến trình chạy một nhóm test.
- [ ] **Cô lập trạng thái phía server.** Context mới vẫn có thể truy cập dữ liệu backend của cùng tài khoản. Cấp dữ liệu riêng theo test hoặc worker để việc chạy đồng thời và chạy lại cho kết quả ổn định.
- [ ] **Ranh giới mock.** Mock thay phụ thuộc thật bằng dữ liệu hoặc hành vi dự đoán được. Dùng mock cho ca lỗi hiếm và giữ một số luồng qua API thật để kiểm tra hợp đồng giữa các lớp.
- [ ] **Trace, retry và sharding.** Trace ghi thao tác, ảnh và yêu cầu mạng để tìm nguyên nhân lỗi. Retry cho biết lỗi có chập chờn hay không, còn sharding chia bộ test trên nhiều máy và đòi hỏi dữ liệu độc lập.

### Code ví dụ

Lưu thành `notes.spec.ts`. Cấu hình `baseURL` trỏ đến app thử có trang `/notes` và dùng dữ liệu độc lập cho mỗi lần chạy.

```ts
import { expect, test } from "@playwright/test";

test("ghi chú còn sau khi tải lại", async ({ page }) => {
  await page.goto("/notes");
  await page.getByRole("textbox", { name: "Tiêu đề" }).fill("Bản nháp");
  await page.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("status")).toHaveText("Đã lưu");
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "Bản nháp" }))
    .toBeVisible();
});
```

**Giải thích code:**

- `page` là fixture theo test. `getByRole()` bám vào ngữ nghĩa của giao diện, chẳng hạn vai trò nút và tên người dùng đọc được.
- Assertion trên `status` đợi UI xác nhận lưu trước khi tải lại trang.
- Kiểm tra sau reload phát hiện trường hợp thay đổi chỉ tồn tại trong bộ nhớ của trang. Để xác thực dữ liệu phía server, có thể mở context mới hoặc kiểm tra qua API.

### Luồng chạy

```flow
Chọn project :: Trình chạy xác định nhóm test và trình duyệt từ cấu hình.
Tạo fixture :: Worker chuẩn bị context và page cho bài test.
Thực thi :: Locator chờ phần tử có thể thao tác và assertion kiểm tra kết quả.
Thu kết quả :: Trình chạy lưu báo cáo và trace theo cấu hình rồi dọn fixture.
```

Với retry mặc định, Playwright bỏ worker đã gặp lỗi và thử lại bằng worker mới nếu còn lượt. Dữ liệu backend của lần chạy trước vẫn có thể tồn tại.

### Lỗi hay gặp

- Dùng `waitForTimeout()` để chờ UI. Chờ trạng thái UI hoặc sự kiện thực sự cần.
- Dùng class CSS sinh tự động để tìm phần tử. Chọn role, tên hoặc test ID ổn định.
- Tăng retry để CI xanh. Đọc trace của lần lỗi và tìm nguyên nhân khiến test chập chờn.
- Cho nhiều worker sửa dữ liệu của cùng tài khoản. Phân vùng dữ liệu và dọn theo test hoặc worker sở hữu.

### Tự kiểm tra

1. Vì sao test chỉ lỗi khi chạy song song?
   Gợi ý: Kiểm tra bản ghi, tài khoản hoặc tài nguyên hệ thống dùng chung.
2. Vì sao chờ phản hồi HTTP rồi đọc giao diện vẫn có thể lỗi?
   Gợi ý: UI có thể cập nhật sau phản hồi. Dùng assertion đợi trạng thái người dùng nhìn thấy.
3. Bạn chọn lớp test nào để phủ hàng chục trường hợp tính phí?
   Gợi ý: Dùng unit test cho quy tắc tính phí và giữ vài luồng E2E cho việc nối các lớp.

## Jest

### Là gì

Jest là framework kiểm thử JavaScript mã nguồn mở, khởi đầu tại Meta và được cộng đồng trong OpenJS Foundation duy trì. Nó cung cấp trình chạy test, assertion, mock và coverage, tức số liệu về phần code đã thực thi trong test. Ví dụ dùng Jest 30.x trong Node.js với CommonJS, hệ module dùng `require()`.

Tài liệu chính thức: https://jestjs.io/docs/timer-mocks

### Dùng để làm gì

Dùng Jest cho các hành vi xác định được như tính giá, xử lý lỗi phụ thuộc và giới hạn retry. Dùng Playwright nếu cần xác thực tương tác trong trình duyệt thật. Vitest là một lựa chọn thay thế khi dự án cần dùng lại cách Vite xử lý module.

### Kiến thức cần học

- [ ] **Kiểm thử theo hợp đồng.** Kiểm tra kết quả, lỗi hoặc tác động mà bên gọi quan sát được. Chỉ kiểm tra số lần gọi khi đó là yêu cầu, chẳng hạn gửi thông báo đúng một lần.
- [ ] **Mock tại ranh giới.** Truyền hàm đọc dữ liệu hoặc gửi thông điệp vào hàm cần test để giả lập thành công và thất bại. Giữ bài integration test với phụ thuộc thật để phát hiện chênh lệch giữa mock và thực tế.
- [ ] **Vòng đời mock.** `clearAllMocks()` xóa lịch sử gọi, `resetAllMocks()` đặt lại cả phần cài đặt của mock. `restoreAllMocks()` khôi phục thay đổi tạo qua spy hoặc API thay thuộc tính tương ứng.
- [ ] **Promise và fake timers.** Timer giả cho phép tiến đồng hồ mà không chờ thời gian thật. Bản async của API tiến đồng hồ nhường lượt để callback Promise có thể lập lịch hoặc xử lý timer.
- [ ] **Ranh giới ESM và CommonJS.** Trong ECMAScript Modules (ESM), import tĩnh được xử lý trước thân module. Khi mock module ESM, tra cách nạp module của phiên bản Jest hoặc truyền phụ thuộc trực tiếp.
- [ ] **Branch coverage.** Coverage theo nhánh giúp tìm điều kiện chưa được chạy. Với mỗi ca biên, chọn assertion có thể phân biệt kết quả đúng và sai.

### Code ví dụ

Lưu thành `retry.test.cjs` trong dự án có Jest 30 và chạy `npx jest retry.test.cjs`. Ví dụ dùng các hàm toàn cục được Jest cấp theo mặc định. [Tài liệu Jest Globals](https://jestjs.io/docs/api)

```js
async function retryOnce(load) {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return load();
  }
}

afterEach(() => jest.useRealTimers());

test("đợi đủ 200 ms rồi thử lại đúng một lần", async () => {
  jest.useFakeTimers();
  const load = jest.fn()
    .mockRejectedValueOnce(new Error("Tạm thời thất bại"))
    .mockResolvedValueOnce("ok");

  const result = retryOnce(load);
  await jest.advanceTimersByTimeAsync(199);
  expect(load).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toBe("ok");
  expect(load).toHaveBeenCalledTimes(2);
});
```

**Giải thích code:**

- `await load()` đưa lỗi Promise vào `catch`. Mock cho lần thứ hai trả kết quả thành công.
- Hai mức 199 và 200 ms kiểm tra cả việc chờ đủ lâu và kết quả sau retry.
- `afterEach()` trả đồng hồ thật cho bài test sau.

### Luồng chạy

```flow
Nạp file :: Jest thực thi đoạn khai báo để thu thập các test và hook.
Chuẩn bị :: Trình chạy gọi hook beforeEach nếu có và mở bài test.
Chờ kết quả :: Jest đợi Promise mà hàm test trả về, còn bài test tự điều khiển timer giả.
Dọn trạng thái :: Hook afterEach trả lại đồng hồ thật sau khi test kết thúc.
Báo cáo :: Jest ghi trạng thái, chi tiết assertion lỗi và coverage nếu được bật.
```

Nếu test quên chờ một Promise, công việc bất đồng bộ có thể còn chạy khi Jest đã bắt đầu dọn trạng thái.

### Lỗi hay gặp

- Quên chờ assertion của Promise. Trả hoặc `await` Promise để Jest biết thời điểm hoàn tất test.
- Chờ Promise đang dùng timer giả trước khi tiến đồng hồ. Tiến timer trước khi chờ kết quả của nó.
- Mock chi tiết mọi hàm nội bộ. Di chuyển mock ra ranh giới thao tác dữ liệu và kiểm tra hành vi công khai.
- Chấp nhận snapshot lớn mỗi lần thay đổi. Viết assertion theo trường hoặc thu nhỏ snapshot về hợp đồng cần giữ.

### Tự kiểm tra

1. Khi nào `clearAllMocks()` chưa đủ?
   Gợi ý: Khi cách mock trả kết quả vẫn tồn tại. Dùng reset hoặc restore phù hợp.
2. Vì sao `return await load()` cần `await` trong ví dụ?
   Gợi ý: Để lỗi Promise xuất hiện trong `try` và đi vào `catch`.
3. Coverage dòng cao có thể bỏ sót gì?
   Gợi ý: Nhánh chưa chạy hoặc hành vi sai mà assertion không kiểm tra.

## Docker

### Là gì

Docker là bộ công cụ do Docker duy trì để đóng gói và chạy ứng dụng. Image là bản đóng gói chỉ đọc, còn container là một phiên bản chạy từ image, có môi trường tiến trình, hệ tệp và cấu hình mạng riêng. Ví dụ dùng Docker Engine 29.x, Docker Compose 5.x, image Node.js 24.x và PostgreSQL 18.x.

Tài liệu chính thức: https://docs.docker.com/learn/content/what-is-a-container/

### Dùng để làm gì

Dùng Docker để đưa cùng bản đóng gói qua môi trường phát triển, CI và triển khai. Dùng Docker Compose để khai báo và chạy app cùng PostgreSQL, mạng và dữ liệu của môi trường thử. Một tiến trình cục bộ có thể đủ cho bài chạy một lần. Khi cần hệ điều hành và kernel riêng, dùng máy ảo. Khi cần điều phối nhiều máy và triển khai cuốn chiếu, cân nhắc Kubernetes.

### Kiến thức cần học

- [ ] **Image, container và phiên bản.** Container khởi động từ các lớp chỉ đọc của image và có một lớp ghi riêng. Tag như `node:24-bookworm-slim` có thể trỏ đến bản mới trong cùng dòng. Digest, tức mã định danh theo nội dung, dùng để lấy lại đúng image đã kiểm tra.
- [ ] **Dockerfile, layer và build cache.** Dockerfile mô tả các bước tạo image. Layer là phần thay đổi trong hệ tệp, chẳng hạn kết quả của `COPY` hoặc `RUN`. Chép manifest và lockfile, tức tệp khóa phiên bản phụ thuộc, trước mã nguồn để có thể dùng lại cache cài gói khi chỉ mã nguồn đổi.
- [ ] **Multi-stage build.** Chia Dockerfile thành các giai đoạn để tách phần biên dịch và phần chạy. Dùng `COPY --from` lấy đúng đầu ra và phụ thuộc lúc chạy, nhờ đó image cuối chỉ chứa phần ứng dụng cần.
- [ ] **Volume và vòng đời dữ liệu.** Volume là vùng lưu trữ do Docker quản lý, có thể gắn lại khi tạo container mới. Đặt dữ liệu PostgreSQL vào volume và kiểm tra bản sao phục hồi riêng nếu cần giữ dữ liệu lâu dài.
- [ ] **Network, DNS và cổng.** Trong mạng mặc định của Compose, app tìm database theo tên service qua DNS, cơ chế phân giải tên. Giữ database ở cổng nội bộ và chỉ công bố cổng app cho máy chạy Docker khi cần truy cập.
- [ ] **Compose và readiness.** Readiness là trạng thái một dịch vụ đã sẵn sàng nhận kết nối. Dùng `healthcheck` cùng `service_healthy` để điều phối lúc khởi động. App cần tự xử lý khi mất kết nối sau đó.

### Code ví dụ

Mẫu dùng app Node.js có `package-lock.json`, `tsconfig.json`, thư mục `src/` và lệnh `npm run build` tạo `dist/server.js`. App lắng nghe tại `0.0.0.0:3000` và dùng `DATABASE_URL` để nối PostgreSQL. Lưu khối đầu thành `Dockerfile`.

```dockerfile
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
```
**Giải thích code:**

- `npm ci` cài từ lockfile. Hai lệnh `COPY` mã nguồn và cấu hình đứng sau để lần đổi mã thông thường có thể dùng lại lớp cài gói.
- `npm run build` tạo mã chạy, còn `npm prune --omit=dev` bỏ phụ thuộc chỉ dùng lúc phát triển trước khi chép sang image chạy. [Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage)
- `USER node` chạy tiến trình với quyền người dùng thông thường. `CMD` gọi trực tiếp Node.js khi container khởi động.

Lưu khối sau thành `compose.yaml` cùng thư mục và chạy `docker compose up --build`. Cấu hình dùng thông tin đăng nhập giả cho bài tập cục bộ.

```yaml
services:
  app:
    build: .
    environment:
      DATABASE_URL: postgresql://demo:local-demo@db:5432/catalog
    ports:
      - "127.0.0.1:3000:3000"
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:18
    environment:
      POSTGRES_USER: demo
      POSTGRES_PASSWORD: local-demo
      POSTGRES_DB: catalog
    volumes:
      - pgdata:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 2s
      timeout: 2s
      retries: 15
volumes:
  pgdata:
```
**Giải thích code:**

- `build` tạo image app. Trình duyệt truy cập app qua `127.0.0.1:3000`, còn app dùng tên service `db` và cổng nội bộ `5432`.
- `pgdata` giữ dữ liệu ở đường dẫn volume của image PostgreSQL 18. `docker compose down` giữ volume này cho lần dựng sau. [Image PostgreSQL chính thức](https://hub.docker.com/_/postgres)
- `$$` hoãn việc thế biến đến lúc shell chạy bên trong container. `pg_isready` kiểm tra database có nhận kết nối TCP trước khi Compose chạy app. [Thứ tự khởi động trong Compose](https://docs.docker.com/compose/how-tos/startup-order/)

### Luồng chạy

```flow
Dựng image :: Docker đọc Dockerfile, dùng lại lớp cache còn hợp lệ và tạo image chạy.
Tạo môi trường :: Compose chuẩn bị mạng, volume và các image cần dùng.
Khởi động database :: PostgreSQL dùng dữ liệu từ volume hoặc khởi tạo dữ liệu lần đầu rồi nhận kết nối.
Khởi động app :: Compose chờ healthcheck của database đạt rồi chạy app trên cùng mạng.
Thu hồi môi trường :: Compose dừng và gỡ container, giữ volume đã đặt tên theo mặc định.
```

Nếu healthcheck trượt, xem log của `db`. Nếu database nhận kết nối nhưng app vẫn lỗi, kiểm tra thông tin xác thực và schema. Nếu database gián đoạn sau khi app chạy, app cần báo lỗi hoặc thử lại có giới hạn theo loại thao tác.

### Lỗi hay gặp

- Chép toàn bộ app trước khi cài gói. Chép manifest và lockfile trước, rồi giới hạn tệp vào build context, tức tập tệp Docker dùng để dựng image.
- Dùng `localhost` để app gọi PostgreSQL ở container khác. Dùng tên `db` trong mạng Compose.
- Thấy container chạy rồi coi như database đã sẵn sàng. Dùng healthcheck và kiểm riêng tình trạng schema nếu app cần migration.
- Lưu dữ liệu trong lớp ghi của container hoặc chạy `down -v` theo thói quen. Dùng volume đúng đường dẫn và chỉ xóa khi chủ đích bỏ dữ liệu.
- Dùng cùng tag thay đổi theo thời gian cho mọi lần triển khai. Ghi lại digest của image đã kiểm thử và dùng nó khi cần dựng lại đúng bản.

### Tự kiểm tra

1. Sửa một tệp trong `src/` sẽ ảnh hưởng lớp nào?  
   Gợi ý: Lớp chép mã nguồn và bước build sau đó phải chạy lại. Lớp cài phụ thuộc có thể lấy từ cache.
2. Vì sao app dùng `db:5432` dù PostgreSQL không khai báo `ports`?  
   Gợi ý: Hai service cùng mạng và tìm thấy nhau qua DNS. `ports` dùng để mở cổng cho máy chạy Docker.
3. Khi tạo lại container PostgreSQL, điều gì quyết định dữ liệu còn hay mất?  
   Gợi ý: Phải gắn lại volume cũ vào đúng đường dẫn dữ liệu và giữ volume đó khi dọn môi trường.

## Git

### Là gì

Git là hệ quản lý phiên bản phân tán mã nguồn mở do cộng đồng Git duy trì. Repository là kho chứa mã và dữ liệu phiên bản, có thể giữ lịch sử commit ngay trên máy. Ví dụ dùng Git 2.x.

Tài liệu chính thức: https://git-scm.com/docs/git-worktree

### Dùng để làm gì

Dùng Git để đối chiếu khác biệt, tích hợp công việc độc lập và phục hồi thay đổi có thể truy vết. Với file nhị phân lớn, dùng Git LFS để lưu nội dung ở kho riêng hoặc dùng kho phát hành đầu ra. Mercurial là một hệ quản lý phiên bản phân tán khác.

### Kiến thức cần học

- [ ] **Working tree, index và HEAD.** Working tree là file đang sửa, index là ảnh chụp chuẩn bị cho commit, còn HEAD thường trỏ đến nhánh hiện tại. `git diff` so working tree với index, còn `git diff --cached` so index với HEAD.
- [ ] **Commit graph, ref và merge base.** Commit giữ ảnh chụp và liên kết với commit cha. Ref là tên có thể trỏ đến commit, còn merge base là tổ tiên chung dùng để đối chiếu hai lịch sử.
- [ ] **Merge, rebase và revert.** Merge tích hợp lịch sử, rebase chơi lại commit trên nền mới nên đổi ID. Revert tạo commit đảo thay đổi và phù hợp với lịch sử đã chia sẻ.
- [ ] **Worktree.** Hai thư mục làm việc có thể dùng chung dữ liệu đối tượng nhưng có HEAD và index riêng. Dùng worktree khi cần kiểm tra nhánh khác mà vẫn giữ việc đang làm.
- [ ] **Bisect và reflog.** `git bisect` thu hẹp commit gây lỗi bằng nhiều lần phân loại tốt hoặc xấu. Reflog ghi lại việc dịch chuyển ref cục bộ để tìm lại commit còn tồn tại.

### Code ví dụ

Chạy từ repo có `origin/main` và chưa có nhánh `inspect-base` hay thư mục đích.

```bash
git fetch origin
git worktree add -b inspect-base ../inspect-base origin/main
git -C ../inspect-base status --short
git -C ../inspect-base log -1 --oneline
```

**Giải thích code:**

- `fetch` tải cập nhật từ remote, tức kho mã từ xa, mà chưa tích hợp vào nhánh đang mở.
- `worktree add -b` tạo nhánh từ `origin/main` và mở trong thư mục riêng.
- `git -C` chạy lệnh từ đường dẫn đã chọn. Hai lệnh cuối kiểm tra thay đổi cục bộ và commit gốc.

### Lỗi hay gặp

- Rebase nhánh dùng chung mà chưa phối hợp. Dùng merge hoặc thống nhất trước khi viết lại lịch sử.
- Dùng reset để đảo bản đã phát hành. Dùng revert khi cần để lại lịch sử đảo thay đổi.
- Chỉ xem `git status` để đoán nội dung commit. Đọc `git diff --cached` để kiểm tra từng thay đổi đã vào index.
- Xóa thư mục worktree thủ công. Dùng `git worktree remove` sau khi kiểm tra và lưu việc đang làm.

### Tự kiểm tra

1. Hai nhánh cùng sửa một dòng, merge dựa vào dữ liệu nào?
   Gợi ý: Git so thay đổi trên mỗi nhánh từ merge base và yêu cầu xử lý khi không thể ghép tự động.
2. Vì sao rebase tạo ID mới dù đoạn code nhìn giống?
   Gợi ý: ID được tính từ nội dung đối tượng commit, trong đó có commit cha.
3. Cách nào cho phép sửa nóng khi thư mục hiện tại còn việc dở?
   Gợi ý: Mở worktree riêng từ ref của bản cần sửa.

## CI/CD

### Là gì

CI/CD là nhóm thực hành do cộng đồng phát triển phần mềm duy trì, không có major version riêng. Continuous Integration (CI) tích hợp và kiểm tra thay đổi thường xuyên. Continuous Delivery giữ bản thay đổi sẵn sàng phát hành với quyết định triển khai có thể do người thực hiện, còn Continuous Deployment tự phát hành sau khi đạt điều kiện. Ví dụ dùng `kubectl` 1.x với Deployment, tài nguyên quản lý cập nhật ứng dụng trong Kubernetes. [Tài liệu Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)

Tài liệu chính thức: https://docs.github.com/en/actions/get-started/continuous-integration

### Dùng để làm gì

Dùng để có bằng chứng kiểm tra nhất quán và triển khai lặp lại được. Với thử nghiệm chạy một lần, lệnh cục bộ có thể đủ. Khi thay đổi hạ tầng hoặc dữ liệu cần người duyệt, dùng Continuous Delivery với bước phê duyệt. GitHub Actions và GitLab CI/CD là hai nền tảng triển khai thực hành này.

### Kiến thức cần học

- [ ] **Pipeline và quality gate.** Pipeline là chuỗi bước tự động có quan hệ phụ thuộc. Quality gate là điều kiện để được đi tiếp, chẳng hạn phải kiểm tra kiểu và luồng chính thành công trước khi tích hợp.
- [ ] **Build once, promote cùng artifact.** Artifact là đầu ra phát hành như container image. Tạo một lần, xác định bằng digest, tức định danh theo nội dung, rồi đưa đúng bản đó qua môi trường thử và production.
- [ ] **Quyền theo giai đoạn.** Job kiểm tra mã từ pull request chỉ cần quyền đọc và môi trường tạm. Dùng danh tính triển khai riêng cho job phát hành và giới hạn theo môi trường.
- [ ] **Rollout và xác minh.** Rolling update thay dần bản đang chạy. Canary gửi một phần lưu lượng sang bản mới trước, sau đó mở rộng nếu chỉ số và smoke test, tức bài kiểm tra ngắn trên luồng thiết yếu, đạt yêu cầu.
- [ ] **Rollback và dữ liệu.** Rollback quay về bản phát hành tốt trước đó. Sau một thay đổi schema, phải biết bản cũ còn đọc ghi được hay hệ thống cần một bản sửa tiến.

### Code ví dụ

Cluster thử có Deployment `web` với container `web` trong namespace `staging`. Pipeline truyền `IMAGE_REF` theo digest và `KUBE_CONTEXT` của cụm thử.

```bash
set -eu
: "${IMAGE_REF:?Cần định danh image đã kiểm chứng}"
: "${KUBE_CONTEXT:?Cần context của cluster thử nghiệm}"

kubectl --context "$KUBE_CONTEXT" -n staging set image deployment/web \
  "web=$IMAGE_REF"
kubectl --context "$KUBE_CONTEXT" -n staging rollout status deployment/web \
  --timeout=180s
```

**Giải thích code:**

- Hai dòng kiểm tra biến dừng script nếu pipeline thiếu tham chiếu image hoặc cụm đích.
- `set image` đổi image khai báo để Kubernetes thực hiện đợt cập nhật.
- `rollout status` đợi hoàn tất hoặc báo lỗi. Sau đó chạy smoke test trước khi đưa cùng digest sang môi trường kế tiếp.

### Luồng chạy

```flow
Tích hợp :: Pull request qua các kiểm tra bắt buộc trước khi nhập nhánh.
Đóng gói :: CI tạo artifact từ commit đã chấp nhận và lưu digest của nó.
Kiểm tra bản phát hành :: Pipeline dùng đúng artifact ở staging và chạy smoke test.
Phát hành :: Production nhận cùng artifact khi đạt điều kiện phát hành.
Xác nhận :: Hệ thống ghi phiên bản đang phục vụ và theo dõi kết quả sau triển khai.
```

Nếu staging thất bại, dừng việc đưa bản đó lên production. Nếu lỗi xuất hiện khi phát hành, chọn rollback hoặc sửa tiến theo khả năng tương thích dữ liệu.

### Lỗi hay gặp

- Build lại cho từng môi trường. Xác nhận cùng digest ở mọi môi trường.
- Xem lệnh cập nhật trả mã 0 là hoàn tất. Chờ rollout, chạy smoke test và đọc chỉ số thực tế.
- Cho hai pipeline cùng cập nhật một môi trường. Tuần tự hóa theo môi trường và kiểm tra bản nào mới hơn.
- Đổi schema khiến bản cũ không còn chạy. Mở rộng schema trước và chỉ thu hẹp sau khi bản cũ đã rời hệ thống.

### Tự kiểm tra

1. Continuous Delivery khác Continuous Deployment ở điểm nào?
   Gợi ý: Delivery có thể chờ quyết định phát hành. Deployment phát hành tự động sau khi đạt điều kiện.
2. Vì sao cùng tag chưa chứng minh hai môi trường chạy cùng code?
   Gợi ý: Tag có thể đổi đích. Digest định danh một nội dung cụ thể.
3. Vì sao cần smoke test sau rollout?
   Gợi ý: Readiness của tiến trình có thể đạt dù các lớp chưa cùng phục vụ được luồng người dùng.

## SonarQube

### Là gì

SonarQube Server là nền tảng phân tích tĩnh do SonarSource phát triển. Phân tích tĩnh kiểm tra code mà không cần chạy luồng nghiệp vụ. Ví dụ dùng dòng phát hành SonarQube Server 2026, với bản 2026.5 LTA (Long-Term Active), SonarScanner CLI 8.x và Jest 30.x.

Tài liệu chính thức: https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/test-coverage/javascript-typescript-test-coverage

### Dùng để làm gì

Dùng để gom kết quả phân tích và coverage, đặt điều kiện chất lượng cho code mới và theo dõi trong CI. Dùng ESLint hoặc TypeScript để nhận phản hồi nhanh khi viết code, và test hành vi để kiểm tra luồng chạy. ESLint kết hợp báo cáo coverage trong CI có thể thay thế một phần quy trình.

### Kiến thức cần học

- [ ] **Scanner và server.** Scanner đọc mã, cấu hình và báo cáo rồi gửi kết quả. Server lưu lịch sử, xử lý báo cáo và tính trạng thái quality gate.
- [ ] **Quality profile và quality gate.** Profile chọn các rule phân tích theo ngôn ngữ. Gate áp điều kiện lên kết quả, ví dụ giới hạn vấn đề mới và yêu cầu coverage.
- [ ] **New code và baseline.** Baseline là mốc so sánh để xác định phần mới. Chọn mốc phù hợp với quy trình phát hành để giữ tiêu chuẩn trên thay đổi đang xét trong khi vẫn theo dõi tồn đọng.
- [ ] **Coverage LCOV.** LCOV là định dạng ghi dòng và nhánh đã chạy. SonarQube nhập báo cáo có sẵn và ánh xạ đường dẫn trong báo cáo về mã nguồn.
- [ ] **Gate bất đồng bộ.** Gửi báo cáo thành công chỉ cho biết server đã nhận. CI cần đọc kết quả sau khi server xử lý để quyết định bước sau.

### Code ví dụ

Chạy ở thư mục gốc của dự án thử có `src`, Jest 30 và `sonar-scanner`. Giữ `lcov` trong cấu hình `coverageReporters` của Jest như mặc định. Project `sample-web` đã có trên server, còn `SONAR_HOST_URL` và `SONAR_TOKEN` được cấp qua môi trường.

```bash
set -e
npx jest --coverage
sonar-scanner \
  -Dsonar.projectKey=sample-web \
  -Dsonar.sources=src \
  -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info \
  -Dsonar.qualitygate.wait=true
```

**Giải thích code:**

- Jest xuất `coverage/lcov.info`. `set -e` dừng script nếu test thất bại.
- Scanner phân tích `src` và đọc báo cáo LCOV ở đường dẫn đã khai báo.
- `sonar.qualitygate.wait` đợi server xử lý để bước CI nhận được trạng thái gate.

### Luồng chạy

```flow
Tạo coverage :: Test chạy trên commit đang xét và ghi báo cáo.
Phân tích :: Scanner đọc mã, rule và báo cáo coverage rồi gửi kết quả.
Tính gate :: SonarQube xử lý dữ liệu và đánh giá các điều kiện.
Phản hồi CI :: Pipeline dùng trạng thái gate để cho phép hoặc chặn bước tiếp theo.
```

Nếu báo cáo đã gửi mà gate chưa có kết quả, xem hàng đợi xử lý trên server. Nếu coverage bằng không, kiểm tra báo cáo và đường dẫn nguồn trước khi đổi ngưỡng.

### Lỗi hay gặp

- Tắt rule toàn dự án vì một cảnh báo sai. Kiểm tra ngữ cảnh và xử lý ngoại lệ đúng phạm vi.
- Để nhiều báo cáo monorepo ghi cùng đường dẫn `src/index.ts`. Giữ đường dẫn phân biệt theo từng workspace.
- Gộp cả mã test vào coverage nguồn. Khai báo phạm vi nguồn và test theo cấu trúc dự án.
- Xem scanner gửi báo cáo xong là gate đạt. Đợi và dùng kết quả gate trong CI.

### Tự kiểm tra

1. Vì sao hai project chung profile có thể có gate khác nhau?
   Gợi ý: Profile chọn rule chạy, còn gate là điều kiện áp lên kết quả phân tích.
2. Có LCOV nhưng coverage bằng không. Bạn kiểm tra gì?
   Gợi ý: So đường dẫn `SF:` trong LCOV với root và phạm vi nguồn của scanner.
3. Đặt ngưỡng trên new code có ích gì?
   Gợi ý: Nhóm giữ chất lượng cho phần mới trong lúc vẫn xử lý dần tồn đọng.
