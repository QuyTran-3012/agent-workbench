Vì sao gọi setter rồi vẫn đọc số cũ, và vì sao Effect kết nối lại dù component vẫn nằm trên màn hình? Bài này theo dấu snapshot, hàng đợi state và vòng đời của một đồng bộ bên ngoài React. Khi phỏng vấn về UI React, bạn có thể giải thích một callback dùng dữ liệu từ lượt render nào và chứng minh cách sửa bằng một lần tái hiện nhỏ.

## objectives

- Dự đoán state sau một chuỗi update thay thế và functional updater.
- Xác định dependency của Effect từ các giá trị reactive mà setup và cleanup đọc.
- Dự đoán thứ tự setup và cleanup khi đổi dependency, unmount và bật Strict Mode ở root.
- Tìm được lượt render tạo callback cũ và chọn cách đọc phù hợp với yêu cầu nghiệp vụ.
- Tái hiện phản hồi đến sai thứ tự và chặn kết quả của lượt đồng bộ đã hết hiệu lực.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| Hook | /hʊk/ | hàm Hook | API để component dùng state, context hoặc các tính năng khác của React |
| snapshot | /ˈsnæpˌʃɑt/ | ảnh chụp giá trị | Props và state mà React cung cấp cho một lượt render |
| updater | /ʌpˈdeɪtɚ/ | hàm cập nhật | Nhận state đang chờ và trả state kế tiếp |
| batching | /ˈbætʃɪŋ/ | gom cập nhật | Xử lý nhiều update cùng nhau để giảm công việc render |
| effect | /ɪˈfɛkt/ | Effect | Đồng bộ component đã commit với hệ thống bên ngoài |
| dependency | /dɪˈpɛndənsi/ | giá trị phụ thuộc | Giá trị reactive tham gia quyết định lúc đồng bộ lại |
| cleanup | /ˈklinˌʌp/ | bước dọn dẹp | Hàm setup trả về để kết thúc lượt đồng bộ tương ứng |
| stale closure | /steɪl ˈkloʊʒɚ/ | closure đọc giá trị cũ | Callback tiếp tục đọc binding thuộc render cũ khi nghiệp vụ cần giá trị mới |
| subscription | /səbˈskrɪpʃən/ | đăng ký nhận cập nhật | Kết nối với nguồn sự kiện hoặc dữ liệu bên ngoài |
| ref | /rɛf/ | ô tham chiếu | Object bền qua các lượt render của cùng instance, với trường `current` có thể ghi |
| race condition | /reɪs kənˈdɪʃən/ | lỗi phụ thuộc thứ tự | Kết quả sai khi các tác vụ hoàn tất theo một thứ tự hợp lệ nhưng bất ngờ |

## fundamentals

### WHAT: State theo lượt render, Effect theo lượt đồng bộ

`useState(initial)` trả state của render hiện tại và setter ổn định trong vòng đời instance. Current handler đã được tạo với snapshot đó. Setter yêu cầu cập nhật cho render sau. Nếu state là object, hãy thay reference trên nhánh đổi để render cũ vẫn đọc snapshot nhất quán. Với bài toán nhiều chuyển trạng thái liên quan, `useReducer` gom logic chuyển đổi vào một hàm thuần.

`useEffect(setup, deps)` mô tả cách bắt đầu đồng bộ với một nguồn bên ngoài và cách dừng lượt đồng bộ đó. Component có thể mount một lần nhưng một Effect của nó kết nối nhiều lần khi ID hoặc cấu hình đổi. Setup chạy trên client, sau khi công việc render tương ứng được commit. Tách câu hỏi «state hiện tại là gì?» khỏi «kết nối nào đang còn sống?». [React, State as a Snapshot](https://react.dev/learn/state-as-a-snapshot), [React, Lifecycle of Reactive Effects](https://react.dev/learn/lifecycle-of-reactive-effects)

### WHY: Callback hợp lệ về JavaScript vẫn có thể sai nghiệp vụ

Khi một interval giữ callback của lần render đầu, mỗi tick có thể tính từ cùng một `count`. Closure vẫn hoạt động đúng theo JavaScript, xem bài 1.2. Điều cần xác định là callback nên giữ giá trị lúc bắt đầu thao tác hay đọc trạng thái mới nhất. Ví dụ, dữ liệu gửi từ nút xác nhận thường nên chụp tại lúc bấm, còn bộ đếm phải cộng trên state đang chờ mới nhất.

### HOW: Khai báo phụ thuộc theo quan hệ với tài nguyên

Gọi `useState` và các Hook như `useEffect` ở cấp cao nhất của function component hoặc custom Hook, trước mọi early return. Đặt điều kiện vào trong setup hoặc tách component có vòng đời riêng. API `use` của React 19 có quy tắc riêng cho điều kiện và vòng lặp. Với Effect, liệt kê props, state, biến và hàm khai báo trong component mà setup hoặc cleanup đọc. Setter của `useState` có identity ổn định. Nếu object chỉ dùng để tạo kết nối, tạo nó ngay trong setup từ các dependency cần thiết. [React, Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks), [React, use](https://react.dev/reference/react/use)

### Khi nào dùng, khi nào không

- Tính subtotal từ các dòng ngay khi render. Nếu cần gửi subtotal tại lúc người dùng bấm xác nhận, làm trong event handler. Bài 2.3 bàn về quyền sở hữu dữ liệu giữa các component.
- Dùng `useEffect` để quản lý timer, kết nối hoặc tìm kiếm theo query hiện tại. Trả cleanup tương ứng. Nếu kết quả async có thể đến sau cleanup, chặn ghi kết quả lỗi thời và cân nhắc hủy request.
- Dùng `useLayoutEffect` khi cần đo DOM đã commit và sửa layout trước paint, ví dụ đặt tooltip theo chiều cao đo được. Công việc đồng bộ ở đó chặn paint. Đăng ký kết nối thông thường dùng `useEffect`. [React, useLayoutEffect](https://react.dev/reference/react/useLayoutEffect)

### Hiểu lầm thường gặp

- `[]` mô tả Effect không có dependency reactive. Một lần remount vẫn có setup mới. Strict Mode có thể chạy thêm chu kỳ thử trong development.
- `useEffect` chạy sau commit. React thường để browser paint trước Effect không do tương tác gây ra, nhưng tùy đường kích hoạt mà Effect có thể chạy trước paint. Tránh lấy paint làm ranh giới đồng bộ của `useEffect`.
- Ghi `ref.current` không lên lịch render. Giữ dữ liệu cần hiển thị trong state và giới hạn thao tác với ref vào event handler hoặc Effect, trừ mẫu khởi tạo ref dự đoán được. [React, useEffect](https://react.dev/reference/react/useEffect), [React, useRef](https://react.dev/reference/react/useRef)

## internals

Giả sử người dùng mở kênh A, chuyển sang B rồi rời màn hình. Effect đăng ký kênh có dependency `[channelId]`. Bảng theo một Effect, bỏ qua Strict Mode để thấy luồng cơ bản.

| Bước | React hoặc ứng dụng làm gì | Hệ quả |
|---|---|---|
| 1. Render A | Hàm component đọc `channelId = "A"` và tạo setup của render A | Chưa đăng ký nguồn ngoài trong lúc tính JSX |
| 2. Sau commit A | React chạy setup theo lịch của `useEffect` | Kết nối A giữ callback của lượt A |
| 3. Setter chọn B | React xếp update và tính snapshot mới khi render | Handler đang chạy vẫn thấy snapshot lúc nó được tạo |
| 4. Sau commit B | Vì dependency đã đổi theo `Object.is`, React chạy cleanup A trước setup B theo lịch của `useEffect` | Cleanup đọc đúng ID và tài nguyên mà setup A đã giữ |
| 5. Unmount | React chạy cleanup của lượt đồng bộ B | Kết nối B kết thúc |

Với mỗi ô state, `setCount(7)` là một yêu cầu thay giá trị bằng 7. `setCount(c => c + 1)` biểu diễn phép chuyển từ giá trị đang chờ. Ví dụ, bắt đầu từ 0, thay bằng 5 rồi cộng 1 cho kết quả 6. Updater phải thuần. React có thể gọi kiểm tra thêm trong development và bỏ kết quả của một lần gọi. Nếu state mới bằng state cũ theo `Object.is`, React có thể bỏ qua render lại component và các con của nó. Trong một số trường hợp, React vẫn gọi component trước khi bỏ qua các con. [React, Queueing a Series of State Updates](https://react.dev/learn/queueing-a-series-of-state-updates), [React, useState](https://react.dev/reference/react/useState)

Bỏ đối số dependency thì Effect chạy lại sau mỗi commit mà component render. Dùng `[]` thì React không có giá trị nào để so khi component cập nhật. Dùng `[channelId, intervalMs]` thì từng phần tử được so với lượt trước bằng `Object.is`. Danh sách có số phần tử cố định, viết inline. Cleanup có thể chạy dù DOM của component vẫn còn, vì nó kết thúc một lượt đồng bộ.

React 18 với `createRoot` mở rộng automatic batching sang các cập nhật trong cùng callback timer, Promise hoặc native event. React 19 tiếp tục hành vi đó và đã bỏ `ReactDOM.render` cũ. Batching không biến nhiều lần bấm riêng hay phần trước và sau `await` thành một transaction. Strict Mode ở root có chu kỳ setup → cleanup → setup bổ sung lúc mount trong dev ở React 18/19. Tài liệu React 19 nêu ngoại lệ khi Strict Mode chỉ bọc một nhánh dưới root: Effect không chạy thêm ở lần mount đầu của nhánh đó. [React 18, Upgrade Guide](https://react.dev/blog/2022/03/08/react-18-upgrade-guide), [React 19, Upgrade Guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide), [React, StrictMode](https://react.dev/reference/react/StrictMode)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ một ô cho mỗi Hook thông thường theo thứ tự gọi và một hàng đợi riêng cho mỗi state. React triển khai Hooks dựa trên dữ liệu gắn với Fiber. Cấu trúc cụ thể, thứ tự xử lý theo ưu tiên và tối ưu tính sớm là chi tiết nội bộ. Để debug code ứng dụng, dựa vào hợp đồng về snapshot, updater thuần, thứ tự Hook và cleanup. Xem bài 2.1 về công việc render có thể bị bỏ trước commit.

## workflow

```flow
title: Lần theo một callback được Effect đăng ký
Chụp snapshot | Render đầu nhận count bằng 0 và tạo setup cho interval.
Bắt đầu đồng bộ | Setup đăng ký callback giữ binding count của render đầu.
Tick đầu | Callback tính 0 + 1 và yêu cầu React cập nhật state.
Commit mới | UI hiển thị 1, interval vẫn giữ callback cũ khi dependency giữ nguyên.
Tick tiếp theo | Callback đọc lại 0, nên tiếp tục yêu cầu đặt state bằng 1.
```

Đọc từ trên xuống và ghi hai giá trị riêng ở từng bước: số trên UI và số callback thực sự đọc. Trong **Stale Closure**, bấm **Tick x3** với chế độ functional updater. Cột trái kẹt ở 1, cột phải lên 3. Bấm **Người dùng bấm +1** rồi tick tiếp để thấy cột trái còn có thể tụt về 1. Đổi sang chế độ đủ dependency và so bộ đếm Effect với chế độ updater. Chế độ ref của simulator giữ mirror đồng bộ bằng mô hình riêng, nên dùng nó để so đường đọc, không suy ra phải viết ref trong render.

## code

### Ví dụ 1: Xen yêu cầu thay thế và hàm cập nhật

Mô hình JS thuần của hàng đợi cùng một state, bỏ qua ưu tiên và lập lịch.

```js run
function applyUpdates(base, updates) {
  return updates.reduce((pending, update) => update(pending), base);
}

const count = 2;
console.log("replacements:", applyUpdates(count, [() => count + 1, () => count + 1]));
console.log("updaters:", applyUpdates(count, [c => c + 1, c => c + 1]));
console.log("mixed:", applyUpdates(count, [c => c + 1, () => 10, c => c * 2]));
console.log("snapshot:", count);
```
```output
replacements: 3
updaters: 4
mixed: 20
snapshot: 2
```

Hai yêu cầu đầu đều dùng snapshot 2 nên đều đặt 3. Hai updater cộng dồn trên state đang chờ. Trong ví dụ xen kẽ, yêu cầu đặt 10 thay kết quả cộng trước đó rồi updater nhân đôi. Biến `count` của caller vẫn là 2.

**Lỗi thường gặp** Đọc `count` sau setter để dựng payload của lượt tiếp theo.

**Ứng dụng production** Khi một click thêm hai đơn vị vào lượng đã chọn, biểu diễn phép tăng thành update trên giá trị trước. Khi payload cần giá trị đã tính tại click, truyền giá trị đó tường minh.

### Ví dụ 2: Tách cấu hình tạo bên trong setup

Chạy component mặc định sau trong một app React 18/19 dùng JSX. Bấm «Đổi nháp», «Đổi kênh» rồi tháo component. Quan sát log, chạy không bọc Strict Mode để dễ theo dõi luồng cơ bản.

```jsx
import { useEffect, useState } from "react";

function connect({ channelId }) {
  console.log("open", channelId);
  return () => console.log("close", channelId);
}

export default function ChannelSettings() {
  const [channelId, setChannelId] = useState("A");
  const [draft, setDraft] = useState(0);
  useEffect(() => {
    const options = { channelId };
    return connect(options);
  }, [channelId]);

  return <>
    <button onClick={() => setDraft(n => n + 1)}>Đổi nháp {draft}</button>
    <button onClick={() => setChannelId("B")}>Đổi kênh</button>
  </>;
}
```

Log lần lượt là `open A`, `close A`, `open B`, `close B`. Click đổi nháp có render mới nhưng cùng ID. Click đổi kênh làm cleanup đọc tài nguyên A từ lần setup trước rồi mở B. Lúc tháo component, B được đóng.

**Lỗi thường gặp** Dựng `options` trong thân component rồi đưa object mới vào dependency. Lúc đó sửa nháp cũng có thể ngắt kết nối.

**Ứng dụng production** Đưa cấu hình dành riêng cho socket vào setup. Những tham số xác định đích kết nối như URL hoặc ID vẫn nằm trong dependency.

### Ví dụ 3: Đọc cài đặt hiện tại khi nguồn bên ngoài báo sự kiện

Trong React 19.2, Effect Event cho phép lần xử lý sự kiện của Effect đọc giá trị mới nhất đã commit. Mount component sau trong môi trường JSX và bật tắt chuông. Chạy `window.dispatchEvent(new Event("job-finished"))` trong console ở mỗi trạng thái.

```jsx
import { useEffect, useEffectEvent, useState } from "react";

export default function JobAlerts() {
  const [muted, setMuted] = useState(false);
  const notify = useEffectEvent(() => {
    if (!muted) console.log("play sound");
  });

  useEffect(() => {
    function listener() {
      notify();
    }
    window.addEventListener("job-finished", listener);
    return () => window.removeEventListener("job-finished", listener);
  }, []);

  return <button onClick={() => setMuted(m => !m)}>
    {muted ? "Bật chuông" : "Tắt chuông"}
  </button>;
}
```

Lúc chưa tắt chuông, event in `play sound`. Sau khi tắt, cùng listener gọi Effect Event nhưng không in gì. Nếu tháo component, cleanup gỡ listener.

**Lỗi thường gặp** Dùng Effect Event để giấu ID mà setup trực tiếp dùng để chọn nguồn đăng ký, hoặc truyền Effect Event xuống component khác. Quy tắc lint bảo vệ ranh giới này.

**Ứng dụng production** Khi một cài đặt chỉ điều khiển cách phản ứng trước thông báo đến, đọc cài đặt trong Effect Event. Giữ mọi tham số quyết định nguồn đăng ký trong Effect. [React 19.2, useEffectEvent](https://react.dev/blog/2025/10/01/react-19-2#useeffectevent), [React, useEffectEvent](https://react.dev/reference/react/useEffectEvent)

## comparison

| Nhu cầu | Cách làm | Ưu điểm | Chi phí hoặc giới hạn |
|---|---|---|---|
| Cộng dựa trên state đang chờ | Functional updater | Kết hợp đúng nhiều lần cập nhật | Updater chỉ nhận state của ô đó, phải thuần |
| Đổi nguồn theo ID | Effect có `[id]` và cleanup | Tài nguyên theo ID đã commit | Có chi phí ngắt và kết nối khi ID đổi |
| Giữ handle của tài nguyên | Ref đọc và ghi trong Effect hoặc handler | Duy trì dữ liệu qua render mà không gây render | Phải quản lý vòng đời của handle |
| Đọc lựa chọn mới nhất khi có event từ Effect | `useEffectEvent` từ React 19.2 | Có giá trị đã commit mà không đăng ký lại theo lựa chọn đó | Chỉ dùng trong luồng Effect. Trên React 18 cần thiết kế phù hợp, ví dụ mirror ref đồng bộ trong Effect nếu độ trễ đó chấp nhận được |
| Thao tác do click cụ thể | Event handler | Gắn đúng với ý định và snapshot lúc bấm | Tác vụ bất đồng bộ vẫn cần xử lý lỗi và vòng đời nếu ghi kết quả vào UI |

## questions

### Q: React Hooks là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Hook là API để function component dùng tính năng của React, như state hoặc Effect. Với các Hook có trạng thái, tôi gọi ở đầu component hoặc custom Hook để giữ thứ tự gọi ổn định giữa các lượt render.

**Sâu:** Tách điều kiện vào trong phần setup hoặc đặt Hook vào component con chỉ mount ở nhánh cần nó. Thứ tự gọi cho phép React gắn lần gọi hiện tại với dữ liệu của lần trước. **Bẫy follow-up.** `use` từ React 19 có quy tắc riêng, gọi được trong điều kiện hoặc vòng lặp nhưng vẫn phải thuộc component hay Hook.

### Q: useEffect dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: react | project: -

**Ngắn:** Tôi dùng Effect khi component cần giữ một hệ thống bên ngoài khớp với dữ liệu đã render, như đăng ký theo ID kênh. Setup mở kết nối, cleanup đóng đúng kết nối đó khi ID đổi hoặc khi rời màn hình.

**Sâu:** Từng Effect có vòng đời đồng bộ riêng. Nếu hai nguồn có lý do bắt đầu và dừng khác nhau, tách hai Effect để dependency của nguồn này không khởi động lại nguồn kia. **Bẫy follow-up.** Cleanup có thể chạy ở một update bình thường ngay trước setup mới.

### Q: useEffect và useLayoutEffect khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Layout Effect chạy trong commit, sau khi DOM liên quan đã được cập nhật và trước khi browser vẽ. Tôi dùng nó nếu phải đo DOM và sửa vị trí ngay. Với timer hay socket, tôi dùng Effect thường chạy sau commit.

**Sâu:** Layout Effect và cập nhật state đồng bộ phát sinh từ nó có thể chặn browser repaint. Effect thường có lịch linh hoạt hơn tùy nguyên nhân cập nhật. **Bẫy follow-up.** Server render không có layout của browser để đo. Một cuộc đo cần thực hiện sau khi component chạy ở client.

### Q: Stale closure là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Đó là khi callback vẫn đọc props hay state từ render đã tạo nó, nhưng nghiệp vụ cần giá trị hiện tại. Tôi sẽ tìm nơi đăng ký callback, rồi xem cần tạo lại đăng ký, dùng updater hay đọc dữ liệu hiện tại theo cơ chế khác.

**Sâu:** Closure của từng render có binding riêng. Với `setCount(count + 1)`, biểu thức tính xong trước khi gọi setter. Với `setCount(c => c + 1)`, React lấy giá trị đang chờ khi áp dụng updater. **Bẫy follow-up.** Nếu updater còn dùng prop `step` cũ, đổi sang dạng hàm chỉ sửa nguồn của `count`.

### Q: Vì sao gọi setState xong vẫn đọc được giá trị cũ?
> type: mechanism | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Biến trong handler đến từ snapshot của lượt render đã tạo handler. Setter gửi một yêu cầu cập nhật cho React. Ngay cả khi render mới đã chạy, handler cũ vẫn giữ binding của lượt cũ.

**Sâu:** Nếu cần truyền giá trị tiếp theo trong cùng handler và giá trị ấy xác định được từ snapshot, tính nó vào một biến rồi truyền cho cả setter và hàm còn lại. Nếu phải cộng dồn từ nhiều update, dùng updater thuần. **Bẫy follow-up.** `await setState(...)` không làm snapshot trong callback đổi hay cung cấp tín hiệu commit.

### Q: Vì sao cùng một Effect mở rồi đóng kết nối ngay khi mount?
> type: practical | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi sẽ kiểm tra đang chạy dev và Strict Mode có bọc root hay không. React chạy thêm một lượt setup và cleanup để kiểm tra khả năng dọn dẹp. Sau chu kỳ đó chỉ nên còn đúng một kết nối đang hoạt động.

**Sâu:** Đếm tài nguyên còn sống sau setup → cleanup → setup, rồi unmount và kiểm tra số còn lại bằng 0. Cờ ref bỏ qua setup lần hai có thể khiến màn hình không kết nối sau khi cleanup đã đóng tài nguyên. **Bẫy follow-up.** Production vẫn cleanup khi unmount hay dependency đổi. Chỉ chu kỳ kiểm tra thêm thuộc development.

### Q: Dependency là object cấu hình, vì sao gõ vào ô nháp lại mở socket mới?
> type: production | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi sẽ so object ở hai lượt render bằng `Object.is`. Nếu mỗi render tạo object mới thì Effect thấy dependency đổi. Tôi đưa cấu hình dành riêng cho socket vào setup và đặt các trường xác định kết nối vào danh sách dependency.

**Sâu:** Với `{ url, roomId }`, đưa cả hai vào danh sách. Một URL khác thì bản cũ phải đóng trước bản mới. Nếu object do caller cung cấp mang thêm tùy chọn ảnh hưởng kết nối, cần đưa từng tùy chọn liên quan vào hợp đồng. **Bẫy follow-up.** Sửa thuộc tính trên cùng object để identity không đổi có thể giữ nhầm cấu hình cũ.

### Q: Dùng ref thay cho state được không?
> type: follow-up | difficulty: middle | priority: P1 | skills: react | project: -

**Ngắn:** Với ID timer hay handle kết nối, tôi có thể giữ bằng ref vì UI không cần render lại khi giá trị đổi. Với số hoặc nhãn có mặt trên màn hình, tôi giữ trong state để React lên lịch cập nhật.

**Sâu:** Ref là một ô mutable có identity ổn định. Đọc một ref làm nguồn hiển thị khiến output phụ thuộc vào lần ghi bên ngoài luồng render. **Bẫy follow-up.** Đưa `ref.current` vào dependency không tạo subscription. React chỉ có cơ hội so sánh ở một lượt render đã được kích hoạt từ đường khác.

### Q: Hai lần lưu, lần cũ trả sau lần mới, UI nên nhận kết quả nào?
> type: production | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi hỏi trước màn hình cần báo từng lần lưu hay chỉ hiển thị lần gần nhất. Với yêu cầu chỉ hiển thị lần mới nhất, tôi gắn ID cho mỗi lần gửi và kiểm tra ID trước khi ghi kết quả vào UI.

**Sâu:** Hai lần bấm là hai tác vụ riêng. Cờ cleanup theo một Effect có thể hợp với read theo query, còn hành động lưu do click cần quản lý ID tại đường event. **Bẫy follow-up.** Bỏ qua response cũ trên client không đảm bảo lần ghi mới nhất thắng ở server. Nếu cần, API phải có quy tắc version hoặc điều kiện cập nhật.

### Q: Một Effect có thể khai báo setup là async không?
> type: practical | difficulty: middle | priority: P0 | skills: react | project: -

**Ngắn:** Tôi giữ setup đồng bộ để có thể trả ngay hàm cleanup. Nếu phải tải dữ liệu, tôi gọi hàm async bên trong setup và xử lý cả lỗi lẫn việc lượt tải bị thay thế.

**Sâu:** Setup chỉ có thể trả cleanup hoặc không trả giá trị. Hàm `async` luôn trả Promise, trong khi React cần biết cách kết thúc lượt đồng bộ ngay. **Bẫy follow-up.** Abort request vẫn cần xử lý rejection. Nếu callback còn bước async sau fetch thì vẫn kiểm tra lượt tải trước khi ghi state.

## cases

Các block JSX là component mặc định cho một app React 18 hoặc 19 có JSX và client root. Chạy mỗi bản trong một lượt mount mới. Các bước ghi rõ khi cần Strict Mode ở root.

### Case: Bộ đếm nhịp dừng ở một dù timer vẫn chạy
> group: state | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Đồng hồ phiên chỉnh sửa cập nhật mỗi giây từ một interval duy nhất.

#### Symptom
UI đổi từ 0 sang 1 sau tick đầu, rồi giữ nguyên dù timer còn chạy.

#### Root Cause
Callback đăng ký lúc count bằng 0. Cả tick thứ hai và các tick sau vẫn tính `0 + 1` từ binding đó.

#### Reproduction
Mount từng bản trong tab đang mở. Đợi ít nhất ba tick, hoặc dùng fake timer theo từng giây và flush update bằng `act`. Bản sửa tiếp tục tăng sau 1.

#### Debugging
Đặt breakpoint trong callback khi UI đã hiện 1. Ở bản lỗi, giá trị `seconds` trong scope của callback vẫn là 0.

#### Tools
Browser debugger hoặc test dùng fake timers, đọc giá trị trong `output` sau từng tick.

#### Solution
Chuyển dòng cập nhật sang functional updater. Giữ nguyên lịch interval và cleanup.

#### Code Before
```jsx
import { useEffect, useState } from "react";

export default function SessionClock() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(seconds + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <output>{seconds}</output>;
}
```

#### Code After
```jsx
import { useEffect, useState } from "react";

export default function SessionClock() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <output>{seconds}</output>;
}
```

#### Trade-off
Updater giữ một timer và đếm số tick đã xử lý. Nếu nghiệp vụ cần thời gian thực đã trôi qua, timer có thể bị throttling ở tab nền. Khi đó tính chênh lệch từ mốc thời gian.

#### Prevention
Test nhiều tick, rồi unmount và xác nhận timer đã bị xóa. Bật rule `exhaustive-deps` cho Hook.

#### Interview Answer
Tôi sẽ dừng ở tick thứ hai để xem callback đọc số nào. Trong ví dụ này nó vẫn đọc 0. Tôi dùng updater để mỗi tick cộng trên state đang chờ, rồi kiểm tra ít nhất ba tick và cả lúc rời màn hình.

### Case: Màn hình chỉ mở một lần nhưng giữ hai kết nối
> group: reliability | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Adapter mở kết nối để báo trạng thái thiết bị. Fixture thay thiết bị bằng bộ đếm kết nối đang sống.

#### Symptom
Mount dưới Strict Mode ở root trong dev, bản lỗi in `active 1` rồi `active 2`. Rời màn hình vẫn không có log đóng.

#### Root Cause
Setup gọi API mở và bỏ luôn hàm đóng mà API trả về. Chu kỳ kiểm tra mở lần hai khi tài nguyên lần đầu vẫn còn.

#### Reproduction
Render component dưới `<StrictMode>` tại root bằng `createRoot`. Đợi Effects chạy xong rồi gọi `root.unmount()`. Bản sửa cho chuỗi active 1, 0, 1, 0.

#### Debugging
Đặt breakpoint ở `openFeed` và trong closure đóng kết nối. Xác nhận số lần gọi và số kết nối còn sống sau unmount.

#### Tools
Console và debugger trong fixture. Với adapter thật, xem thêm bảng Network hoặc bộ đếm subscription từ adapter.

#### Solution
Trả hàm đóng từ setup để React kết thúc đúng tài nguyên đã tạo.

#### Code Before
```jsx
import { useEffect } from "react";

let active = 0;
function openFeed() {
  console.log("active", ++active);
  return () => console.log("active", --active);
}

export default function DeviceFeed() {
  useEffect(() => {
    openFeed();
  }, []);
  return <p>Thiết bị</p>;
}
```

#### Code After
```jsx
import { useEffect } from "react";

let active = 0;
function openFeed() {
  console.log("active", ++active);
  return () => console.log("active", --active);
}

export default function DeviceFeed() {
  useEffect(() => {
    return openFeed();
  }, []);
  return <p>Thiết bị</p>;
}
```

#### Trade-off
Mỗi setup sở hữu một tài nguyên. Nếu nhiều màn hình thật cần chia sẻ một kết nối, adapter có thể đếm người dùng và đóng khi người cuối cùng rời đi. Khi đó test cả hai màn hình mount đồng thời.

#### Prevention
Kiểm tra cặp mở và đóng của từng adapter. Test qua chu kỳ Strict Mode và qua unmount thật.

#### Interview Answer
Tôi đếm kết nối đang hoạt động, vì số lần gọi setup riêng lẻ chưa nói được có leak. Ở đây lần mở đầu tiên thiếu cleanup. Trả hàm đóng sửa cả chu kỳ thử của dev lẫn việc rời màn hình trong production.

### Case: Phản hồi danh mục A ghi đè kết quả B
> group: race-condition | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Mỗi danh mục có truy vấn riêng. Fixture cho phép chọn thứ tự phản hồi bằng tay.

#### Symptom
Tiêu đề vẫn là B nhưng phần kết quả nhảy từ `data B` về `data A`.

#### Root Cause
Callback của truy vấn A còn được phép gọi setter sau khi Effect của B đã bắt đầu. Thứ tự phản hồi thắng thứ tự người dùng chọn.

#### Reproduction
Chạy không bọc Strict Mode để mỗi ID bắt đầu một lượt trong fixture. Đợi màn hình A mount, bấm «Chọn B», đợi setup B, bấm «Trả B» rồi «Trả A». Đợi từng kết quả được xử lý trước bước kế tiếp.

#### Debugging
Ghi cả ID lúc tạo request và ID đang hiển thị khi gán kết quả. Kiểm tra cleanup A có chạy rồi hay chưa trước callback của A.

#### Tools
Console và fixture Promise điều khiển bằng tay. Với HTTP, dùng stub hoặc network interception để ép B về trước A.

#### Solution
Mỗi setup giữ cờ riêng và cleanup vô hiệu hóa lượt cũ. Callback kiểm tra cờ ngay trước khi ghi UI.

#### Code Before
```jsx
import { useEffect, useState } from "react";

const replies = new Map();
const load = id => new Promise(resolve => replies.set(id, resolve));

export default function Catalog() {
  const [id, setId] = useState("A");
  const [data, setData] = useState("");
  useEffect(() => {
    load(id).then(result => setData(result));
  }, [id]);
  return <>
    <h2>{id}</h2><output>{data}</output>
    <button onClick={() => setId("B")}>Chọn B</button>
    <button onClick={() => replies.get("B")?.("data B")}>Trả B</button>
    <button onClick={() => replies.get("A")?.("data A")}>Trả A</button>
  </>;
}
```

#### Code After
```jsx
import { useEffect, useState } from "react";

const replies = new Map();
const load = id => new Promise(resolve => replies.set(id, resolve));

export default function Catalog() {
  const [id, setId] = useState("A");
  const [data, setData] = useState("");
  useEffect(() => {
    let ignore = false;
    load(id).then(result => {
      if (!ignore) setData(result);
    });
    return () => { ignore = true; };
  }, [id]);
  return <>
    <h2>{id}</h2><output>{data}</output>
    <button onClick={() => setId("B")}>Chọn B</button>
    <button onClick={() => replies.get("B")?.("data B")}>Trả B</button>
    <button onClick={() => replies.get("A")?.("data A")}>Trả A</button>
  </>;
}
```

#### Trade-off
Cờ chặn ghi sau cleanup nhưng tác vụ cũ vẫn tiêu tốn tài nguyên. Với fetch, có thể bổ sung `AbortController` và xử lý lỗi abort. Nếu cần ẩn dữ liệu A ngay khi chọn B, mô hình hóa trạng thái tải hoặc gắn ID vào dữ liệu đang hiển thị.

#### Prevention
Kiểm thứ tự phản hồi đảo ngược, unmount trước khi response về, và xử lý lỗi theo đúng lượt request.

#### Interview Answer
Trong ví dụ này, tôi sẽ ép B về trước A để lỗi xuất hiện ổn định. Khi chuyển danh mục, cleanup đánh dấu lượt A đã hết hiệu lực. Tôi sẽ kiểm tra cờ ngay trước setter để response đến sau cleanup không ghi đè B.

### Case: Số lượng chỉ nhảy lên khi một nút khác làm component render
> group: state | tech: react | priority: P0 | project: -

#### Scenario
Case minh họa: Một màn hình lưu phiếu có object draft trong state. Bộ đếm debug là một state độc lập.

#### Symptom
Bấm «Thêm» một lần, lượng vẫn là 1. Bấm «Debug» sau đó, lượng hiện 2 dù nút ấy chỉ tăng số debug.

#### Root Cause
Handler sửa object hiện tại rồi truyền lại cùng reference. React có thể bỏ qua cập nhật theo `Object.is`. Lượt render do state debug kích hoạt đọc object đã bị sửa.

#### Reproduction
Mount từng bản, chỉ bấm «Thêm» một lần và nhìn lượng trước khi bấm «Debug». Bản sửa hiển thị lượng 2 ngay sau cập nhật của nút «Thêm».

#### Debugging
Lấy reference trước setter và so `Object.is` với giá trị truyền vào. Kiểm tra quantity đổi ở đâu ngay cả khi UI chưa commit giá trị đó.

#### Tools
Browser debugger, React DevTools để xem draft state, và test user interaction chỉ bấm nút «Thêm».

#### Solution
Trả object mới từ updater thay vì thay đổi snapshot đang dùng.

#### Code Before
```jsx
import { useState } from "react";

export default function DraftQuantity() {
  const [draft, setDraft] = useState({ quantity: 1 });
  const [debug, setDebug] = useState(0);
  function add() {
    draft.quantity += 1;
    setDraft(draft);
  }
  return <>
    <output>{draft.quantity}</output>
    <button onClick={add}>Thêm</button>
    <button onClick={() => setDebug(n => n + 1)}>Debug {debug}</button>
  </>;
}
```

#### Code After
```jsx
import { useState } from "react";

export default function DraftQuantity() {
  const [draft, setDraft] = useState({ quantity: 1 });
  const [debug, setDebug] = useState(0);
  function add() {
    setDraft(d => ({ ...d, quantity: d.quantity + 1 }));
  }
  return <>
    <output>{draft.quantity}</output>
    <button onClick={add}>Thêm</button>
    <button onClick={() => setDebug(n => n + 1)}>Debug {debug}</button>
  </>;
}
```

#### Trade-off
Spread đủ cho nhánh phẳng trong ví dụ. Với object lồng, sao cả đường dẫn đến nhánh đổi. Các nhánh còn lại có thể giữ cùng reference.

#### Prevention
Kiểm tra UI ngay sau action mục tiêu và thử nhiều updater liên tiếp. Tách rõ draft React khỏi object mutable do thư viện ngoài giữ.

#### Interview Answer
Việc bấm nút debug mới thấy số đổi là dấu hiệu dữ liệu đã bị sửa nhưng React bỏ qua update cùng reference. Tôi trả object mới và kiểm lại ngay sau lần bấm «Thêm», trước khi có bất kỳ render nào khác.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| React | Technical Skills + Experience | PIM | Xây màn hình React để cấu hình schema trích xuất web và thử trích xuất từ PDF và web. | Có minh chứng dự án | Dùng công việc đã ghi trong CV để mô tả bối cảnh UI. Kiến thức bổ trợ phỏng vấn về lifecycle, snapshot và chặn kết quả lỗi thời. |

## english

### EN: Why does a state setter leave the current handler's value unchanged?

**VI:** Vì sao setter giữ nguyên giá trị mà handler hiện tại đọc?

**Answer:** The handler reads state from its render. The setter asks React for an update, so that handler still sees its old value.

**Answer VI:** Handler đọc state từ render của nó. Setter yêu cầu React cập nhật, nên handler đó vẫn thấy giá trị cũ.

**Vocabulary:** setter /ˈsɛtɚ/ hàm đặt giá trị; unchanged /ʌnˈtʃeɪndʒd/ giữ nguyên

**Grammar:** `So` nối nguyên nhân ở đầu câu với kết quả ở cuối câu.

### EN: When would you use a functional state update?

**VI:** Khi nào bạn dùng functional updater?

**Answer:** I use it when the next value depends on the previous value. React gives my updater the pending state.

**Answer VI:** Tôi dùng khi giá trị tiếp theo phụ thuộc vào giá trị trước. React truyền state đang chờ vào updater.

**Vocabulary:** pending /ˈpɛndɪŋ/ đang chờ; previous /ˈpriviəs/ trước đó

**Grammar:** `Depends on` đi với danh từ chỉ điều kiện hoặc giá trị làm cơ sở.

### EN: What should an Effect return after it opens a connection?

**VI:** Effect nên trả gì sau khi mở kết nối?

**Answer:** It should return a cleanup function. That function closes the connection opened by this setup.

**Answer VI:** Effect nên trả hàm cleanup. Hàm đó đóng kết nối mà lượt setup này đã mở.

**Vocabulary:** cleanup /ˈklinˌʌp/ bước dọn dẹp; connection /kəˈnɛkʃən/ kết nối

**Grammar:** `Should + động từ nguyên mẫu` diễn tả việc nên làm.

### EN: Why does Strict Mode run an extra Effect cycle in development?

**VI:** Vì sao Strict Mode chạy thêm một chu kỳ Effect trong development?

**Answer:** It checks whether setup and cleanup work together. After the check, only the current connection should be active.

**Answer VI:** Nó kiểm tra setup và cleanup có phối hợp đúng không. Sau lần kiểm tra, chỉ kết nối hiện tại nên còn hoạt động.

**Vocabulary:** cycle /ˈsaɪkəl/ chu kỳ; active /ˈæktɪv/ đang hoạt động

**Grammar:** `Whether` mở đầu mệnh đề chỉ điều cần kiểm tra.

### EN: How do you stop an old response from replacing the current result?

**VI:** Làm sao chặn response cũ ghi đè kết quả hiện tại?

**Answer:** I mark the old request as inactive during cleanup. When the request finishes, I check that flag before I update the screen.

**Answer VI:** Tôi đánh dấu request cũ đã hết hiệu lực khi cleanup. Khi request hoàn tất, tôi kiểm tra cờ trước khi cập nhật màn hình.

**Vocabulary:** inactive /ɪnˈæktɪv/ hết hiệu lực; flag /flæɡ/ cờ

**Grammar:** `When + mệnh đề` ở đầu câu cho biết thời điểm kiểm tra.

### EN: When do you need to measure layout before the browser paints?

**VI:** Khi nào bạn cần đo layout trước khi browser vẽ?

**Answer:** I do it when the first visible position depends on a DOM measurement. A tooltip is one example.

**Answer VI:** Tôi làm vậy khi vị trí hiển thị đầu tiên phụ thuộc vào phép đo DOM. Tooltip là một ví dụ.

**Vocabulary:** measure /ˈmɛʒɚ/ đo; visible /ˈvɪzəbəl/ nhìn thấy được

**Grammar:** `Before + chủ ngữ + động từ` diễn tả thứ tự của hai hành động.

## quick-review

### Key concepts

- Mỗi render nhận một snapshot. Callback giữ binding của lượt nó được tạo. Cùng một callback có thể đúng với snapshot lúc bấm nhưng sai với nghiệp vụ cần state mới nhất.
- Effect mô tả một lần đồng bộ với hệ thống bên ngoài. Setup và cleanup là một cặp thành phần có trách nhiệm mở và đóng cùng một tài nguyên.

### Mechanisms

- Update dạng giá trị thay state đang chờ. Functional updater tính từ state đang chờ. Giữ hàm cập nhật thuần để React có thể chạy lại an toàn.
- React so từng dependency bằng `Object.is`. Khi dependency đổi, cleanup lượt cũ chạy trước setup lượt mới. Strict Mode ở root thử thêm một chu kỳ lúc mount trong dev.

### Common mistakes

- Bỏ dependency để giảm số lần kết nối, rồi callback tiếp tục đọc ID hoặc cấu hình cũ.
- Mong ref đánh thức UI, hoặc mutate state object rồi gọi setter bằng chính reference cũ.

### Production solutions

- Tìm nơi callback được tạo và nơi nó được giữ. Nếu cần state đang chờ, dùng updater. Nếu cần đổi nguồn, đồng bộ lại với đúng dependency.
- Với request có thể đến lệch thứ tự, kiểm kết quả thuộc lượt nào trước khi ghi UI. Đo tài nguyên còn sống sau cleanup và sau unmount.

### Interview keywords

- Snapshot, updater queue, automatic batching, dependency, cleanup, stale closure, layout Effect, Effect Event.

### Câu hỏi đào sâu

- Nếu khoảng thời gian tick thay đổi theo prop, phần nào phải chạy lại dù bộ đếm đã dùng functional updater?
- Nếu request A hoàn tất trước cleanup A nhưng sau khi người dùng chọn B, bạn gắn dữ liệu vào ID nào để UI luôn hiển thị đúng danh mục?
