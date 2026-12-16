Dựng một app chạy được trên máy mình mới là bước đầu. Khi đóng gói, cần giải thích image được tạo thế nào, process nhận tín hiệu dừng ở đâu, và vì sao DB đã chạy mà app vẫn báo lỗi kết nối. CV có việc đóng gói app Node.js và PostgreSQL bằng Docker Compose ở DNA Explorer. Các ví dụ dùng môi trường lab riêng để luyện cách kiểm từng lớp.

## objectives

- Phân biệt được image, container, writable layer và named volume qua một lần tạo lại container.
- Dự đoán được bước nào mất cache khi sửa mã nguồn hoặc thay lockfile.
- Đọc được Dockerfile multi-stage chạy Node với user thường và process nhận tín hiệu đúng.
- Dùng service name trong Compose và xác định khi nào cần publish port ra host.
- Dùng healthcheck để điều phối startup và chỉ ra failure còn có thể xảy ra sau startup.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| image | /ˈɪmɪdʒ/ | ảnh đóng gói | Tập lớp filesystem và metadata dùng để tạo container |
| container | /kənˈteɪnɚ/ | môi trường chạy cô lập | Instance có filesystem và trạng thái chạy riêng, dùng image làm nền |
| layer | /ˈleɪɚ/ | lớp filesystem | Thay đổi filesystem được Docker lưu theo lớp |
| build context | /bɪld ˈkɑntɛkst/ | ngữ cảnh build | Tập tệp builder có thể đọc theo các quy tắc Dockerfile và ignore |
| cache invalidation | /kæʃ ɪnˌvæləˈdeɪʃən/ | mất hiệu lực cache | Lần build cần tính lại bước do input liên quan thay đổi |
| multi-stage build | /ˈmʌlti steɪdʒ bɪld/ | build nhiều giai đoạn | Chọn artifact từ stage build cho một stage runtime riêng |
| volume | /ˈvɑljum/ | vùng lưu trữ | Storage do Docker quản lý, mount vào đường dẫn của container |
| bind mount | /baɪnd maʊnt/ | mount thư mục host | Ánh xạ một đường dẫn cụ thể của host vào container |
| network namespace | /ˈnɛtˌwɝk ˈneɪmˌspeɪs/ | không gian mạng riêng | Container bridge thông thường có interface và loopback riêng |
| health check | /ˈhɛlθ tʃɛk/ | kiểm tra sức khỏe | Lệnh probe cập nhật trạng thái health của container |
| signal | /ˈsɪɡnəl/ | tín hiệu tiến trình | Cơ chế hệ điều hành dùng để yêu cầu process phản ứng, ví dụ SIGTERM |

## fundamentals

### WHAT: Image là đầu vào của container

Docker image chứa các lớp filesystem chỉ đọc và cấu hình như user, working directory, entrypoint hay command. Khi tạo container, Docker dùng image làm nền và cấp một writable layer, cộng các mount đã cấu hình. Container vẫn có writable layer nếu chỉ stop rồi start lại. Khi xóa container, writable layer đó mất. Named volume có vòng đời riêng, nên container mới có thể mount lại cùng volume. Bind mount trỏ thẳng vào đường dẫn của host hoặc host của daemon khi dùng Docker từ xa.

### WHY: Build, storage và routing có failure mode riêng

Khi build chậm sau mỗi lần sửa code, nhìn thứ tự `COPY` và `RUN npm ci`. Khi mất dữ liệu sau recreate, xem đường dẫn dữ liệu thật có nằm trong mount không. Khi app báo `ECONNREFUSED` tới `localhost`, kiểm địa chỉ từ chính app container. Loopback của container app chỉ trỏ về không gian mạng của chính nó trong cấu hình bridge thông thường. Nếu DB là service `db`, container app và DB cùng network dùng `db:5432`. Cấu hình publish `5433:5432` đưa cổng 5432 của DB ra cổng 5433 trên host. Các container cùng network vẫn dùng cổng DB lắng nghe là 5432. [Docker, Networking in Compose](https://docs.docker.com/compose/how-tos/networking/)

### HOW: Chia build theo dữ liệu đầu vào và runtime theo trách nhiệm

Với dự án npm có lockfile, copy manifest và lockfile trước rồi chạy `npm ci`. Sau đó copy nguồn và build. Nếu workspace dùng nhiều manifest hoặc script install đọc mã nguồn, đưa các input đó vào đúng bước trước install. Dùng `.dockerignore` để loại `node_modules`, đầu ra build trên host và nội dung không cần thiết. `npm ci` cần lockfile hợp lệ và cài theo lockfile, nên khi dependency đổi phải cập nhật lockfile rồi build lại.

Tách stage build có toolchain khỏi stage chạy bằng `COPY --from`. Nếu artifact còn import package ngoài, cài production dependencies trong stage runtime hoặc copy bộ dependency tương thích. Cùng họ base image và kiến trúc giúp tránh lệch ABI với native addon. Đặt `USER` cho app và chuẩn bị quyền file với `COPY --chown` hay thư mục ghi rõ ràng. Dùng exec form như `CMD ["node", "dist/server.js"]` để Node nhận tín hiệu trực tiếp khi không có entrypoint wrapper. App cần handler shutdown nếu phải ngừng nhận request và đóng pool trước hạn. [Docker, Multi-stage builds](https://docs.docker.com/build/building/multi-stage/), [Docker, Dockerfile reference](https://docs.docker.com/reference/dockerfile/)

### Khi nào dùng, khi nào không

- Dùng Compose khi nhóm cần chạy app, DB và fixture service như một stack trên một Docker host. Chốt rõ môi trường đang chạy và những đầu vào nào cần cấp.
- Dùng named volume cho dữ liệu cần giữ qua recreate. Dùng bind mount khi sửa source trên host và container cần thấy sửa đổi tức thời. Kiểm quyền host khi bind mount.
- Dùng healthcheck cho điều kiện startup có thể đo được. Với connection đã đứt sau startup, app vẫn cần reconnect, retry có giới hạn hoặc báo lỗi theo hợp đồng.

### Hiểu lầm thường gặp

- `EXPOSE` mô tả cổng image dự kiến dùng. Publish cổng ra host là cấu hình runtime.
- `depends_on` dạng ngắn chỉ sắp thứ tự startup và đợi dependency chạy. Dạng dài với `service_healthy` mới đợi trạng thái healthy của healthcheck đã cấu hình.
- `USER node` xác định user chạy bước `RUN` sau đó trong stage và process runtime tương ứng. File do `COPY` tạo mặc định vẫn cần xem ownership riêng.

## internals

Theo một lần Compose tạo app và PostgreSQL. Ví dụ dùng Docker Engine chạy Linux containers, Docker Compose v2 và Dockerfile build bằng BuildKit.

| Bước | Cơ chế | Điều có thể quan sát |
|---|---|---|
| 1. Giải input build | Builder đọc Dockerfile, context đã lọc và base image | Manifest đã sửa có thể đổi cache của `COPY` tương ứng |
| 2. Tạo artifact | Các bước theo dependency trong build graph. Stage runtime chọn file từ stage build | Log BuildKit hiển thị `CACHED` theo bước và stage |
| 3. Tạo container | Engine gắn writable layer, mount và network. Process chạy theo cấu hình image và Compose | `docker compose ps` cho trạng thái, `docker inspect` cho mount và network |
| 4. Chờ dependency | Compose điều phối startup theo `depends_on`. `service_healthy` cần probe thành công | DB có thể ở trạng thái starting trước healthy |
| 5. App kết nối | DNS nội bộ phân giải `db` trên network chung. Client mở TCP tới cổng container | Phân biệt lỗi DNS, lỗi TCP và lỗi xác thực SQL |
| 6. Dừng | Docker gửi stop signal, mặc định SIGTERM nếu không cấu hình khác, tới process chính rồi có thể SIGKILL khi hết grace period | Log handler shutdown, thời gian dừng và trạng thái process |

Với `COPY`, cache lấy dữ liệu từ inputs tương ứng. Chỉ đổi mtime file không đủ để làm mất cache của `COPY`. Với một `RUN npm ci` thông thường, builder so instruction và input build, không tự tra registry để biết có dữ liệu mới. Khi một bước mất cache, các bước phụ thuộc vào kết quả của nó cần được xét lại theo graph. Stage độc lập vẫn có thể reuse. Cache mount cho npm cache tải xuống khác với reuse kết quả của cả bước `RUN`. [Docker, Build cache invalidation](https://docs.docker.com/build/cache/invalidation/)

Linux xử lý PID 1 trong namespace với quy tắc signal riêng. Exec form loại shell wrapper khi gọi thẳng app. Nếu app cần dọn request và tài nguyên thì app phải cài handler tương ứng và để mọi handle cần thiết kết thúc. Nếu dùng script bao ngoài, `exec node ...` thay shell bằng Node. Nếu cần process con được thu gom khi mồ côi, có thể dùng init nhỏ qua `init: true`, khi đó init là PID 1 có nhiệm vụ chuyển tiếp tín hiệu. Xem entrypoint thực tế trước khi kết luận process nào nhận signal. [Docker, Stop a container](https://docs.docker.com/reference/cli/docker/container/stop/), [Docker, Run multiple processes](https://docs.docker.com/engine/containers/multi-service_container/)

### Mô hình đơn giản hóa và implementation thực tế

Có thể dự đoán cache theo «lệnh + input copy + bước cha» trong một Dockerfile tuyến tính. BuildKit thực tế dùng graph nên xử lý được stage độc lập, mount và các phụ thuộc khác. Cách Docker lưu lớp trên host còn tùy storage driver và nền tảng. Trong lab, coi `db` là tên phân giải trên mạng Compose. Container DB có thể được thay và đổi IP, nên client reconnect lại qua tên khi kết nối cũ mất. Healthcheck chỉ chứng minh probe cụ thể đã pass ở một thời điểm.

## workflow

```flow
title: Từ build app đến thử lại sau recreate
Build image | Xem npm ci có dùng cache khi chỉ đổi source không.
Mount dữ liệu | Xác nhận đường dẫn data của DB nằm dưới volume.
Chờ probe DB | Đọc tình trạng health trước lúc app mở kết nối.
Kết nối theo tên | Từ app dùng db và cổng container của PostgreSQL.
Tạo lại app | Kiểm app kết nối lại và đọc đúng dữ liệu trên DB.
```

Đi từ build tới recreate để tách lỗi từng tầng. Trong **Docker: layer cache, volume và Compose network**, build hai lần rồi bấm **Sửa src** và build lại với từng thứ tự Dockerfile. Tiếp theo chạy container, ghi một bản ghi, xóa rồi chạy lại với cùng lựa chọn volume. Cuối cùng đổi host từ `localhost` sang `db` và bỏ chọn network chung để thấy hai failure mode khác nhau. Thời gian build trong simulator là số giả định.

## code

### Ví dụ 1: Build artifact rồi chạy bằng user thường

Trong thư mục lab mới, tạo `package.json` và `server.js` như dưới. Chạy `npm install --package-lock-only` để tạo lockfile, rồi lưu Dockerfile và chạy `docker build -t interview-app .` và `docker run --rm -p 127.0.0.1:3000:3000 interview-app`.

```json
{
  "name": "interview-app",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "build": "node --check server.js && node -e \"require('node:fs').mkdirSync('dist',{recursive:true});require('node:fs').copyFileSync('server.js','dist/server.js')\""
  }
}
```

```js
const http = require("node:http");
const server = http.createServer((_req, res) => res.end("ready\n"));
server.listen(3000, "0.0.0.0");
process.on("SIGTERM", () => {
  server.close((error) => { process.exitCode = error ? 1 : 0; });
});
```

```dockerfile
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY server.js ./
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
COPY --from=build --chown=node:node /app/dist/server.js ./dist/server.js
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

Kết quả mong đợi: request tới `http://127.0.0.1:3000` trả `ready`. Stage build kiểm syntax và chép artifact. Stage cuối chỉ copy artifact của app từ stage build và chạy với user `node`, với base runtime vẫn có các file có sẵn của nó. Lab dùng Node built-in nên runtime không cần cài package. Entrypoint có sẵn của image dùng `exec` để thay chính nó bằng Node. `docker stop` cho handler cơ hội đóng HTTP server trong hạn. Khi vận hành, chọn tag hoặc digest base theo chính sách tái lập build và cập nhật bản vá. [Node Docker, entrypoint](https://github.com/nodejs/docker-node/blob/main/docker-entrypoint.sh)

**Lỗi thường gặp** Copy artifact có import production dependency mà không copy hoặc cài các dependency đó ở runtime.

**Ứng dụng production** Kiểm runtime image riêng trong pipeline. Một build stage thành công vẫn có thể cho image thiếu file, sai quyền hoặc sai kiến trúc.

### Ví dụ 2: Đợi PostgreSQL rồi mở kết nối trong network Compose

Lưu thành `compose.yaml` trong lab. Password dưới đây là giá trị minh họa cục bộ. Ví dụ pin PostgreSQL 17 để dùng đường mount dữ liệu của tag này. Chạy `docker compose up -d`, `docker compose ps -a` và `docker compose logs probe`.

```yaml
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: lab
      POSTGRES_DB: lab
      POSTGRES_PASSWORD: local-lab-password
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "lab", "-d", "lab"]
      interval: 2s
      timeout: 1s
      retries: 20
  probe:
    image: node:22-bookworm-slim
    depends_on:
      db:
        condition: service_healthy
    command:
      - node
      - -e
      - |
        const socket = require('node:net').connect(5432, 'db');
        socket.setTimeout(3000, () => socket.destroy(new Error('timeout')));
        socket.once('connect', () => {
          console.log('TCP connected');
          socket.end();
        });
        socket.once('error', (error) => {
          console.error(error.code || error.message);
          process.exitCode = 1;
        });
volumes:
  pgdata:
```

Kết quả mong đợi là DB healthy, probe in `TCP connected` và thoát 0. Compose đợi healthcheck, sau đó probe phân giải `db` trên mạng mặc định rồi kết nối TCP. `pg_isready` cho biết server nhận kết nối theo probe, và probe Node chỉ kiểm TCP. Muốn kiểm credential hoặc schema, chạy query thật bằng thông tin kết nối của ứng dụng. [PostgreSQL, pg_isready](https://www.postgresql.org/docs/17/app-pg-isready.html), [Docker, Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/)

**Lỗi thường gặp** Dùng cổng publish của host ở client chạy trong container.

**Ứng dụng production** Đặt probe tương ứng với điều kiện startup cần thiết. Tách retry hoặc reconnect của app khỏi việc sắp thứ tự startup của Compose.

### Ví dụ 3: Mô phỏng input của lớp install

Đoán khóa nào đổi nếu chỉ thay một dòng trong source. Mô hình này minh họa sự phụ thuộc giữa ba bước, không tái tạo checksum của BuildKit.

```js run
function keys(lock, source) {
  const manifests = JSON.stringify(["COPY manifests", lock]);
  const install = JSON.stringify([manifests, "RUN npm ci"]);
  const buildSource = JSON.stringify([install, "COPY source", source]);
  return [manifests, install, buildSource];
}

const first = keys("lock-v1", "source-v1");
for (const [label, lock, source] of [
  ["source edit", "lock-v1", "source-v2"],
  ["lock edit", "lock-v2", "source-v1"],
]) {
  const next = keys(lock, source);
  console.log(label + ":", next.map((value, i) => value === first[i] ? "hit" : "miss").join(" "));
}
```
```output
source edit: hit hit miss
lock edit: miss miss miss
```

Khóa bước install tham chiếu kết quả copy manifest. Khóa bước cuối có source và kết quả install. Sửa source chỉ đổi bước cuối theo mô hình, còn đổi lockfile ảnh hưởng cả ba bước.

**Lỗi thường gặp** Dùng `--no-cache` trong mọi lần build để sửa một lỗi stale cache chưa được xác định.

**Ứng dụng production** Chạy lại với `--progress=plain` để xác định input thực sự làm miss rồi điều chỉnh Dockerfile.

## comparison

| Nơi ghi | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Writable layer | Có sẵn cho mỗi container | Mất khi xóa container | File tạm tái tạo được |
| Named volume | Tách vòng đời dữ liệu khỏi container và dễ dùng lại theo tên | Cần kế hoạch backup, quyền truy cập và quản lý xóa volume | Data directory của DB cục bộ |
| Bind mount | Thấy file host ngay và chỉnh trực tiếp được | Phụ thuộc đường dẫn và quyền trên host, có thể che file có sẵn tại mount point | Dev loop, file config được quản lý trên host |

| Kiểu build | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Một stage | Dễ đọc, dễ có sẵn công cụ debug | Toolchain và file build có thể nằm trong image cuối | Lab hoặc image chuyên build |
| Multi-stage | Chỉ chọn artifact cần thiết sang stage cuối | Cần xác định đủ dependency, quyền và ABI tương thích | Runtime app cần footprint và phạm vi file nhỏ |
| Cache mount cho npm | Reuse dữ liệu tải xuống ngay cả khi bước cài phải chạy lại | Cache có thể bị evict và không thay lockfile | Build lặp trên builder có lưu cache |

## questions

### Q: Docker image và container khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: docker | project: -

**Ngắn:** Image là bộ filesystem và cấu hình đóng gói. Container là một instance được tạo từ image, có lớp ghi và cấu hình chạy của nó. Hai container có thể dùng chung image và ghi ra hai trạng thái khác nhau.

**Sâu:** Thay tag lúc build lại không tự thay filesystem nền của container cũ. Tạo lại container mới để dùng image mới và mount lại dữ liệu cần giữ. Bẫy follow-up là nhầm stop/start với remove/recreate. Stop/start giữ writable layer.

### Q: Docker volume là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: docker | project: -

**Ngắn:** Volume là storage do Docker quản lý, được mount vào container. Tôi dùng named volume cho dữ liệu cần giữ qua recreate. Khi thay container DB, tôi gắn lại đúng volume ở đúng data directory.

**Sâu:** Kiểm `docker inspect` để thấy source và destination thực tế. Với tag image DB khác, xác nhận data directory tương ứng. Bẫy follow-up: volume tồn tại chỉ chứng minh mount có thể dùng lại, chưa chứng minh có backup hoặc dữ liệu hiện tại ghi đúng vào mount đó.

### Q: Docker Compose dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: docker-compose | project: -

**Ngắn:** Compose mô tả nhiều service, network và volume bằng một cấu hình. Ví dụ, tôi bật app và DB cùng lúc, đặt chúng vào cùng network, rồi gọi DB qua tên service. Cấu hình startup có thể đợi healthcheck của DB.

**Sâu:** Compose điều phối service trên môi trường Docker đang chọn. `build` mô tả cách tạo image và `image` nhận image đã đóng gói. Bẫy follow-up: publish cổng DB không cần cho app container cùng network, nhưng có thể cần cho client trên host.

### Q: Multi-stage build là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: docker | project: -

**Ngắn:** Tôi build ở một stage có toolchain rồi copy artifact cần chạy sang stage runtime. Như vậy image app giữ đúng phần cần thiết để chạy. Tôi kiểm luôn production dependencies, quyền file và native addon ở stage cuối.

**Sâu:** `COPY --from` lấy artifact từ stage đã đặt tên. Nếu copy native addon từ Alpine sang runtime Debian, ABI hoặc libc có thể bất tương thích. Bẫy follow-up là nghĩ multi-stage tự loại tất cả bí mật khỏi build. Bí mật cần đường truyền phù hợp từ đầu, xem bài 8.4.

### Q: Vì sao đặt COPY package-lock.json trước COPY source?
> type: mechanism | difficulty: middle | priority: P1 | skills: docker | project: -

**Ngắn:** Tôi copy manifest và lockfile trước để lớp cài dependency chỉ phụ thuộc các đầu vào cần cài. Sửa source phía sau vẫn có thể reuse kết quả npm ci. Khi lockfile đổi, bước install phải được tính lại.

**Sâu:** Input cần gồm cả các manifest workspace và file cấu hình install thực sự dùng. `.dockerignore` tránh đưa node_modules và file thay đổi thường xuyên vào context. Bẫy follow-up: build script hoặc npm lifecycle script có thể phụ thuộc source, làm thứ tự tối ưu kia cần điều chỉnh.

### Q: Container gọi PostgreSQL qua localhost bị từ chối, bạn kiểm gì?
> type: practical | difficulty: middle | priority: P1 | skills: docker, docker-compose | project: -

**Ngắn:** Tôi xem app đang chạy bên host hay trong container. Nếu app nằm trong container riêng, localhost trỏ về chính nó. Tôi kiểm hai service có chung network rồi dùng tên DB và cổng nó lắng nghe trong container.

**Sâu:** Với lỗi DNS, kiểm tên service, network và alias. Nếu đã phân giải mà TCP bị từ chối, kiểm bind address, cổng và startup. Bẫy follow-up: host dùng cổng publish 5433 nhưng app nội bộ vẫn gọi 5432 trong ví dụ `5433:5432`.

### Q: depends_on có đợi DB sẵn sàng không?
> type: mechanism | difficulty: middle | priority: P1 | skills: docker-compose | project: -

**Ngắn:** Dạng ngắn đợi service dependency bắt đầu chạy. Nếu cần đợi healthcheck pass, tôi khai báo `condition: service_healthy`. App vẫn cần xử lý mất kết nối sau startup.

**Sâu:** Probe có thể chỉ kiểm server chấp nhận kết nối, trong khi credential hoặc migration chưa phù hợp với app. Với job migration chạy một lần, có thể dùng dependency `service_completed_successfully` và thiết kế migration idempotent ở nơi phù hợp. Bẫy follow-up: healthy khi startup không bảo đảm DB luôn healthy về sau.

### Q: Vì sao docker stop chưa cho app chạy cleanup?
> type: production | difficulty: middle | priority: P1 | skills: docker | project: -

**Ngắn:** Tôi xem process nào là PID 1, có shell bọc Node không và signal nào được cấu hình. Nếu wrapper chỉ cần chuẩn bị rồi chạy app, tôi dùng `exec` để Node thay thế shell và nhận tín hiệu trực tiếp. Sau đó tôi kiểm handler có đóng server và pool trước khi hết grace period không.

**Sâu:** Exec form chỉ mô tả cách khởi chạy. Nếu entrypoint là một script vẫn tạo child mà không exec, phải sửa script hoặc dùng init phù hợp. Bẫy follow-up: bắt SIGTERM mà quên đóng handle có thể kéo dài đến lúc Docker dùng SIGKILL.

### Q: Vì sao chạy non-root vẫn gặp EACCES ở thư mục dữ liệu?
> type: follow-up | difficulty: middle | priority: P1 | skills: docker | project: -

**Ngắn:** Tôi kiểm UID của process và quyền thư mục ở runtime. File trong image có thể đúng owner, nhưng volume hoặc bind mount lại che thư mục đó. Tôi sửa quyền ở đúng vùng mount mà app cần ghi.

**Sâu:** `COPY --chown` ảnh hưởng file copy trong image. Bind mount dùng quyền của source trên host daemon. Bẫy follow-up: chạy root để xem lỗi biến mất có thể hỗ trợ chẩn đoán, nhưng hợp đồng runtime cần xác định quyền tối thiểu và thư mục phải ghi.

### Q: Thay image rồi dữ liệu DB biến mất, bạn khoanh vùng thế nào?
> type: production | difficulty: middle | priority: P1 | skills: docker, docker-compose | project: -

**Ngắn:** Tôi xem DB đang ghi ở path nào và container mới mount volume nào vào path đó. Nếu trước đó dữ liệu nằm ở writable layer hoặc đang dùng volume khác tên, container mới có thể khởi tạo data directory rỗng.

**Sâu:** So mount destination, Compose project name và phiên bản image. Nâng major PostgreSQL còn cần quy trình tương thích dữ liệu riêng. Bẫy follow-up: khi thấy DB rỗng, dừng các bước có thể ghi hay xóa volume trước khi kiểm volume cũ và bản backup.

## cases

### Case: Sửa HTTP handler làm npm ci chạy lại
> group: deployment | tech: docker | priority: P1 | project: -

#### Scenario
Case minh họa: Dockerfile image Node chép cả `server.js` cùng `package.json` và lockfile trước `npm ci`.

#### Symptom
Build lần hai chỉ sửa chuỗi trong `server.js` vẫn chạy lại `npm ci`.

#### Root Cause
Source nằm trong input của `COPY` đứng trước install, nên đổi source đổi đầu vào của bước install.

#### Reproduction
Dùng thư mục của ví dụ 1 và thay Dockerfile bằng từng bản. Build mỗi bản một lần, sửa response của `server.js`, build lại với `docker build --progress=plain -t cache-lab .`. Giữ cùng builder và base image.

#### Debugging
Xem dòng `npm ci` có `CACHED` và bước copy nào có cache miss đầu tiên.

#### Tools
BuildKit plain progress và diff hai lần build context.

#### Solution
Copy hai manifest trước install, rồi copy file app cần ở sau.

#### Code Before
```dockerfile
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json server.js ./
RUN npm ci
CMD ["node", "server.js"]
```

#### Code After
```dockerfile
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY server.js ./
CMD ["node", "server.js"]
```

#### Trade-off
Tách input giúp reuse cache cho module đơn. Project có workspaces hoặc postinstall dùng source cần copy thêm input tương ứng trước install.

#### Prevention
Kiểm hai lần build với thay đổi source và thay đổi lockfile. Ghi lại bước nào cần miss trong mỗi trường hợp.

#### Interview Answer
Tôi nhìn bước mất cache đầu tiên. Source đang đi vào lớp trước npm ci, nên tôi chuyển nó xuống dưới sau khi kiểm script cài thật sự cần những file nào.

### Case: TCP probe quay vào loopback của chính app container
> group: deployment | tech: docker-compose, docker | priority: P1 | project: -

#### Scenario
Case minh họa: Lab Compose ở ví dụ 2 đang có DB healthy. Một probe chạy trong service app cùng network.

#### Symptom
Kết nối `127.0.0.1:5432` báo `ECONNREFUSED` dù DB đã nhận kết nối.

#### Root Cause
Địa chỉ đó là loopback của container probe. PostgreSQL đang lắng nghe trong container `db`.

#### Reproduction
Từ thư mục Compose ở ví dụ 2, chạy `docker compose up -d db` và đợi DB healthy. Chạy từng lệnh trong Bash. Probe trước thoát 1, probe sau in `connected`.

#### Debugging
So đích được in trong lỗi với cấu hình network. Kiểm `docker compose ps` và thử phân giải `db` từ image probe.

#### Tools
`docker compose run`, TCP socket Node và trạng thái health.

#### Solution
Chỉ đổi host của TCP socket sang tên service của DB.

#### Code Before
```bash
docker compose run --rm --no-deps probe node -e '
  const s = require("node:net").connect(5432, "127.0.0.1");
  s.on("connect", () => { console.log("connected"); s.end(); });
  s.on("error", (e) => { console.log(e.code); process.exitCode = 1; });
'
```

#### Code After
```bash
docker compose run --rm --no-deps probe node -e '
  const s = require("node:net").connect(5432, "db");
  s.on("connect", () => { console.log("connected"); s.end(); });
  s.on("error", (e) => { console.log(e.code); process.exitCode = 1; });
'
```

#### Trade-off
Tên service cho phép container DB đổi IP. Client vẫn phải tạo kết nối mới khi socket hiện tại bị đóng.

#### Prevention
Dùng riêng cấu hình kết nối của host và container. Chạy probe từ đúng nơi app chạy trước khi phân tích credential.

#### Interview Answer
Tôi sẽ probe từ container app. Nếu nó đang gọi chính loopback của nó, tôi đổi sang db:5432 trên mạng chung rồi kiểm kết nối tiếp tới lớp SQL.

### Case: Shell wrapper giữ tín hiệu dừng trước khi tới Node
> group: reliability | tech: docker | priority: P1 | project: -

#### Scenario
Case minh họa: App Node cần log khi nhận SIGTERM. Lệnh `CMD` dạng shell chạy thêm một bước sau khi Node thoát.

#### Symptom
Container bắt đầu chạy nhưng `docker stop -t 3` không thấy log `TERM received` từ Node ở bản shell wrapper thông thường.

#### Root Cause
Shell là process chính và đang đợi Node. Script không chuyển tiếp signal tới child.

#### Reproduction
Trong thư mục Bash lab, lưu fixture Node bên dưới. Build từng Dockerfile với tag `signal-lab`. Chạy `docker run -d --name signal-lab-run signal-lab`, đợi log `running`, rồi `docker stop -t 3 signal-lab-run` và `docker logs signal-lab-run`. Xóa container lab đã dừng bằng `docker rm signal-lab-run` trước khi chạy bản kế tiếp.

```js
// worker.js
const timer = setInterval(() => {}, 1000);
process.on("SIGTERM", () => {
  console.log("TERM received");
  clearInterval(timer);
});
console.log("running");
```

#### Debugging
Kiểm `docker top signal-lab-run` khi còn chạy. So cây process và log tại thời điểm Engine yêu cầu dừng.

#### Tools
Docker Linux containers, `docker top`, `docker stop` và `docker logs`.

#### Solution
Đặt Node làm process trực tiếp bằng exec form. Dòng echo trong shell fixture chỉ giúp giữ wrapper sống, không thuộc quy trình shutdown của app.

#### Code Before
```dockerfile
FROM node:22-bookworm-slim
WORKDIR /app
COPY worker.js ./
CMD node worker.js; echo "wrapper complete"
```

#### Code After
```dockerfile
FROM node:22-bookworm-slim
WORKDIR /app
COPY worker.js ./
CMD ["node", "worker.js"]
```

#### Trade-off
Gọi Node trực tiếp làm signal dễ lần theo. Nếu wrapper cần công việc hậu kỳ, có thể để app xử lý shutdown hoặc dùng một parent được viết để forward signal và đợi child đúng cách.

#### Prevention
Test dừng image cuối sau khi handler đã cài. So log cleanup và hạn stop trong cấu hình chạy thật.

#### Interview Answer
Tôi sẽ kiểm cây process rồi xem signal dừng đến ai. Với worker này tôi chạy thẳng Node, sau đó xác nhận handler nhận TERM và kết thúc công việc trong hạn.

### Case: Bản ghi import mất sau khi thay container tiện ích
> group: data-consistency | tech: docker | priority: P1 | project: -

#### Scenario
Case minh họa: Container ghi file trạng thái import vào `/data` rồi thoát. Lần chạy kế tiếp cần đọc lại file ấy.

#### Symptom
Lần đọc báo `cat: can't open '/data/import.txt'` sau khi container ghi đã được xóa.

#### Root Cause
File chỉ nằm trong writable layer của container ghi. `--rm` xóa container đó sau khi thoát.

#### Reproduction
Chạy hai cặp lệnh Bash trong lab. Bản trước báo thiếu file ở lệnh đọc. Bản sau dùng một named volume riêng mang tên `interview-import-data` và in `done`.

#### Debugging
So source và destination của mount ở lệnh ghi và lệnh đọc. Kiểm chính xác path mà app ghi.

#### Tools
`docker run`, `docker volume inspect` và đường dẫn file trong container.

#### Solution
Mount cùng named volume vào cùng path ở cả hai lần chạy.

#### Code Before
```bash
docker run --rm alpine:3 sh -c 'mkdir -p /data && echo done > /data/import.txt'
docker run --rm alpine:3 cat /data/import.txt
```

#### Code After
```bash
docker run --rm -v interview-import-data:/data alpine:3 sh -c 'mkdir -p /data && echo done > /data/import.txt'
docker run --rm -v interview-import-data:/data alpine:3 cat /data/import.txt
```

#### Trade-off
Volume giữ dữ liệu qua container mới và chiếm dung lượng đến khi được dọn. Môi trường nhiều host cần xem loại storage và chiến lược backup phù hợp.

#### Prevention
Lập danh sách đường dẫn ghi bền và thực hiện một lần recreate trong lab để kiểm dữ liệu vẫn đọc được.

#### Interview Answer
Tôi nhìn vào đường dẫn ghi và mount của hai lần chạy. Khi file đang sống trong writable layer, tôi đưa path đó vào volume rồi thử lại bằng một container mới.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Docker | Technical Skills + Experience | DNA Explorer | Đóng gói app Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Dẫn phạm vi đóng gói. Trình bày Dockerfile thực tế nếu có, còn multi-stage và PID 1 trong bài là kiến thức bổ trợ phỏng vấn. |
| Docker Compose | Experience | DNA Explorer | Đóng gói app Node.js và PostgreSQL với Docker Compose. | Có minh chứng dự án | Nói rõ các service theo dữ kiện đã ghi. Chỉ mô tả network, volume hoặc probe của dự án nếu có cấu hình thật để đối chiếu. |

## english

### EN: How does an image become a running container?

**VI:** Image trở thành container đang chạy thế nào?

**Answer:** Docker uses the image files and configuration to create a container. It gives the container a writable layer and starts the configured process.

**Answer VI:** Docker dùng file và cấu hình image để tạo container. Nó cấp một lớp ghi và khởi chạy process đã cấu hình.

**Vocabulary:** writable /ˈraɪtəbəl/ ghi được, process /ˈprɑˌsɛs/ tiến trình

**Grammar:** `To create` chỉ mục đích trong `uses the image ... to create`.

### EN: Why copy dependency files before application code?

**VI:** Vì sao copy file dependency trước mã ứng dụng?

**Answer:** Docker can reuse the install step if those files stay the same. When I change only the source, the build can start again from the source copy step.

**Answer VI:** Docker có thể dùng lại bước cài nếu các file đó giữ nguyên. Khi tôi chỉ đổi source, build có thể chạy lại từ bước copy source.

**Vocabulary:** reuse /ˌriˈjuz/ dùng lại, dependency /dɪˈpɛndənsi/ thành phần phụ thuộc

**Grammar:** `If + hiện tại đơn` nêu điều kiện dùng lại.

### EN: Why does the app use db as the host name?

**VI:** Vì sao app dùng db làm hostname?

**Answer:** The app and database share a Compose network. Docker resolves the service name on that network, so the app can reach the database through that name.

**Answer VI:** App và database dùng chung mạng Compose. Docker phân giải tên service trên mạng đó, nên app tìm được database qua tên này.

**Vocabulary:** resolve /rɪˈzɑlv/ phân giải, reach /ritʃ/ kết nối tới

**Grammar:** `So` nối nguyên nhân với kết quả.

### EN: What does a health check tell Compose?

**VI:** Healthcheck cho Compose biết điều gì?

**Answer:** It tells Compose whether a probe has passed. With a healthy dependency condition, Compose can wait for the database before starting the app.

**Answer VI:** Nó cho Compose biết probe đã pass hay chưa. Với điều kiện dependency healthy, Compose có thể đợi database trước khi chạy app.

**Vocabulary:** probe /proʊb/ phép thăm dò, healthy /ˈhɛlθi/ đang khỏe

**Grammar:** `Before + V-ing` chỉ thứ tự giữa hai bước.

### EN: How can a container keep its data after recreation?

**VI:** Container giữ dữ liệu sau khi tạo lại bằng cách nào?

**Answer:** I mount a named volume where the app writes its data. The new container mounts the same volume and reads the saved files.

**Answer VI:** Tôi mount named volume ở nơi app ghi dữ liệu. Container mới mount lại cùng volume và đọc các file đã lưu.

**Vocabulary:** mount /maʊnt/ gắn vùng lưu, saved /seɪvd/ đã lưu

**Grammar:** `Where the app writes its data` xác định vị trí mount.

### EN: Why use exec form for a Node command?

**VI:** Vì sao dùng exec form cho lệnh chạy Node?

**Answer:** It lets Docker start Node directly when there is no wrapper. Node can then receive the stop signal and close the resources it owns.

**Answer VI:** Nó giúp Docker khởi chạy Node trực tiếp khi không có wrapper. Node có thể nhận tín hiệu dừng và đóng tài nguyên của nó.

**Vocabulary:** directly /dəˈrɛktli/ trực tiếp, resource /ˈriˌsɔrs/ tài nguyên

**Grammar:** `The resources it owns` lược đại từ quan hệ trước `it owns`.

## quick-review

### Key concepts

- Image cung cấp filesystem nền và cấu hình. Container có lớp ghi riêng, còn named volume giữ dữ liệu ngoài vòng đời container.
- Compose nối service bằng network và sắp xếp dependency khởi động. Service name có nghĩa trên mạng chung.

### Mechanisms

- Copy manifest trước install để thay đổi source không đụng input install. Chép đủ workspace manifest và config nếu install dùng chúng.
- Multi-stage chọn artifact cho runtime. `USER` xác định user chạy app, và quyền của file hoặc mount cần kiểm riêng.
- Exec form giúp bỏ shell wrapper. Process nhận stop signal cần kết thúc trong grace period và dọn tài nguyên phù hợp.

### Common mistakes

- Gọi `localhost` từ app container để tìm DB container. Kiểm service name và cổng nội bộ.
- Xem DB running là DB sẵn sàng nhận request của app. So tình trạng container, health probe và query thật.
- Recreate DB với volume sai path hoặc sai tên. Kiểm mount và phiên bản data directory trước khi tạo lại.

### Production solutions

- Đọc build log theo từng bước khi cache miss. Kiểm image runtime riêng bằng smoke test và lệnh stop.
- Sử dụng healthcheck cho startup, cùng timeout và retry/reconnect của app cho gián đoạn lúc đang chạy.
- Tách storage bền, kiểm quyền user tại mount và thử phục hồi dữ liệu bằng container mới.

### Interview keywords

- Build context, layer cache, multi-stage, non-root, exec form, PID 1, stop signal, named volume, Compose DNS, service_healthy.

### Câu hỏi đào sâu

- Khi image runtime chạy được trên máy dev nhưng lỗi native addon ở môi trường khác, bạn so kiến trúc, distro và stage nào trước?
- Nếu DB probe pass nhưng app lỗi ngay câu query đầu, bằng chứng nào tách được lỗi credential, schema và mạng?
