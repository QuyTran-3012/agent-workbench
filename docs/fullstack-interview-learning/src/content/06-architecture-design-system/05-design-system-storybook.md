Một component dùng chung cần có tài liệu gì để người khác chọn đúng biến thể, xem đúng theme và biết hành vi nào được bảo đảm? Bài này đi từ ba tầng design token đến story có thể tương tác và kiểm thử. Trong CV, shared components ở Smart Hub là điểm tựa để nói về component dùng chung. Design Tokens và Storybook được liệt kê ở Technical Skills.

## objectives

- Phân biệt được design system với một thư viện component và chỉ ra phần cần duy trì khi API thay đổi.
- Ánh xạ được primitive, semantic và component token cho hai theme, rồi kiểm tra alias khi đổi theme lồng.
- Viết được story CSF3 có `Meta`, args, biến thể và `play` kiểm callback.
- Chẩn đoán được vì sao Controls đổi giá trị nhưng preview đứng yên hoặc vì sao Autodocs thiếu trang.
- Chọn được nội dung cần viết tay trong tài liệu component và đúng lớp kiểm thử cho từng loại lỗi.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| design system | /dɪˈzaɪn ˈsɪstəm/ | hệ thống thiết kế | Quy ước giao diện, tài sản, tài liệu và quy trình thay đổi dùng chung |
| design token | /dɪˈzaɪn ˈtoʊkən/ | token thiết kế | Tên có giá trị thiết kế có thể phân phối qua công cụ và nền tảng |
| primitive | /ˈprɪmətɪv/ | giá trị cơ sở | Màu, độ dài hoặc font cụ thể để các tầng khác tham chiếu |
| semantic | /sɪˈmæntɪk/ | theo ý nghĩa | Tên mô tả vai trò của giá trị trong UI |
| alias | /ˈeɪliəs/ | tên tham chiếu | Token dẫn tới giá trị của token khác |
| variant | /ˈvɛriənt/ | biến thể | Lựa chọn thuộc API như `primary` hay `secondary` |
| story | /ˈstɔri/ | mẫu trạng thái component | Một cấu hình để render và kiểm thử component |
| decorator | /ˈdɛkəˌreɪtɚ/ | lớp bọc story | Cấp theme, provider hoặc layout quanh preview |
| assertion | /əˈsɝʃən/ | phép khẳng định | Điều kiện một bài kiểm thử đòi hỏi phải đúng |
| baseline | /ˈbeɪsˌlaɪn/ | mốc đối chiếu | Kết quả đã được duyệt để so với lần chạy kế tiếp |
| deprecation | /ˌdɛprəˈkeɪʃən/ | thông báo ngừng hỗ trợ | Giữ API cũ trong giai đoạn chuyển đổi và chỉ cách di trú |

## fundamentals

### WHAT: Token, component và tài liệu cùng mô tả một hợp đồng

Design system gồm quy tắc về giao diện và tương tác, tài sản như token và component, ví dụ sử dụng và cách duyệt thay đổi. Component library cung cấp các khối chạy được. Design system còn trả lời nên dùng khối nào, khi có lỗi hoặc tải chậm thì hiển thị ra sao, và ai quyết định thay đổi ảnh hưởng tới nhiều app. Bài 6.3 bàn về ranh giới và composition của component. Bài này tập trung vào cách mô tả và kiểm chứng phần đã công bố.

### WHY: Bảo toàn ý định khi màu hoặc nền thay đổi

Giả sử một nút xác nhận dùng màu xanh. Nếu mã màu được copy vào mỗi feature, đợt đổi palette khó biết chỗ nào là hành động chính, chỗ nào là màu trang trí. Với `color.action.primary`, dark theme có thể đổi màu hành động mà vẫn giữ nguyên ý nghĩa. Một story cho từng state cho reviewer xem thay đổi đó trên component thật, cùng dữ liệu và layout cố định.

### HOW: Đặt tên theo vai trò rồi tạo story thực thi được

- Primitive chứa giá trị thô, ví dụ `color.blue.700` hay `space.4`. Semantic alias gọi tên vai trò, ví dụ `color.action.primary` hay `color.text.on-action`. Component token như `button.primary.bg` cho phép đổi riêng phần nền của biến thể nút khi có nhu cầu. Component có thể dùng semantic token trực tiếp nếu phần nền luôn theo vai trò đó.
- Một biến thể như `primary` là lựa chọn API. Một state như `disabled` hoặc `hover` xuất hiện theo điều kiện lúc chạy. Chọn story theo hợp đồng có thể kiểm: mặc định, bị vô hiệu hóa, lỗi, văn bản dài hoặc theme khác. Các tổ hợp giống nhau về hành vi có thể dùng Controls để khảo sát.
- CSF3 dùng default export cho metadata và named export dạng object cho story. `args` là input, `parameters` cấu hình Storybook hoặc addon, `decorators` dựng môi trường, `play` thao tác sau render. Tài liệu viết tay bổ sung mục đích, mặc định, state, điều kiện dùng, bàn phím, ví dụ tích hợp và hướng dẫn di trú. [Storybook, Component Story Format](https://storybook.js.org/docs/api/csf), [Storybook 9, Autodocs](https://storybook.js.org/docs/9/writing-docs/autodocs)

### Khi nào dùng, khi nào không

Một sản phẩm có nhiều màn dùng lại cùng các vai trò màu có thể bắt đầu với primitive và semantic token. Thêm component token khi component thực sự có chính sách thay đổi riêng hoặc cần một điểm tùy biến công khai. Với Storybook, ưu tiên component dùng lại và trạng thái khó tạo thủ công trong app. Giữ kiểm thử end-to-end cho đường đi qua router, backend thật hoặc điều kiện triển khai, xem bài 9.2.

### Hiểu lầm thường gặp

- Ba tầng là cách tổ chức của đội. Đặc tả Design Tokens Community Group mô tả định dạng trao đổi như `$value`, `$type` và tham chiếu, còn cấu trúc tên theo vai trò do hệ thống thiết kế của đội chọn. [DTCG 2025.10, Design Tokens Format Module](https://www.designtokens.org/tr/2025.10/format/)
- Story render đẹp chỉ chứng minh một tổ hợp dữ liệu trong một môi trường preview. Hành vi tích hợp còn phụ thuộc provider, layout app và dữ liệu thật.
- Autodocs có thể liệt kê prop `intent` và trình bày các story. Tác giả cần ghi rõ khi nào chọn `danger` và giao diện sẽ làm gì trước hoặc sau hành động đó. [Storybook 9, Autodocs](https://storybook.js.org/docs/9/writing-docs/autodocs)

## internals

Giả sử dự án muốn đổi theme cho nút xác nhận. Dưới đây là cơ chế từ token nguồn đến lúc story kiểm hành vi. Tách lỗi ở bước resolve giá trị khỏi lỗi ở bước render.

| Bước | Dữ liệu hoặc thao tác | Kiểm được gì |
|---|---|---|
| 1. Khai primitive | Màu nguồn có giá trị và kiểu dữ liệu rõ ràng | Giá trị màu hợp lệ, bảng màu có đủ cấp cần dùng |
| 2. Gán vai trò | Theme sáng và tối ánh xạ `color.action.primary` tới hai primitive khác nhau | Mỗi theme trả đúng vai trò, cặp nền và chữ được xem cùng nhau |
| 3. Chọn đầu ra | Build có thể xuất giá trị đã resolve hoặc CSS custom property giữ `var()` cho runtime | Alias thiếu đích hoặc có vòng bị phát hiện trong quy trình kiểm token |
| 4. Render story | Storybook đọc metadata và args của story, dựng decorator rồi render component | Preview có theme và prop như mong đợi, state thể hiện đúng ở DOM |
| 5. Chạy tương tác | `play` thao tác với canvas của story, rồi assert vào DOM hoặc spy | Nút gọi callback khi được kích hoạt, và callback không chạy khi nút disabled |
| 6. Xuất tài liệu | Docs đọc argTypes, mô tả và các story đã đánh dấu | Người dùng package thấy đúng biến thể, giới hạn và ví dụ đang chạy |

Nếu đầu ra giữ alias dưới dạng CSS, custom property được resolve tại phần tử nơi nó được tính. Ví dụ `--button-bg: var(--action-bg)` khai ở root có giá trị computed dựa trên `--action-bg` tại root. Con cháu kế thừa kết quả đó. Nếu chỉ khai đè `--action-bg` ở một panel tối, hãy khai alias lên chính nút hoặc tính lại alias trong scope theme. Case đầu tái hiện hiện tượng này bằng trình duyệt. [CSS Custom Properties, Dependency cycles và computed value](https://www.w3.org/TR/css-variables-1/#cycles)

Trong Storybook 9, default export CSF3 có thể dùng `satisfies Meta<typeof Component>` rồi `StoryObj<typeof meta>` để type checker thấy cả props của component và args mặc định. Storybook chọn render mặc định lấy args truyền vào component. Nếu story cần wrapper, decorator giữ wrapper tách khỏi việc cung cấp args, còn `render` tùy biến cần chuyển tiếp `args` đúng chỗ. Controls thao tác trên args, trong khi `play` phải thao tác qua DOM nếu muốn kiểm hành vi người dùng. [Storybook 9, Writing stories in TypeScript](https://storybook.js.org/docs/9/writing-stories/typescript), [Storybook 9, Interaction tests](https://storybook.js.org/docs/9/writing-tests/interaction-testing)

### Mô hình đơn giản hóa và implementation thực tế

Vẽ chuỗi `primitive → semantic → component` để thấy nơi thay đổi giá trị lan ra. Với JSON token, công cụ đọc cú pháp tham chiếu và quyết định format xuất. Với CSS custom properties, scope, inheritance và computed value theo CSS. Hai con đường đó có thể cho kết quả khác nếu build đã flatten alias còn app cần đổi từng vùng lúc chạy. CSF3 là format Storybook đọc từ module JS hoặc TS. Tên file, framework adapter, addon Docs và runner thuộc cấu hình của Storybook. Các ví dụ dùng Storybook 9 với React Vite và `storybook/test`.

## workflow

```flow
title: Đưa một biến thể nút từ token vào tài liệu
Chọn vai trò | Ghi cặp màu nền và chữ theo vai trò của biến thể nút.
Dựng theme | Ánh xạ vai trò ở từng theme và xác định scope của alias.
Render story | Đặt args cố định và bọc cùng theme mà component sẽ dùng ở app.
Kiểm tra hành vi | Dùng play thao tác với nút và kiểm callback hoặc DOM.
Viết phần sử dụng | Ghi khi nào chọn biến thể, tình huống tránh và ví dụ bất thường.
```

Đọc từ thay đổi nhỏ nhất mà reviewer cần duyệt. Nếu màu sai, tìm computed value trong đúng vùng theme trước khi sửa prop. Nếu chỉ preview sai, so args và decorator với môi trường app. Khi cả hai đúng, kiểm tài liệu có mô tả được trường hợp chọn sai biến thể hay chỉ liệt kê các prop.

## code

### Ví dụ 1: Đọc một alias qua ba tầng và báo tên bị thiếu

Mô hình JS tối giản này dựng hai bảng theme từ cùng palette. Mỗi bảng được resolve riêng. Dữ liệu chuỗi nội bộ của ví dụ minh họa cách đi theo alias, còn khi trao đổi token giữa công cụ cần theo định dạng đã chọn.

```js run
const sharedTokens = {
  "color.blue.700": "#1d4ed8",
  "color.blue.300": "#93c5fd",
  "button.primary.bg": "{color.action.primary}",
};

function resolveToken(tokens, name, path = []) {
  if (path.includes(name)) throw new Error(`cycle: ${[...path, name].join(" -> ")}`);
  if (!Object.hasOwn(tokens, name)) throw new Error(`unknown token: ${name}`);
  const value = tokens[name];
  const alias = /^\{([^{}]+)\}$/.exec(value);
  return alias ? resolveToken(tokens, alias[1], [...path, name]) : value;
}

for (const [theme, color] of [["light", "blue.700"], ["dark", "blue.300"]]) {
  const tokens = { ...sharedTokens, "color.action.primary": `{color.${color}}` };
  console.log(theme, resolveToken(tokens, "button.primary.bg"));
}

try {
  resolveToken(sharedTokens, "button.primary.bg");
} catch (error) {
  console.log(error.message);
}
```
```output
light #1d4ed8
dark #93c5fd
unknown token: color.action.primary
```

Resolver đọc tên `button.primary.bg`, rồi tìm vai trò `color.action.primary` và theo alias đó tới primitive. Theme sáng và tối chỉ thay ánh xạ vai trò. Lượt cuối cố tình chỉ truyền tập token dùng chung, nên resolver dừng ở tên vai trò còn thiếu.

**Lỗi thường gặp** Resolve và cache theo tên token duy nhất khi đang build nhiều theme. Lượt tối có thể lấy kết quả đã tính từ lượt sáng.

**Ứng dụng production** Kiểm schema, kiểu dữ liệu, alias và vòng tham chiếu trước khi xuất CSS. Nếu giữ `var()` ở runtime, kiểm thêm mapping thật trong browser theo từng scope.

### Ví dụ 2: Đặt cả cặp nền và chữ theo vai trò

Lưu block vào một file `.html` rồi mở trong browser. Root chọn theme sáng và panel con ghi đè hai vai trò cho theme tối. Cả hai nút dùng cùng quy tắc.

```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8">
<title>Nút theo hai theme</title>
<style>
  :root {
    --blue-700: #1d4ed8;
    --blue-300: #93c5fd;
    --white: #fff;
    --slate-950: #020617;
    --action-bg: var(--blue-700);
    --action-fg: var(--white);
  }
  [data-theme="dark"] {
    --action-bg: var(--blue-300);
    --action-fg: var(--slate-950);
    background: var(--slate-950);
    padding: 1rem;
  }
  .confirm {
    --button-bg: var(--action-bg);
    background: var(--button-bg);
    color: var(--action-fg);
  }
</style>
<button type="button" class="confirm">Xác nhận ở theme sáng</button>
<div data-theme="dark">
  <button type="button" class="confirm">Xác nhận ở theme tối</button>
</div>
</html>
```

Computed style của nút sáng có nền `rgb(29, 78, 216)` và chữ trắng. Nút tối có nền `rgb(147, 197, 253)` và chữ `rgb(2, 6, 23)`. Panel đổi semantic token, rồi mỗi nút tự tính alias trong scope của mình. Các tiêu chí tương phản và kiểm focus nằm ở bài 6.6.

**Lỗi thường gặp** Đổi màu nền qua theme nhưng giữ màu chữ hardcode trong component. Kiểm cả trạng thái mặc định, hover và disabled theo hợp đồng của từng trạng thái.

**Ứng dụng production** Dùng cùng template token và theme provider ở app và Storybook. Nếu đóng gói theme CSS trong shared package, kiểm đường import như bài 6.4.

### Ví dụ 3: Viết story CSF3 có Controls và kiểm callback

Trong dự án Storybook 9 dùng `@storybook/react-vite`, đặt `SaveButton.tsx` và `SaveButton.stories.tsx` cạnh nhau ở thư mục `src` mà `stories` glob quét. Bật addon `@storybook/addon-docs` trong cấu hình để mở trang Docs của component. Đây là nút thuần React để có thể chạy story mà không cần provider nghiệp vụ.

```tsx
type SaveButtonProps = {
  label: string;
  disabled?: boolean;
  onSave: () => void;
};

export function SaveButton({ label, disabled = false, onSave }: SaveButtonProps) {
  return (
    <button type="button" disabled={disabled} onClick={onSave}>
      {label}
    </button>
  );
}
```

```tsx
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { SaveButton } from "./SaveButton";

const meta = {
  title: "Actions/SaveButton",
  component: SaveButton,
  tags: ["autodocs"],
  args: { label: "Lưu bản nháp", onSave: fn() },
  argTypes: {
    disabled: { control: "boolean", description: "Khóa thao tác khi chưa thể lưu." },
  },
} satisfies Meta<typeof SaveButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const SavesOnClick: Story = {
  args: { onSave: fn() },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Lưu bản nháp" });
    await userEvent.click(button);
    await expect(args.onSave).toHaveBeenCalledTimes(1);
  },
};
```

Mở story `Ready`, đổi `label` trong Controls và xem nội dung nút đổi. `Disabled` ghi đè `disabled`. Khi mở `SavesOnClick`, xem thao tác click và assertion đã qua trong tab Interactions. Story này có spy riêng. Trang Docs trình bày các story và metadata do addon đọc. Nếu đổi nhãn của story có `play`, cập nhật truy vấn theo tên cần kiểm hoặc lấy tên từ args nếu nhãn là input biến thiên.

**Lỗi thường gặp** Dùng `parameters` để truyền prop vào component hoặc truyền nhãn cứng trong `render` và bỏ `args`.

**Ứng dụng production** Dùng một story có dữ liệu ổn định cho đường thao tác chính. Trong tài liệu, nói rõ `onSave` phát tín hiệu để màn hình gọi xử lý lưu. Nếu hợp đồng của màn hình yêu cầu khóa nút trong lúc chờ phản hồi, minh họa cách truyền `disabled`. Nếu cần provider, đặt decorator tại cấp story, meta hoặc preview tùy phạm vi.

## comparison

| Cách mô tả và kiểm component | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Autodocs và Controls | Công bố props và cho thử input ngay trên preview | Nội dung suy ra ít ngữ cảnh nghiệp vụ, kiểu phức tạp có thể cần bổ sung metadata | API component và khám phá biến thể |
| Hướng dẫn viết tay kèm story | Nêu được khi áp dụng, tránh dùng, hành vi và cách di trú | Tốn công cập nhật khi thay API, cần review cùng code | Public component có quy tắc dùng dễ nhầm |
| `play` và assertion | Kiểm hành vi có thể tái lập ngay trong canvas | Chỉ bao phủ fixture và hành vi đã assert | Sự kiện, phản hồi UI, bàn phím ở phạm vi component |
| Visual regression | So được thay đổi theme, kích thước và bố cục với baseline có duyệt | Cần môi trường ổn định như font, viewport, animation và dữ liệu | Rà thay đổi nhìn thấy được trên các trạng thái đã chọn |

## questions

### Q: Design system là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: design-tokens, component-design | project: -

**Ngắn:** Design system gom những quyết định dùng chung về giao diện và tương tác. Nó có token, component và tài liệu chỉ cách dùng. Khi đổi một quyết định, đội cần biết ai duyệt và consumer phải cập nhật gì.

**Sâu:** Ví dụ một nút hành động nguy hiểm có màu, tên, trạng thái và quy tắc dùng. Các team cần thấy API và một luồng minh họa khi nào chọn nút đó. **Bẫy follow-up.** Cài component library có sẵn giúp có khối UI ban đầu. Đội vẫn cần quy ước dùng, theme và chính sách thay đổi phù hợp sản phẩm.

### Q: Design token là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: design-tokens | project: -

**Ngắn:** Design token là một giá trị thiết kế có tên mà nhiều nơi có thể dùng chung. Ví dụ `color.action.primary` đặt tên theo vai trò. Theme sáng và tối giữ vai trò đó rồi đổi màu mà vai trò trỏ tới.

**Sâu:** Token nguồn có thể có kiểu và alias. Pipeline có thể xuất cùng ý định thành CSS variables hay format cho nền tảng khác. **Bẫy follow-up.** `--action-bg` là một biểu diễn CSS có thể dùng lúc chạy. Khi cần quy trình trao đổi giữa công cụ, còn phải thống nhất tên, kiểu, alias và phạm vi theme.

### Q: Storybook dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: storybook | project: -

**Ngắn:** Storybook cho tôi mở component với dữ liệu và trạng thái đã chuẩn bị. Tôi có thể xem ví dụ, chỉnh props qua Controls và chạy một thao tác bằng `play`. Nhờ vậy reviewer mở thẳng trạng thái cần xem.

**Sâu:** Mỗi story vẫn có môi trường. Router hoặc theme provider được cấp bằng decorator khi cần. Với lỗi chỉ tái hiện trong app, giữ thêm kiểm thử tại tầng tích hợp. **Bẫy follow-up.** Storybook chạy được có thể nhờ mock đã hợp lệ. Nếu contract API đổi, cần phép kiểm thật ở ranh giới đó.

### Q: Args trong Storybook là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: storybook | project: -

**Ngắn:** Args là input của story, thường tương ứng với props của component. Story có thể đặt mặc định ở meta rồi ghi đè từng trạng thái. Khi đổi Controls, tôi kỳ vọng render nhận bộ args mới.

**Sâu:** `argTypes` điều chỉnh cách mô tả hoặc hiện control. `parameters` cấu hình Storybook và addon. Với render tùy biến, cần truyền phần args liên quan xuống component. **Bẫy follow-up.** Một component tự giữ state có thể chỉ dùng prop làm giá trị khởi tạo. Khi đó Controls có đổi và render có nhận prop, nhưng UI vẫn giữ state theo hợp đồng uncontrolled.

### Q: Khi nào cần component token ngoài semantic token?
> type: practical | difficulty: middle | priority: P2 | skills: design-tokens, component-design | project: -

**Ngắn:** Tôi sẽ thêm component token nếu một phần của component cần đổi riêng. Ví dụ nút primary vẫn mặc định theo vai trò action, nhưng có hệ theme cho phép đổi riêng nền của nút. Nếu quy tắc giống nhau ở mọi nơi, tôi dùng semantic token trực tiếp.

**Sâu:** Tầng component cung cấp điểm tùy biến có tên. Đổi một token semantic có thể lan tới nhiều component, đổi một token component giúp khoanh phạm vi. **Bẫy follow-up.** Nếu consumer đã được hướng dẫn override token này, đổi tên nó là thay đổi hợp đồng dù props của component giữ nguyên.

### Q: Vì sao override semantic token ở panel tối mà nút bên trong vẫn giữ màu sáng?
> type: mechanism | difficulty: middle | priority: P2 | skills: design-tokens | project: -

**Ngắn:** Tôi sẽ xem alias của nút được khai ở đâu. Nếu nó đã được tính ở root theo theme sáng, nút trong panel có thể đang kế thừa kết quả đó. Tôi chuyển alias về scope của nút để nó đọc đúng role của panel.

**Sâu:** Trước hết xem cả semantic token lẫn alias ở Computed. Đổi scope của alias hoặc khai lại alias tại theme boundary, tùy hợp đồng tùy biến. **Bẫy follow-up.** Với CSS đã xuất thành màu literal lúc build, sửa biến ngay trong DOM sẽ không ảnh hưởng tới giá trị cố định đó.

### Q: Khi nào một object rỗng đủ để khai báo story CSF3?
> type: mechanism | difficulty: middle | priority: P2 | skills: storybook | project: -

**Ngắn:** Nếu meta đã có component và đủ args để chạy, `export const Ready = {}` có thể dùng cách render mặc định. Tôi chỉ thêm args hoặc `play` khi story có biến thể hay thao tác riêng.

**Sâu:** Type `StoryObj<typeof meta>` dùng thông tin component và args ở meta để nhận ra input còn thiếu. Named export định danh story. **Bẫy follow-up.** Export một helper từ cùng file có thể được nhận diện như story nếu nằm trong tập export được quét. Có thể giữ helper nội bộ hoặc giới hạn export với `includeStories` hoặc `excludeStories`.

### Q: Nếu reviewer thấy ảnh baseline đổi, kiểm gì trước khi duyệt?
> type: production | difficulty: middle | priority: P2 | skills: storybook, design-tokens | project: -

**Ngắn:** Tôi mở đúng story và xem diff thuộc vùng nào. Sau đó tôi so theme, viewport, font và dữ liệu của hai lần chạy. Nếu khác biệt đến từ thay đổi đã định, tôi duyệt baseline cùng nội dung thay đổi để lần sau còn truy được lý do.

**Sâu:** Chụp khi UI đã ổn định, giữ dữ liệu, locale và viewport nhất quán. Một diff màu qua nhiều story có thể đi từ chung một semantic token. **Bẫy follow-up.** Ảnh giống nhau không kiểm được callback hay thứ tự focus. Giữ thêm kiểm tra tương tác phù hợp với hợp đồng.

### Q: Khi deprecate một prop, bạn sẽ cập nhật tài liệu thế nào?
> type: production | difficulty: middle | priority: P2 | skills: component-design, storybook | project: -

**Ngắn:** Tôi sẽ ghi rõ prop mới dùng lúc nào, thêm ví dụ chuyển đổi, và giữ lại ví dụ cũ trong thời gian hỗ trợ đã công bố. Trước khi xóa, tôi xem các consumer đã đổi và ghi hướng dẫn trong release note.

**Sâu:** Nếu có thể, cùng một release thêm API mới và đánh dấu API cũ deprecated. Story cho API mới cần cho thấy hành vi tương đương hoặc khác biệt đã chủ ý. **Bẫy follow-up.** Contract còn gồm token được công bố và hành vi bàn phím. Chỉ giữ chữ ký TypeScript chưa đủ với consumer dựa vào các phần đó.

### Q: Bài kiểm tra play có nên gọi trực tiếp callback trong args để test không?
> type: follow-up | difficulty: middle | priority: P2 | skills: storybook | project: -

**Ngắn:** Nếu mục tiêu là kiểm nút nối đúng callback, tôi sẽ click nút rồi assert vào spy. Gọi thẳng `args.onSave()` chỉ cho biết callback gọi được. Nó bỏ qua cả chỗ nối event và trạng thái disabled của nút.

**Sâu:** Query theo role và accessible name để thao tác như người dùng. Chờ interaction và assertion. Nếu UI thay đổi bất đồng bộ, chờ phần tử hoặc trạng thái cần kiểm xuất hiện. **Bẫy follow-up.** Nếu muốn xác nhận nút disabled không gọi callback, kiểm cả trạng thái disabled và kết quả sau thao tác, với spy riêng cho story đó.

## cases

### Case: Theme tối lồng nhau giữ alias nền nút của root
> group: rendering | tech: design-tokens | priority: P2 | project: -

#### Scenario
Case minh họa: Panel xem trước bật theme tối trong một trang sáng. Nút xác nhận dùng token riêng cho nền.

#### Symptom
Computed `--action-bg` trên nút cho thấy giá trị theme tối `#93c5fd`, trong khi nền vẫn là `rgb(29, 78, 216)`.

#### Root Cause
`--button-bg` được tính ở `:root` trước khi kế thừa. Panel chỉ ghi đè `--action-bg`, nên alias đã tính ở root vẫn đi xuống nút.

#### Reproduction
Lưu mỗi block thành một file HTML rồi mở. Kiểm Computed `background-color` trên hai nút. Bản trước cho cùng màu xanh đậm. Bản sau có nền xanh đậm cho nút đầu và xanh nhạt cho nút trong panel.

#### Debugging
Trong DevTools, xem giá trị computed của hai custom property trên nút trong panel. Theo link từ rule alias tới phần tử khai alias để phát hiện phạm vi tính giá trị.

#### Tools
Trình duyệt, bảng Styles và `getComputedStyle` trên từng nút.

#### Solution
Chuyển riêng khai báo alias `--button-bg` xuống `.confirm` để tính từ semantic token trong scope của nút.

#### Code Before
```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Theme test</title>
<style>
  :root { --action-bg: #1d4ed8; --button-bg: var(--action-bg); }
  [data-theme="dark"] { --action-bg: #93c5fd; }
  .confirm { background-color: var(--button-bg); }
</style>
<button type="button" class="confirm">Sáng</button>
<div data-theme="dark"><button type="button" class="confirm">Tối</button></div>
</html>
```

#### Code After
```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Theme test</title>
<style>
  :root { --action-bg: #1d4ed8; }
  [data-theme="dark"] { --action-bg: #93c5fd; }
  .confirm { --button-bg: var(--action-bg); background-color: var(--button-bg); }
</style>
<button type="button" class="confirm">Sáng</button>
<div data-theme="dark"><button type="button" class="confirm">Tối</button></div>
</html>
```

#### Trade-off
Khai alias trên nút sửa scope tính giá trị. Nếu contract hiện cho phép consumer override `--button-bg` từ một tổ tiên, khai nó trực tiếp trên nút thay đổi cách override. Khi cần giữ contract đó, có thể tính lại alias ở theme boundary hoặc thiết kế một custom property riêng cho override.

#### Prevention
Thêm story có theme lồng và kiểm cả hai nút trong cùng preview. Đo theo màu nền computed, rồi kiểm cặp nền và chữ ở bản theme hoàn chỉnh.

#### Interview Answer
Nếu panel đã có đúng semantic token mà nền vẫn sai, tôi sẽ xem alias được tính ở phần tử nào. Ở đây alias đi xuống từ root cùng giá trị màu sáng. Tôi thử tính alias ngay tại nút và so kết quả ở cả hai theme.

### Case: Controls đổi label nhưng nút trong Canvas vẫn hiện nhãn cũ
> group: state | tech: storybook | priority: P2 | project: -

#### Scenario
Case minh họa: Story của `SaveButton` thêm wrapper để mô phỏng vùng thao tác của form. Tác giả viết render tay để giữ wrapper.

#### Symptom
Nhập `Lưu thay đổi` trong Controls nhưng nút vẫn hiện `Lưu bản nháp`. Tick `disabled` cũng không ảnh hưởng đến nút.

#### Root Cause
Custom `render` dựng `SaveButton` bằng prop cố định. Storybook cập nhật args nhưng hàm render bỏ qua đối số này, khiến nút vẫn nhận cùng một bộ props.

#### Reproduction
Giữ component và metadata ở ví dụ 3. Thêm một trong hai named export dưới đây sau `type Story`. Mở `InFooter` rồi đổi `label` và `disabled` ở tab Controls. Sau sửa nhãn đổi và nút bị khóa.

#### Debugging
Đặt breakpoint ở callback render hoặc mở React DevTools ở iframe preview. So args mới nhận được với props trên `SaveButton`.

#### Tools
Storybook Canvas, Controls và React DevTools.

#### Solution
Giữ wrapper và spread args lên `SaveButton` để preview thể hiện đúng cấu hình đang thử.

#### Code Before
```tsx
export const InFooter: Story = {
  render: () => (
    <footer><SaveButton label="Lưu bản nháp" onSave={() => {}} /></footer>
  ),
};
```

#### Code After
```tsx
export const InFooter: Story = {
  render: (args) => (
    <footer><SaveButton {...args} /></footer>
  ),
};
```

#### Trade-off
Spread args giữ story bám API component. Nếu có args chỉ để điều khiển wrapper, tách chúng trước khi chuyển phần props còn lại vào component. Một decorator có thể giảm lặp khi nhiều story cùng cần wrapper.

#### Prevention
Khi thêm custom render, thử ít nhất một prop điều khiển được và một state. Kiểm DOM sau khi đổi Controls.

#### Interview Answer
Tôi sẽ breakpoint ở render của story và so props của nút với args. Ở đây Controls đã gửi giá trị mới nhưng render đang ghi prop cứng. Tôi giữ footer và truyền args xuống nút, rồi thử lại nhãn và disabled.

### Case: Sự kiện lưu chạy nhưng assertion của story không quan sát được
> group: testing | tech: storybook | priority: P2 | project: -

#### Scenario
Case minh họa: Story kiểm nút lưu gọi callback một lần. Một lần chỉnh fixture thay spy của story bằng hàm rỗng.

#### Symptom
Click đi qua nút, nhưng `toHaveBeenCalledTimes(1)` báo giá trị nhận được phải là spy hoặc mock function.

#### Root Cause
Story ghi đè `onSave` ở meta bằng callback thường. Callback đó vẫn callable, nhưng nó không lưu lịch sử lời gọi mà matcher cần.

#### Reproduction
Giữ component, imports và meta ở ví dụ 3. Thay export `SavesOnClick` bằng từng block. Case này dùng `StoryObj<typeof SaveButton>` để khai callback thường theo kiểu prop. `StoryObj<typeof meta>` suy ra kiểu mock từ `args.onSave` của meta và sẽ từ chối callback thường khi kiểm kiểu. Mở story và xem Interactions. Bản trước dừng ở assertion. Bản sau ghi đúng một click.

#### Debugging
Xem bước click đã tìm đúng nút và kiểm giá trị `args.onSave` trong `play`. Nếu lỗi tại matcher, kiểm fixture spy trước khi sửa component.

#### Tools
Storybook Interactions, debugger ở `play` và spy từ `storybook/test`.

#### Solution
Dùng `fn()` tại args của story đang test. Giữ nguyên click và assertion.

#### Code Before
```tsx
export const SavesOnClick: StoryObj<typeof SaveButton> = {
  args: { onSave: () => {} },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Lưu bản nháp" }));
    await expect(args.onSave).toHaveBeenCalledTimes(1);
  },
};
```

#### Code After
```tsx
export const SavesOnClick: StoryObj<typeof SaveButton> = {
  args: { onSave: fn() },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Lưu bản nháp" }));
    await expect(args.onSave).toHaveBeenCalledTimes(1);
  },
};
```

#### Trade-off
Spy chứng minh callback được gọi ở ranh giới component. App có thể còn cần kiểm lỗi lưu, payload hoặc trạng thái chờ ở tầng tích hợp.

#### Prevention
Review args ghi đè ở các story có `play`. Chạy interaction test trên canvas để kiểm đường từ thao tác của người dùng qua event handler tới callback đã truyền.

#### Interview Answer
Nếu nút click được mà matcher báo sai kiểu, tôi sẽ kiểm callback trong args của story trước. Story này đè spy bằng một hàm thường. Tôi đổi lại thành `fn()` rồi kiểm click gọi đúng một lần.

### Case: Có story cho Badge nhưng sidebar không sinh trang Docs
> group: process | tech: storybook, component-design | priority: P2 | project: -

#### Scenario
Case minh họa: Repo dùng Storybook 9 có addon Docs và bật Autodocs theo từng component. Badge mới có story mà chưa xuất hiện trang tài liệu tự sinh.

#### Symptom
Sidebar hiện `Default` và Canvas render badge. Bên dưới component không có mục `Docs`.

#### Root Cause
Metadata của file thiếu tag `autodocs`. Preview của repo không cung cấp tag đó toàn cục.

#### Reproduction
Trong project Storybook 9 đã cấu hình React Vite và addon Docs, bảo đảm preview không có tag `autodocs` toàn cục và không có MDX cho Badge. Đặt `Badge.tsx` với `export function Badge({ label }: { label: string }) { return <span>{label}</span>; }`. Tạo `Badge.stories.tsx` theo từng block, mở nhóm `Status/Badge`. Bản sửa thêm mục Docs và giữ story `Default`.

#### Debugging
Vì sidebar đã thấy `Default`, glob đã index file. Kiểm tiếp addon Docs, tag ở preview và meta, rồi mới kiểm docgen nếu thiếu thông tin props trong trang đã sinh.

#### Tools
Sidebar Storybook, `.storybook/main.ts`, `.storybook/preview.ts` và CSF metadata của Badge.

#### Solution
Thêm `tags: ["autodocs"]` vào meta của Badge, theo cấu hình bật từng component của repo.

#### Code Before
```tsx
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./Badge";

const meta = {
  title: "Status/Badge",
  component: Badge,
  args: { label: "Bản nháp" },
} satisfies Meta<typeof Badge>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
```

#### Code After
```tsx
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./Badge";

const meta = {
  title: "Status/Badge",
  component: Badge,
  tags: ["autodocs"],
  args: { label: "Bản nháp" },
} satisfies Meta<typeof Badge>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
```

#### Trade-off
Bật theo component giúp chọn tài liệu nào được công bố, tác giả phải nhớ khai tag. Nếu mặc định mọi component đều cần tài liệu, khai tag cấp preview giảm việc lặp lại và có thể dùng `!autodocs` để loại trường hợp riêng.

#### Prevention
Trong quy trình review component public, mở cả Canvas và Docs. Kiểm trang này có các biến thể và hướng dẫn mà consumer cần.

#### Interview Answer
Tôi thấy story đã chạy nên sẽ kiểm điều kiện bật Docs trước. Repo này chọn bật từng component và Badge thiếu tag. Tôi thêm tag ở meta rồi mở lại trang để xem props và story hiển thị.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Design Tokens | Technical Skills | - | CV liệt kê Design Tokens ở Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về ba tầng token, alias và scope của theme. |
| Storybook | Technical Skills | - | CV liệt kê Storybook ở Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về CSF3, Autodocs và test tương tác. |
| Component-based Design | Technical Skills + Experience | Smart Hub | Component dùng chung được tái sử dụng giữa các feature. | Có minh chứng dự án | Dẫn chứng về component dùng chung. Khi được hỏi cách tài liệu hóa thêm, trả lời bằng một tình huống giả định. |

## english

### EN: What belongs in a design system?

**VI:** Một design system gồm những gì?

**Answer:** It has shared design values, components, and rules for using them. It also tells the team how to review a change.

**Answer VI:** Nó có giá trị thiết kế dùng chung, component và quy tắc sử dụng. Nó cũng nói cách đội review một thay đổi.

**Vocabulary:** value /ˈvælju/ giá trị, review /rɪˈvju/ xem xét

**Grammar:** `How to + động từ` nêu cách thực hiện một việc.

### EN: Why would you name a token after its role?

**VI:** Vì sao đặt tên token theo vai trò?

**Answer:** The name tells me where to use the token. I can choose a different color for a dark theme and keep the same role.

**Answer VI:** Tên cho tôi biết dùng token ở đâu. Tôi có thể chọn màu khác cho theme tối và giữ nguyên vai trò.

**Vocabulary:** role /roʊl/ vai trò, theme /θim/ theme giao diện

**Grammar:** `And` nối hai động từ `choose` và `keep` cùng phụ thuộc vào `can`.

### EN: What is one story in Storybook?

**VI:** Một story trong Storybook đại diện cho điều gì?

**Answer:** A story shows a component in one setup. It can show a disabled button or a form with an error.

**Answer VI:** Một story hiển thị component trong một cấu hình. Nó có thể cho thấy nút bị khóa hoặc form đang có lỗi.

**Vocabulary:** setup /ˈsɛtˌʌp/ cấu hình, disabled /dɪsˈeɪbəld/ bị vô hiệu hóa

**Grammar:** `With an error` bổ nghĩa cho `a form`.

### EN: Where would you put the theme provider for every story?

**VI:** Bạn sẽ đặt theme provider cho mọi story ở đâu?

**Answer:** I would add a decorator in the preview configuration. It can wrap stories and give them the theme that the app uses.

**Answer VI:** Tôi sẽ thêm decorator trong cấu hình preview. Nó có thể bọc các story và cấp theme mà app sử dụng.

**Vocabulary:** wrap /ræp/ bọc, provider /prəˈvaɪdɚ/ bộ cung cấp

**Grammar:** `That the app uses` bổ nghĩa cho `the theme`.

### EN: How do you check that a button calls its save handler?

**VI:** Bạn kiểm nút gọi hàm lưu như thế nào?

**Answer:** I would pass a spy as the save handler. In the play function, I would click the button and check that the spy was called once.

**Answer VI:** Tôi sẽ truyền spy làm hàm lưu. Trong `play`, tôi bấm nút rồi kiểm tra spy được gọi một lần.

**Vocabulary:** handler /ˈhændlɚ/ hàm xử lý, once /wʌns/ một lần

**Grammar:** `Was called` là dạng bị động quá khứ của `call`.

### EN: What should the docs explain about a destructive button?

**VI:** Tài liệu nên giải thích điều gì về nút thao tác phá hủy dữ liệu?

**Answer:** The docs should say when to use that button. They should show what the user sees before the action runs and what happens after it finishes.

**Answer VI:** Tài liệu nên nói khi nào dùng nút đó. Tài liệu nên minh họa người dùng thấy gì trước khi thao tác chạy và điều gì xảy ra sau khi thao tác kết thúc.

**Vocabulary:** destructive /dɪˈstrʌktɪv/ có tác dụng phá hủy, action /ˈækʃən/ thao tác

**Grammar:** `Before` và `after` xác định hai thời điểm quanh thao tác.

## quick-review

### Key concepts

- Design system giữ quy tắc, token, component, tài liệu và cơ chế duyệt thay đổi. Tài liệu giải thích quyết định dùng component bên cạnh thông tin kiểu props.
- Primitive giữ giá trị thô. Semantic đặt vai trò. Component token tạo điểm tùy chỉnh riêng khi có nhu cầu thực tế.

### Mechanisms

- Kiểm đường alias theo từng theme. Nếu CSS giữ `var()` đến runtime, xác định phần tử tính alias và phần tử kế thừa nó.
- CSF3 dùng default meta và named story objects. Args vào render. Decorator bọc môi trường. `play` chạy thao tác và assertion sau khi story render.

### Common mistakes

- Flatten token quá sớm trong khi app cần theme lồng có thể đổi lúc chạy.
- Viết custom render ghi cứng props rồi kỳ vọng Controls tác động. Dùng callback thường cho assertion cần spy.

### Production solutions

- Kiểm từng vai trò màu trên theme có dữ liệu cố định. Duyệt visual diff theo viewport, font và state có thể tái hiện.
- Kiểm hợp đồng component bằng story tương tác. Dùng Docs để công bố cách dùng, state, bàn phím và đường di trú. Chạy bài kiểm tích hợp tại app cho contract ngoài preview.

### Interview keywords

- Primitive, semantic alias, component token, computed value, CSF3, args, decorator, `play`, Autodocs.

### Câu hỏi đào sâu

- Nếu một consumer đã override component token ở phần tử cha, cách chuyển vị trí khai alias ảnh hưởng hợp đồng đó thế nào?
- Nếu Controls đổi prop và DOM đúng nhưng `play` lỗi, kiểm tra tên truy vấn, timing và spy theo thứ tự nào?
