Khi nút nhìn đúng nhưng bàn phím không kích hoạt được, hoặc utility hiện trong DOM mà giao diện vẫn theo MUI, bạn sẽ lần lỗi từ đâu? Bài này tách cơ chế HTML và accessibility khỏi cơ chế mà CSS chọn declaration thắng. MUI và Tailwind CSS có minh chứng ở Smart Hub. HTML và CSS/SCSS nằm trong Technical Skills của CV.

## objectives

- Chọn được phần tử semantic và cách gán accessible name cho các control thông dụng.
- Kiểm được điều hướng bàn phím, focus khi mở và đóng modal, và một số tiêu chí WCAG 2.2 AA thường gặp.
- Dự đoán được declaration thắng khi khác layer, khác specificity, cùng thứ tự hoặc có `!important`.
- Biên dịch một SCSS module bằng `@use` và chỉ ra giá trị nào còn thay được lúc chạy.
- Chẩn đoán được utility Tailwind bị thiếu, gắn nhầm slot hoặc bị rule MUI thắng trong cascade.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| semantics | /sɪˈmæntɪks/ | ngữ nghĩa | Vai trò và ý nghĩa mà phần tử biểu đạt cho browser và công cụ hỗ trợ |
| landmark | /ˈlændˌmɑrk/ | vùng mốc | Vùng nội dung như navigation hoặc main mà người dùng công cụ hỗ trợ có thể đi tới |
| accessible name | /əkˈsɛsəbəl neɪm/ | tên truy cập | Tên của control được tính từ nguồn như nhãn, nội dung hoặc ARIA |
| focus | /ˈfoʊkəs/ | tiêu điểm | Vị trí nhận thao tác bàn phím hiện tại trong giao diện |
| inert | /ɪˈnɝt/ | bị khóa tương tác | Trạng thái subtree bỏ khỏi tương tác và điều hướng focus thông thường |
| contrast ratio | /ˈkɑntræst ˈreɪʃioʊ/ | tỷ lệ tương phản | Tỷ lệ tính từ độ chói tương đối của hai màu |
| cascade | /kæˈskeɪd/ | cơ chế xếp ưu tiên CSS | Xếp các declaration cạnh tranh cho cùng một property |
| specificity | /ˌspɛsəˈfɪsəti/ | độ đặc hiệu | Trọng số selector dùng khi các tầng ưu tiên cao hơn đã hòa |
| cascade layer | /kæˈskeɪd ˈleɪɚ/ | lớp ưu tiên CSS | Nhóm declaration có thứ tự ưu tiên trong cùng origin và context |
| utility class | /juˈtɪləti klæs/ | lớp tiện ích CSS | Class phổ biến cho một thuộc tính hoặc một nhóm hành vi nhỏ |
| slot | /slɑt/ | phần tử con tùy biến | Vị trí như root hay input mà MUI cho cấu hình qua API của component |
| computed value | /kəmˈpjutəd ˈvælju/ | giá trị đã tính | Giá trị sau các bước tính toán, dùng cho kế thừa và xử lý tiếp |

## fundamentals

### WHAT: Ngữ nghĩa và CSS trả lời hai câu hỏi khác nhau

HTML dựng cấu trúc và hợp đồng tương tác. Dùng `main` cho nội dung chính, `nav` cho cụm điều hướng chính, heading theo cấu trúc nội dung, `a` có `href` để điều hướng và `button` để thực hiện hành động. Với form, nối `label[for]` tới `input[id]` để nhãn nhìn thấy cũng cấp tên cho trường. Browser ánh xạ phần tử sang thông tin như role, accessible name và state cho công cụ hỗ trợ. CSS quyết định trình bày. SCSS là cú pháp Sass biên dịch thành CSS trước khi browser đọc. [WHATWG, HTML elements](https://html.spec.whatwg.org/multipage/semantics.html), [W3C, HTML Accessibility API Mappings](https://www.w3.org/TR/html-aam/), [W3C, Accessible Name and Description Computation](https://www.w3.org/TR/accname-1.2/)

### WHY: Một giao diện có thể nhìn đúng mà vẫn không dùng được

`role="button"` cung cấp ngữ nghĩa cho công cụ hỗ trợ. `tabindex="0"` đưa một phần tử phù hợp vào thứ tự Tab. Hai thuộc tính đó chưa tạo hành vi kích hoạt mặc định bằng Enter hoặc Space. Một `<button type="button">` cho sẵn cả ngữ nghĩa và cơ chế kích hoạt qua bàn phím. Dùng phần tử native khi có sẵn hành vi phù hợp. Với widget tùy biến, tự hoàn thiện keyboard contract, trạng thái và focus rồi kiểm bằng browser và công cụ hỗ trợ. [WAI, APG Read Me First](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/), [WHATWG, Button](https://html.spec.whatwg.org/multipage/form-elements.html#the-button-element)

### HOW: Đo hành vi và tìm declaration chi phối

- Xem Accessibility tree và thử bàn phím thật. Kiểm thứ tự Tab, Enter hoặc Space, focus hiển thị và vùng focus có bị overlay che hoàn toàn hay không. Với modal, đưa focus vào modal, chặn tương tác với nền, có cách đóng bằng bàn phím và chọn đích focus khi đóng.
- WCAG 2.2 mức AA đòi hỏi đạt cả tiêu chí A và AA trên toàn trang và mọi bước của một quy trình trong phạm vi áp dụng. Khi dùng bàn phím, kiểm 2.1.1 Keyboard (A), 2.4.3 Focus Order (A), 2.4.7 Focus Visible (AA) và 2.4.11 Focus Not Obscured Minimum (AA). Với pointer, 2.5.8 Target Size Minimum (AA) đặt ngưỡng 24 × 24 CSS px, có ngoại lệ như khoảng cách đủ hoặc liên kết inline trong đoạn văn. Theo 1.4.3 Contrast Minimum (AA), chữ thường cần ít nhất 4.5:1 và chữ lớn cần ít nhất 3:1, có ngoại lệ như logo và chữ trong control không hoạt động. Theo 1.4.11 Non-text Contrast (AA), dấu hiệu thị giác cần để nhận biết control hoặc state thường cần đạt 3:1 với màu liền kề. [W3C, WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- Với xung đột style, chọn đúng DOM node và đúng trạng thái, như `:hover` hay `.Mui-disabled`. Xem rule có được sinh và match không. Tại cùng một origin và importance, thứ tự layer được xét trước specificity. Khi dùng MUI 7 với Tailwind 4, bật layer cho MUI và khai `mui` trước `utilities` để utility thường có thể ghi đè declaration thường trên cùng slot. [W3C, CSS Cascade Level 5](https://www.w3.org/TR/css-cascade-5/#cascade-sort), [Material UI, Tailwind CSS v4 integration](https://mui.com/material-ui/integrations/tailwindcss/tailwindcss-v4/)

### Khi nào dùng, khi nào không

Dùng phần tử HTML native và CSS cho form đơn giản hoặc element có hành vi có sẵn. MUI cung cấp component, theme và slot API nếu app cần nhất quán ở nhiều nơi. Tailwind hữu ích cho layout và utility nhìn thấy ngay ở call site. Khi một style thuộc chính sách chung của mọi MUI component, đặt nó ở theme hoặc public variant. Dùng Sass `@use` cho mixin và phép tính lúc build, CSS custom properties cho giá trị đổi theo theme lúc chạy, xem bài 6.5.

### Hiểu lầm thường gặp

- `aria-describedby` bổ sung phần mô tả, thường là hướng dẫn hoặc lỗi. Accessible name giúp nhận biết control và có thể lấy từ nhãn HTML. Nếu đặt tên qua ARIA cho một control có nhãn chữ nhìn thấy, giữ nguyên phần chữ đó trong tên truy cập để người dùng lệnh giọng nói có thể gọi theo nhãn. [W3C, Understanding Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html)
- Thứ tự chuỗi class trong `className` không xác định rule CSS nào thắng. Kiểm CSS do tool sinh, layer, độ đặc hiệu, và thứ tự stylesheet.
- Công cụ tự động phát hiện được một số lỗi như thiếu tên và một số vấn đề tương phản. Cần chạy luồng bằng bàn phím và công cụ hỗ trợ để kiểm focus, lời báo lỗi hữu ích và ngữ nghĩa đúng với tác vụ.

## internals

Giả sử `<button class="MuiButton-root rounded-none">Lưu</button>` nhận `border-radius` từ thư viện và một utility. Browser xếp ưu tiên theo từng property trên từng phần tử. Với CSS của cùng document, có thể lần theo các bước sau.

| Bước | So điều gì | Ý nghĩa khi debug |
|---|---|---|
| 1. Relevance | Selector match, điều kiện như `@media` và trạng thái hiện tại | Utility không match hoặc chưa được sinh thì không tham gia tranh chấp |
| 2. Origin và importance | Transition đang chạy đứng trên các nhóm declaration. Tiếp theo là nhóm important theo thứ tự UA, user, author. Animation nằm trên nhóm normal, trong đó author cao hơn user rồi UA | `!important` thuộc một lớp ưu tiên riêng và transition đang chạy có thể tạm chi phối giá trị |
| 3. Context, style gắn trực tiếp, layer | Nếu có encapsulation như shadow tree, context được xét. Trong cùng origin và context, style gắn trực tiếp vào phần tử có ưu tiên hơn rule selector cùng importance. Rule author normal ngoài layer cao hơn rule normal trong layer. Giữa các layer normal, layer xuất hiện sau thắng | Layer MUI chưa bật có thể để rule ở ngoài layer. Thay đổi specificity của utility vẫn thua ở bước này |
| 4. Specificity | So ba cột ID, class/attribute/pseudo-class, type/pseudo-element theo thứ tự từ trái. `:where()` góp 0, còn `:is()` và `:not()` lấy trọng số theo đối số có specificity cao nhất | `.MuiButton-root.Mui-disabled` có hai thành phần ở cột class. Kết quả chỉ có ý nghĩa khi các ưu tiên trước đã hòa |
| 5. Proximity và thứ tự | Với `@scope` được hỗ trợ, scope gần hơn thắng khi độ đặc hiệu hòa. Sau đó đến declaration xuất hiện sau | Vị trí thẻ style hoặc thứ tự rule trong file có ý nghĩa ở bước cuối. Vị trí token trong `class` không dùng để so |

Với `!important` giữa các rule stylesheet cùng origin và context, thứ tự layer đảo chiều. Layer khai trước thắng layer khai sau và rule important trong layer thắng rule important ngoài layer. CSS `style` gắn trên element cũng cần kiểm nếu MUI hoặc app dùng inline style. Với accessibility, `document.activeElement` giúp tìm focus DOM của trang hiện tại, còn Accessibility tree cho biết vai trò và tên mà browser ánh xạ. Đây là hai phép đo khác nhau. [W3C, CSS Cascade Level 5](https://www.w3.org/TR/css-cascade-5/#cascade-sort), [CSSWG, CSS Cascade Level 6 và scoping proximity](https://drafts.csswg.org/css-cascade-6/#cascade-sort), [W3C, Selectors Level 4](https://www.w3.org/TR/selectors-4/#specificity-rules)

### Mô hình đơn giản hóa và implementation thực tế

Trong câu hỏi CSS thông thường, giới hạn giả định vào author rules, cùng node, cùng property, không animation hay shadow tree, rồi đọc layer → specificity → thứ tự stylesheet. Dùng đặc tả khi có inline style, `!important` hoặc `@scope`. MUI với Emotion sinh rule và có thể đưa chúng vào `@layer mui`. Tailwind 4 sinh utility từ tên class hoàn chỉnh tìm thấy trong source. Hai tool tạo stylesheet, còn browser áp dụng cascade. Với DOM và CSSOM đi vào layout, paint và composite, xem bài 7.1. [Material UI, CSS Layers](https://mui.com/material-ui/customization/css-layers/), [Tailwind CSS, Detecting classes in source files](https://tailwindcss.com/docs/detecting-classes-in-source-files)

## workflow

```flow
title: Lần lỗi tương tác và style tại phần tử thật
Tìm node thực tế | Inspect control và slot MUI chứa text hoặc property cần sửa.
Kiểm ngữ nghĩa | Đối chiếu role, tên, trạng thái và chức năng native.
Thử bằng bàn phím | Theo Tab, kích hoạt control rồi xem focus khi mở hoặc đóng lớp nổi.
Đọc Styles | Kiểm rule CSS có xuất hiện, match và thắng ở đúng trạng thái không.
Kiểm lại luồng | Chạy đường thao tác trên dữ liệu và viewport từng tái hiện lỗi.
```

Đi theo sơ đồ từ thao tác người dùng. Nếu control kích hoạt được nhưng không có chỉ báo focus, giữ semantic hiện có và kiểm style của `:focus-visible`. Nếu utility không có trong Styles, xem CSS đầu ra và nguồn Tailwind quét trước. Nếu rule có mà bị gạch, tìm declaration thắng và lý do ưu tiên trước khi tăng specificity.

## code

### Ví dụ 1: Form có tên, hướng dẫn và nút với chức năng rõ ràng

Lưu HTML rồi mở trong trình duyệt. Bấm nhãn, đi qua form bằng Tab và thử Lưu khi chưa điền email. Ví dụ dùng validation native và in dữ liệu ra Console nếu form hợp lệ.

```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8">
<title>Thông tin liên hệ</title>
<main>
  <h1>Thông tin liên hệ</h1>
  <form id="contact-form">
    <label for="contact-email">Email liên hệ</label>
    <input type="email" id="contact-email" name="email" required
      aria-describedby="contact-hint">
    <p id="contact-hint">Dùng email nhận thông báo xác nhận.</p>
    <button type="submit">Lưu</button>
  </form>
</main>
<script>
  document.querySelector('#contact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    console.log(new FormData(event.currentTarget).get('email'));
  });
</script>
</html>
```

Click nhãn đưa focus vào trường. Accessibility tree cho tên «Email liên hệ» và phần mô tả lấy từ `contact-hint`. Khi giá trị thiếu hoặc sai kiểu email, kiểm tra ràng buộc native chặn đường submit. Khi hợp lệ, Console in giá trị đã nhập. Với dự án thật, backend vẫn cần tự validate dữ liệu.

**Lỗi thường gặp** Dùng placeholder làm nhãn duy nhất hoặc dùng `button` bỏ `type` trong form cho một thao tác phụ. Nút phụ nên ghi `type="button"` nếu nhiệm vụ của nó không phải submit.

**Ứng dụng production** Giữ nhãn nhìn thấy sau khi người dùng nhập. Khi báo lỗi từ backend, liên kết thông báo với trường, đặt `aria-invalid` ở control phù hợp và kiểm đường đi tới lỗi bằng bàn phím.

### Ví dụ 2: Tính độ tương phản của hai màu chữ ứng viên

Ví dụ dùng công thức WCAG 2.2 cho các kênh sRGB đã chuẩn hóa và chỉ xét các màu đặc, không alpha. Tỉ lệ được làm tròn để in, còn phép so ngưỡng dùng giá trị đầy đủ.

```js run
function luminance(hex) {
  const [r, g, b] = hex.match(/.{2}/g).map((channel) => {
    const srgb = Number.parseInt(channel, 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const color of ["777777", "666666"]) {
  const [dark, light] = [luminance(color), luminance("ffffff")].sort((a, b) => a - b);
  const ratio = (light + 0.05) / (dark + 0.05);
  console.log(`#${color}`, ratio.toFixed(2), ratio >= 4.5 ? "pass" : "fail");
}
```
```output
#777777 4.48 fail
#666666 5.74 pass
```

Tuyến tính hóa từng kênh sRGB rồi tính độ chói tương đối bằng tổng có trọng số. Cộng `0.05` vào độ chói của mỗi màu, rồi chia kết quả của màu sáng cho màu tối. `#777` trên trắng sát ngưỡng chữ thường và vẫn trượt vì giá trị thật nhỏ hơn `4.5`. [W3C, WCAG 2.2, Contrast Ratio](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio)

**Lỗi thường gặp** Làm tròn đến một chữ số rồi so với `4.5`. Với alpha, gradient hoặc ảnh nền, cần xem cặp màu thực tế sau khi phối màu và các vị trí liên quan.

**Ứng dụng production** Đo các cặp chữ và nền theo theme, rồi thử focus và các state trong trình duyệt. Tương phản đạt ngưỡng của một cặp màu chỉ kiểm được một phần của tiêu chí.

### Ví dụ 3: Layer thay đổi người thắng trước khi so ID

Mỗi nút nhận một rule theo ID từ layer `library` và một rule theo class từ layer `utilities`. Lưu thành file HTML để thấy cách normal và important xếp thứ tự.

```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Thứ tự layer</title>
<style>
  @layer library, utilities;
  @layer library {
    #normal { border-radius: 12px; }
    #important { border-radius: 12px !important; }
  }
  @layer utilities {
    .square { border-radius: 0; }
    .square.urgent { border-radius: 0 !important; }
  }
</style>
<button type="button" id="normal" class="square">Normal</button>
<button type="button" id="important" class="square urgent">Important</button>
</html>
```

Computed `border-radius` là `0px` cho nút `normal` và `12px` cho nút `important`. Utility normal thắng do layer trễ hơn. Với important, layer library sớm hơn thắng trước bước so specificity.

**Lỗi thường gặp** Cộng specificity của ID và class thành một điểm số rồi so trước layer. Thử đảo thứ tự hai tên layer và so kết quả.

**Ứng dụng production** Khai thứ tự layer toàn app tại điểm vào CSS. Khi review một rule ngoài layer, xác định rõ nó có được phép đứng trên các utility normal hay không.

### Ví dụ 4: SCSS dùng namespace lúc build và CSS variable lúc chạy

Hai block lần lượt là `_spacing.scss` và `button.scss` trong cùng thư mục. Chạy `sass button.scss button.css` với Dart Sass.

```scss
$unit: 4px;

@mixin inset($blocks) {
  padding-inline: $unit * $blocks;
}
```

```scss
@use "spacing";

.save-button {
  @include spacing.inset(3);
  color: var(--action-fg, #fff);

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
}
```

File sinh có `padding-inline: 12px` và selector `.save-button:focus-visible`. `var(--action-fg, #fff)` còn nguyên để browser quyết định theo theme. `@use` lấy biến và mixin qua namespace. Trong một lần biên dịch, Sass nạp mỗi module theo canonical URL một lần. Kiểm outline của ví dụ trên nền thật vì `currentColor` có thể phù hợp với nền nút nhưng trùng nền xung quanh. [Sass, @use](https://sass-lang.com/documentation/at-rules/use/)

**Lỗi thường gặp** Dùng biến `$unit` rồi kỳ vọng thay nó bằng một thao tác đổi theme trên DOM. Biến Sass đã biến thành giá trị CSS ở lúc build.

**Ứng dụng production** Giữ SCSS cho hàm và mixin hữu ích. Dùng nesting nông để specificity của CSS biên dịch dễ dự đoán, và mở CSS đầu ra khi sửa xung đột với class từ thư viện.

## comparison

| Cách triển khai | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| HTML native với CSS | Sẵn ngữ nghĩa và hành vi cơ bản, ít mã phụ cho control chuẩn | Widget phức tạp có thể cần thêm logic và kiểm trên nhiều browser | Form, link, button, nội dung có cấu trúc |
| CSS/SCSS module | Viết được selector và thuộc tính chuẩn, Sass hỗ trợ mixin lúc build | Nesting và nhiều selector toàn cục làm khó đoán người thắng | Style cục bộ có cấu trúc hoặc xử lý Sass tái sử dụng |
| MUI theme, `sx` và slot | Có component, state class và điểm tùy biến theo API | Cần hiểu slot, Emotion, theme và stylesheet khi phối hợp hệ style khác | Thiết lập variant dùng chung hoặc tùy biến UI vốn dùng MUI |
| Tailwind utility | Style layout và state thể hiện ngay tại call site | Build cần nhìn thấy class hoàn chỉnh, override vẫn phụ thuộc cascade | Layout, responsive state và thay đổi cục bộ |

## questions

### Q: Semantic HTML là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: html | project: -

**Ngắn:** Semantic HTML là chọn thẻ theo chức năng nội dung. Ví dụ tôi dùng link khi đi tới một URL và nút khi chạy hành động. Browser từ đó có thể cung cấp role và hành vi mặc định phù hợp cho bàn phím và công cụ hỗ trợ.

**Sâu:** Dùng `main`, `nav` và heading để biểu đạt cấu trúc tài liệu, dùng `label` để đặt tên trường. **Bẫy follow-up.** Một thẻ `a` thiếu `href` không cung cấp hợp đồng điều hướng như link thông thường. Gắn `onClick` rồi style giống link vẫn cần xem nó thực hiện điều hướng hay hành động.

### Q: ARIA là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: html | project: -

**Ngắn:** ARIA là cách bổ sung role, trạng thái và tên cho công cụ hỗ trợ. Tôi sẽ chọn phần tử native có sẵn hành vi cần dùng, rồi thêm ARIA ở phần còn thiếu. Ví dụ, tôi có thể đặt tên dialog theo tiêu đề bên trong nó.

**Sâu:** Dùng `aria-labelledby` trên dialog để lấy tên từ heading, hoặc cập nhật `aria-expanded` trên nút mở một vùng disclosure tùy biến. Gán role lên `div` không thêm hành vi kích hoạt. **Bẫy follow-up.** Đặt `aria-hidden="true"` lên vùng cha có control còn focus được có thể khiến bàn phím tới một control mà công cụ hỗ trợ không trình bày.

### Q: WCAG 2.2 AA là gì?
> type: fundamental | difficulty: middle | priority: P2 | skills: html, css-scss | project: -

**Ngắn:** Đó là mức conformance theo tiêu chí A và AA của WCAG 2.2. Khi kiểm form, tôi sẽ thử bàn phím, thứ tự focus, nhãn, lỗi và độ tương phản. Tôi kiểm cả luồng hoàn chỉnh vì lỗi có thể chỉ xảy ra ở dialog hoặc ở bước sau khi submit.

**Sâu:** 2.4.11 AA yêu cầu phần tử đang có keyboard focus không bị nội dung do tác giả tạo che hoàn toàn. 2.4.7 AA yêu cầu có chế độ hiển thị chỉ báo focus. **Bẫy follow-up.** Thấy một góc component có thể đủ cho phép thử «không bị che hoàn toàn», nhưng vẫn phải đánh giá chỉ báo focus và các tiêu chí liên quan.

### Q: CSS specificity là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: css-scss | project: -

**Ngắn:** Specificity là trọng số của selector. Tôi so số ID trước, rồi class và các thành phần cùng nhóm, cuối cùng là tên thẻ và pseudo-element. Chỉ đến bước này khi các ưu tiên như origin, importance và layer đã hòa.

**Sâu:** `.table .cell` có `(0,2,0)`, `#report .cell` có `(1,1,0)`, còn `:where(#report) .cell` có `(0,1,0)`. **Bẫy follow-up.** Trong hai layer author normal khác nhau, selector chỉ có một class ở layer trễ có thể thắng selector có ID ở layer sớm.

### Q: CSS và SCSS khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P2 | skills: css-scss | project: -

**Ngắn:** CSS là ngôn ngữ trình duyệt áp dụng. SCSS là cú pháp Sass có biến, mixin và module để tạo CSS. Nếu cần đổi một giá trị theo theme khi app đang chạy, tôi sẽ giữ giá trị đó dưới dạng CSS custom property.

**Sâu:** `@use` cho phép gọi member qua namespace và hạn chế tên toàn cục. Nesting Sass sẽ tạo selector CSS mà browser so như mọi selector khác. **Bẫy follow-up.** CSS cũng có nesting native. Khi nói về specificity, phải xem cú pháp và selector đầu ra cụ thể của trường hợp đang dùng. [Sass, @use](https://sass-lang.com/documentation/at-rules/use/), [CSSWG, CSS Nesting](https://drafts.csswg.org/css-nesting-1/)

### Q: Khi đóng modal sau khi xóa một hàng, nên trả focus về đâu?
> type: practical | difficulty: middle | priority: P2 | skills: html, mui | project: -

**Ngắn:** Nếu nút mở modal vẫn tồn tại và dùng được, tôi sẽ trả focus về nó. Nếu đã xóa hàng chứa nút đó, tôi chọn chỗ tiếp tục hợp lý như nút của hàng kế tiếp hoặc tiêu đề danh sách. Tôi kiểm lại bằng cách đóng modal chỉ với bàn phím.

**Sâu:** `showModal()` đưa dialog vào top layer và làm nội dung nền inert trong document. Cần chọn initial focus hợp lý, có cách đóng và xử lý đích thay thế khi opener biến mất. **Bẫy follow-up.** Với một dialog dài có nội dung cần đọc trước, initial focus có thể là tiêu đề tĩnh `tabindex="-1"` bên trong dialog. Với xác nhận khó hoàn tác, nút Hủy thường là lựa chọn phù hợp. [WAI, Dialog Modal Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), [WHATWG, Dialog](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element)

### Q: Vì sao thêm class `rounded-none` sau class MUI mà góc nút vẫn bo?
> type: mechanism | difficulty: middle | priority: P0 | skills: mui, tailwind, css-scss | project: smart-hub

**Ngắn:** Ở Smart Hub tôi đã dùng agent để triển khai UI với MUI và Tailwind rồi review kết quả. Nếu gặp hiện tượng này, tôi sẽ mở Styles của nút để xem utility có được sinh, đã gắn đúng node chưa, và rule MUI đang ở layer nào.

**Sâu:** Với Tailwind 4, `rounded-none` ở layer utilities. Nếu Emotion sinh rule MUI ở ngoài layer thì rule author normal đó thắng utility normal. Khi bật `enableCssLayer`, kiểm `mui` đã đứng trước `utilities`. **Bẫy follow-up.** Đổi thứ tự class trong prop không đổi thứ tự layer. Nếu muốn style slot bên trong như `htmlInput` trên `TextField`, phải kiểm class ở slot đó.

### Q: Làm gì khi MUI bị ghi đè khác nhau giữa HTML SSR và sau hydration?
> type: production | difficulty: senior | priority: P0 | skills: mui, tailwind | project: -

**Ngắn:** Tôi sẽ kiểm HTML lúc server trả và DOM sau hydration. Tôi muốn thấy MUI vào cùng layer và thứ tự layer được khai sớm ở cả hai lượt. Với Next.js App Router, tôi dùng provider dành cho phiên bản Next đang chạy để gom style server.

**Sâu:** Ở cấu hình MUI 7 và Tailwind 4, dùng `AppRouterCacheProvider` có `options={{ enableCssLayer: true }}` và khai order trong CSS toàn cục. Với SPA thuần có thể dùng `StyledEngineProvider enableCssLayer` và thiết lập order theo hướng dẫn. `injectFirst` hữu ích cho bài toán thứ tự chèn rule trong cấu hình unlayered như một số tích hợp với Tailwind 3. **Bẫy follow-up.** Chèn sớm một rule normal ngoài layer vẫn không đưa rule đó xuống dưới utility normal trong layer. [Material UI, Tailwind CSS v4 integration](https://mui.com/material-ui/integrations/tailwindcss/tailwindcss-v4/), [Material UI, Style library interoperability](https://mui.com/material-ui/integrations/interoperability/)

### Q: Vì sao `bg-${tone}-600` không có CSS sau build Tailwind?
> type: production | difficulty: middle | priority: P0 | skills: tailwind | project: -

**Ngắn:** Tailwind quét source để tìm tên class đầy đủ. Chuỗi ghép chỉ thành `bg-red-600` lúc React render, nên DOM có class nhưng stylesheet có thể thiếu rule. Tôi sẽ map từng giá trị `tone` sang chuỗi class đầy đủ.

**Sâu:** Với Tailwind 4, nếu class nằm trong package mà scanner mặc định bỏ qua, đăng ký đường dẫn với `@source`. Nếu màu thực sự là dữ liệu runtime, có thể truyền một custom property rồi dùng utility tĩnh tham chiếu nó. **Bẫy follow-up.** Có tên trong DOM và có rule match là hai phép kiểm riêng. Tìm tên đầy đủ trong CSS sinh trước khi chỉnh layer.

### Q: Sửa thế nào khi nút đang có focus bị sticky footer che mất?
> type: follow-up | difficulty: middle | priority: P2 | skills: html, css-scss | project: -

**Ngắn:** Tôi sẽ xem phần tử có focus đang nằm ở đâu trong vùng cuộn. Nếu footer che hết nút, outline lớn hơn chưa đưa nút vào vùng nhìn thấy. Tôi sẽ chỉnh vùng cuộn hoặc cách bố trí footer rồi thử Tab tiến và Tab lùi.

**Sâu:** `scroll-padding` trên đúng scroll container hoặc `scroll-margin` trên target có thể dành vùng tránh footer cho phép cuộn liên quan. Tái hiện ở viewport nhỏ và khi zoom. **Bẫy follow-up.** Hidden focus do overlay và focus ring bị CSS xóa là hai nguyên nhân riêng. Đo hình học vùng bị che và xem rule `:focus-visible` để phân biệt. [WAI, Understanding Focus Not Obscured Minimum](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)

## cases

### Case: Nút dạng div nhận focus nhưng bàn phím không kích hoạt
> group: reliability | tech: html | priority: P2 | project: -

#### Scenario
Case minh họa: Control nhân đôi dòng dùng `div` có role button, focus được và có handler click.

#### Symptom
Click bằng chuột cập nhật dòng trạng thái. Tab tới control rồi nhấn Enter hoặc Space vẫn thấy `0 bản sao` sau khi tải lại trang.

#### Root Cause
Role và tabindex cung cấp ngữ nghĩa và thứ tự focus. `div` không có thuật toán kích hoạt native của nút. Handler chỉ nghe sự kiện `click`.

#### Reproduction
Mở từng block HTML riêng. Nhấn Tab tới «Nhân đôi» rồi Enter và Space. Bản trước giữ số `0`, bản sau tăng thêm một lần cho mỗi lần bấm. Tải lại và kiểm click chuột để so cùng hành vi.

#### Debugging
Quan sát focus và breakpoint trong handler click. Nếu muốn thấy đường input, theo dõi `keydown` và `click` của control trong DevTools.

#### Tools
Bàn phím, Accessibility tree và Event Listener Breakpoints trong DevTools.

#### Solution
Dùng `<button type="button">` và giữ handler click. Browser cung cấp activation bằng bàn phím cho button.

#### Code Before
```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Nhân đôi dòng</title>
<div id="duplicate" role="button" tabindex="0">Nhân đôi</div>
<p id="count" role="status">0 bản sao</p>
<script>
  let copies = 0;
  document.querySelector('#duplicate').addEventListener('click', () => {
    document.querySelector('#count').textContent = `${++copies} bản sao`;
  });
</script>
</html>
```

#### Code After
```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Nhân đôi dòng</title>
<button id="duplicate" type="button">Nhân đôi</button>
<p id="count" role="status">0 bản sao</p>
<script>
  let copies = 0;
  document.querySelector('#duplicate').addEventListener('click', () => {
    document.querySelector('#count').textContent = `${++copies} bản sao`;
  });
</script>
</html>
```

#### Trade-off
Button có style mặc định của browser. Có thể chỉnh style cho sản phẩm, đồng thời giữ focus indicator và vùng bấm cần thiết. Handler click vẫn gọi ở cùng đường với chuột.

#### Prevention
Thử chuột, Enter và Space trên mọi control hành động được công bố. Kiểm mỗi thao tác kích hoạt đúng một lần.

#### Interview Answer
Tôi sẽ thử Tab rồi Space và xem handler click có chạy không. Ở đây control có role button nhưng vẫn là `div`, nên browser không kích hoạt nó như nút thật. Tôi đổi sang button và giữ nguyên handler click.

### Case: Xóa hàng qua modal làm focus rơi khỏi vị trí làm việc
> group: state | tech: html | priority: P2 | project: -

#### Scenario
Case minh họa: Hàng A có nút mở dialog xác nhận xóa. Sau khi xác nhận, hàng A và nút mở cùng biến mất. Hàng B là hàng kế tiếp còn lại.

#### Symptom
Focus đi vào dialog khi mở. Sau khi xóa, người dùng mất vị trí đang làm việc vì target đã xóa và focus không được đưa tới hàng B.

#### Root Cause
Nút mở đã bị gỡ trước lúc `dialog.close()` nên cơ chế hồi focus không có đích hợp lệ. Ứng dụng chưa chọn một target theo kết quả thao tác.

#### Reproduction
Mở từng file HTML. Tab vào «Xóa A», nhấn Enter, rồi Tab từ «Hủy» tới «Xác nhận» và nhấn Enter. Xem `document.activeElement` trong Console và kiểm hàng B. Bản trước không đưa focus tới hàng B, bản sửa in `next`. Tải lại trang rồi thử Esc thay vì xác nhận để thấy đường hủy vẫn trở về nút mở còn tồn tại.

#### Debugging
Đặt breakpoint trước khi xóa, sau `close` rồi kiểm `opener.isConnected` và `document.activeElement`. Đảm bảo chỉ xóa hàng, dialog vẫn còn trong document để hoàn tất close.

#### Tools
Trình duyệt, Console, DevTools và bàn phím.

#### Solution
Sau khi đóng modal trên đường xóa thành công, focus nút hàng B. Với danh sách thật, chọn hàng kế tiếp hoặc tiêu đề có `tabindex="-1"` nếu không còn control thích hợp.

#### Code Before
```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Xóa hàng</title>
<ul>
  <li id="row-a"><button type="button" id="open">Xóa A</button></li>
  <li><button type="button" id="next">Mở B</button></li>
</ul>
<dialog id="dialog" aria-labelledby="heading">
  <h2 id="heading">Xóa hàng A?</h2>
  <form method="dialog"><button autofocus value="cancel">Hủy</button></form>
  <button type="button" id="confirm">Xác nhận</button>
</dialog>
<script>
  const opener = document.querySelector('#open');
  const dialog = document.querySelector('#dialog');
  opener.addEventListener('click', () => dialog.showModal());
  document.querySelector('#confirm').addEventListener('click', () => {
    document.querySelector('#row-a').remove();
    dialog.close();
    console.log(document.activeElement.id || document.activeElement.tagName);
  });
</script>
</html>
```

#### Code After
```html
<!doctype html>
<html lang="vi">
<meta charset="utf-8"><title>Xóa hàng</title>
<ul>
  <li id="row-a"><button type="button" id="open">Xóa A</button></li>
  <li><button type="button" id="next">Mở B</button></li>
</ul>
<dialog id="dialog" aria-labelledby="heading">
  <h2 id="heading">Xóa hàng A?</h2>
  <form method="dialog"><button autofocus value="cancel">Hủy</button></form>
  <button type="button" id="confirm">Xác nhận</button>
</dialog>
<script>
  const opener = document.querySelector('#open');
  const dialog = document.querySelector('#dialog');
  opener.addEventListener('click', () => dialog.showModal());
  document.querySelector('#confirm').addEventListener('click', () => {
    document.querySelector('#row-a').remove();
    dialog.close();
    document.querySelector('#next').focus();
    console.log(document.activeElement.id || document.activeElement.tagName);
  });
</script>
</html>
```

#### Trade-off
Chọn hàng B làm đích hợp với xóa một hàng giữa danh sách. Với hàng cuối hoặc danh sách lọc bất đồng bộ, cần chọn đích vẫn còn sau khi DOM cập nhật. Trong React, đặt focus sau commit của DOM có target mới.

#### Prevention
Test hủy và xác nhận bằng bàn phím. Assert đích focus sau khi xóa hàng giữa và hàng cuối.

#### Interview Answer
Tôi sẽ xem nút mở modal còn trong DOM lúc đóng hay không. Ở đây nút đó đi theo hàng đã xóa. Tôi để focus sang hàng tiếp theo khi xóa thành công và kiểm đường Hủy vẫn trở về nút cũ.

### Case: Tailwind có rule nhưng border radius MUI vẫn thắng
> group: rendering | tech: mui, tailwind, css-scss | priority: P0 | project: -

#### Scenario
Case minh họa: Một app React chạy Vite với MUI 7, Emotion và Tailwind 4 muốn một nút vuông bằng `rounded-none`.

#### Symptom
Nút có class `rounded-none` và DevTools thấy declaration của nó, nhưng computed `border-radius` vẫn theo theme MUI mặc định.

#### Root Cause
MUI sinh CSS normal ngoài layer vì provider chưa bật CSS layer. Utility normal nằm trong `utilities`. Rule ngoài layer thắng trước lúc so specificity.

#### Reproduction
Trong Vite React đã cài `@mui/material` 7, `@emotion/react`, `@emotion/styled`, `tailwindcss` 4 và bật plugin `@tailwindcss/vite`, đặt CSS dưới đây vào `src/index.css`. Dùng từng block TSX làm `src/main.tsx` với `<div id="root"></div>` trong `index.html` của Vite. Khởi động dev server, inspect nút và so computed radius. Bản trước ra `4px` với theme mặc định. Bản sửa ra `0px` khi không có rule khác ghi đè.

```css
@layer theme, base, mui, components, utilities;
@import "tailwindcss";
```

#### Debugging
Chọn đúng root button. Mở Styles xem `rounded-none` bị gạch ở layer nào. Kiểm rule Emotion thắng nằm ngoài layer ở bản trước và trong `mui` ở bản sau.

#### Tools
DevTools Styles và Computed, CSS đầu ra của Tailwind, provider MUI của Vite.

#### Solution
Bật `enableCssLayer` trên provider MUI và giữ `mui` trước `utilities`. `GlobalStyles` khai order bên trong provider theo cấu hình SPA của MUI.

#### Code Before
```tsx
import { createRoot } from "react-dom/client";
import Button from "@mui/material/Button";
import GlobalStyles from "@mui/material/GlobalStyles";
import { StyledEngineProvider } from "@mui/material/styles";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StyledEngineProvider>
    <GlobalStyles styles="@layer theme, base, mui, components, utilities;" />
    <Button variant="contained" className="rounded-none">Lưu</Button>
  </StyledEngineProvider>,
);
```

#### Code After
```tsx
import { createRoot } from "react-dom/client";
import Button from "@mui/material/Button";
import GlobalStyles from "@mui/material/GlobalStyles";
import { StyledEngineProvider } from "@mui/material/styles";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StyledEngineProvider enableCssLayer>
    <GlobalStyles styles="@layer theme, base, mui, components, utilities;" />
    <Button variant="contained" className="rounded-none">Lưu</Button>
  </StyledEngineProvider>,
);
```

#### Trade-off
Layer order thành chính sách áp dụng chung. Review các nút đã có utility và state như hover hoặc disabled, vì sau thay đổi sẽ có thêm rule normal ở `utilities` có thể ghi đè MUI khi chúng cùng match và tác động lên một property.

#### Prevention
Giữ thứ tự layer ở entry CSS hoặc provider theo framework. Kiểm computed style của một utility chủ ý override MUI trên app đã build. Nếu cần đổi phần con, dùng `slotProps` tương ứng của component.

#### Interview Answer
Tôi thấy utility đã có rule nên sẽ đọc declaration đang thắng. Ở đây MUI sinh rule ngoài layer nên ghi đè utility normal. Khi đưa MUI vào `mui` và để `utilities` đứng sau, tôi kiểm lại đúng node và property đó.

### Case: Badge mất màu sau build vì class được ghép lúc render
> group: deployment | tech: tailwind | priority: P1 | project: -

#### Scenario
Case minh họa: Một badge dùng hai tone cho trạng thái phản hồi. Tên class nền được ghép bằng template string.

#### Symptom
DOM của badge đỏ có `bg-red-600`, nhưng CSS build không có selector tương ứng. Nền hiển thị trong suốt.

#### Root Cause
Source Tailwind quét chỉ có fragment `bg-` và `-600`. Class đầy đủ xuất hiện sau lúc build. Trong fixture không có nguồn khác cung cấp tên class đó.

#### Reproduction
Trong app Vite React với Tailwind 4 đã setup, `src/index.css` dùng `@import "tailwindcss";`. Import và render `<Badge tone="red" />` từ file `src/Badge.tsx` theo từng bản. Giữ duy nhất bản đang thử trong source và bỏ các tham chiếu khác tới `bg-red-600` hoặc `bg-blue-600`. Chạy `npm run build` rồi `npm run preview` theo script mặc định của Vite. Trước sửa DOM có tên đầy đủ mà thiếu rule. Sau sửa có rule và nền đỏ.

#### Debugging
Dò `bg-red-600` trong CSS build. Nếu thiếu, xem scanner có đọc đúng file và tên class có xuất hiện đầy đủ trong text hay không.

#### Tools
Tailwind 4, Vite production preview và DevTools Styles.

#### Solution
Map mỗi `tone` hỗ trợ tới một utility đầy đủ để scanner nhận ra.

#### Code Before
```tsx
type Tone = "red" | "blue";

export function Badge({ tone }: { tone: Tone }) {
  return <span className={`bg-${tone}-600 px-2 text-white`}>Phản hồi</span>;
}
```

#### Code After
```tsx
type Tone = "red" | "blue";
const backgroundByTone: Record<Tone, string> = {
  red: "bg-red-600",
  blue: "bg-blue-600",
};

export function Badge({ tone }: { tone: Tone }) {
  return <span className={`${backgroundByTone[tone]} px-2 text-white`}>Phản hồi</span>;
}
```

#### Trade-off
Map tĩnh hợp với tập tone hữu hạn và TypeScript có thể kiểm đủ key. Với màu tùy chọn theo dữ liệu, truyền một giá trị màu đã validate qua custom property và tham chiếu nó từ một class tĩnh.

#### Prevention
Test ít nhất một tone trong bản production giống bản phát hành. Nếu shared package chứa utility, khai nguồn Tailwind 4 cần scan và kiểm rule thực sự có trong CSS build.

#### Interview Answer
Nếu DOM có class mà Styles không hiện rule, tôi sẽ tìm class đó trong CSS build. Ở đây tên class chỉ được ghép lúc chạy. Tôi dùng map chứa class đầy đủ rồi thử lại trên bản production.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| HTML | Technical Skills | - | CV liệt kê HTML ở Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về semantic HTML, nhãn và quản lý focus. |
| CSS/SCSS | Technical Skills | - | CV liệt kê CSS/SCSS ở Technical Skills. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn về cascade, specificity, layer và Sass `@use`. |
| MUI | Experience | Smart Hub | Dùng AI coding agents để triển khai UI với MUI và Tailwind CSS, rồi review kết quả. | Có minh chứng dự án | Kể phạm vi review có trong CV. Trình bày cấu hình MUI 7 và chẩn đoán slot như tình huống giả định. |
| Tailwind CSS | Experience | Smart Hub | Dùng AI coding agents để triển khai UI với MUI và Tailwind CSS, rồi review kết quả. | Có minh chứng dự án | Gắn câu chuyện với phần UI đã làm, giải thích thứ tự layer và scanner bằng ví dụ minh họa. |

## english

### EN: When would you use a button instead of a link?

**VI:** Khi nào bạn dùng nút thay cho link?

**Answer:** I use a button for an action such as saving a form. I use a link when the user needs to go to another page or location.

**Answer VI:** Tôi dùng nút cho một hành động như lưu form. Tôi dùng link khi người dùng cần đi sang trang hoặc vị trí khác.

**Vocabulary:** location /loʊˈkeɪʃən/ vị trí, action /ˈækʃən/ hành động

**Grammar:** `Such as + V-ing` đưa ví dụ về một hành động.

### EN: How do you give a form field an accessible name?

**VI:** Bạn cấp tên truy cập cho một trường form bằng cách nào?

**Answer:** I use a visible label and connect it to the input. I check that the browser gives the field the same name that the user sees.

**Answer VI:** Tôi dùng nhãn nhìn thấy được và nối nhãn tới input. Tôi kiểm browser cấp cho trường đúng tên mà người dùng thấy.

**Vocabulary:** visible /ˈvɪzəbəl/ nhìn thấy được, field /fild/ trường

**Grammar:** `The same ... that ...` diễn tả hai nguồn có cùng một giá trị.

### EN: What should happen to focus when a modal closes?

**VI:** Focus nên đi đâu khi đóng modal?

**Answer:** Focus usually goes back to the control that opened the modal. If that control is gone, I move focus to the next useful control.

**Answer VI:** Focus thường trở về control đã mở modal. Nếu control đó đã biến mất, tôi chuyển focus tới control tiếp theo phù hợp với thao tác.

**Vocabulary:** modal /ˈmoʊdəl/ hộp thoại modal, control /kənˈtroʊl/ phần tử điều khiển

**Grammar:** `Usually` diễn tả một hành vi thông thường có ngoại lệ.

### EN: Can a class rule win against an ID rule in CSS?

**VI:** Rule dùng class có thể thắng rule dùng ID trong CSS không?

**Answer:** Yes. For normal author rules in the same context, a class rule in a higher priority layer wins before the browser compares specificity.

**Answer VI:** Có. Với các rule author normal cùng context, rule dùng class ở layer ưu tiên cao hơn thắng trước khi browser so độ đặc hiệu selector.

**Vocabulary:** layer /ˈleɪɚ/ lớp, compare /kəmˈpɛr/ so sánh

**Grammar:** `Before + mệnh đề` diễn tả thứ tự xử lý.

### EN: How would you debug a Tailwind class that has no effect?

**VI:** Bạn sẽ debug một class Tailwind chưa thấy hiệu lực thế nào?

**Answer:** I would check the element and look for the rule in the built CSS. If the rule is there, I would see which declaration wins and why.

**Answer VI:** Tôi sẽ kiểm phần tử và tìm rule trong CSS đã build. Nếu rule có mặt, tôi sẽ xem declaration nào thắng và lý do.

**Vocabulary:** effect /ɪˈfɛkt/ hiệu lực, declaration /ˌdɛkləˈreɪʃən/ khai báo

**Grammar:** `Which declaration wins` là câu hỏi gián tiếp nên giữ thứ tự chủ ngữ rồi động từ.

### EN: What can you check with a keyboard accessibility test?

**VI:** Bạn kiểm được gì bằng một lượt thử accessibility với bàn phím?

**Answer:** I can check the focus order and see where focus is. I also try the main actions, including opening and closing a dialog.

**Answer VI:** Tôi có thể kiểm thứ tự focus và thấy focus đang ở đâu. Tôi cũng thử các thao tác chính, gồm mở và đóng dialog.

**Vocabulary:** order /ˈɔrdɚ/ thứ tự, dialog /ˈdaɪəˌlɔɡ/ hộp thoại

**Grammar:** `Including + V-ing` bổ sung các ví dụ sau `the main actions`.

## quick-review

### Key concepts

- Ưu tiên phần tử native đúng chức năng. ARIA mô tả ngữ nghĩa và state. Browser hoặc ứng dụng cung cấp hành vi tương tác.
- WCAG 2.2 AA gồm cả A và AA. Ghi rõ tiêu chí đang kiểm khi bàn về bàn phím, focus, tương phản và kích thước vùng bấm.

### Mechanisms

- Kiểm role, accessible name, description, trạng thái và `document.activeElement`. Đóng modal phải có đích focus phù hợp với kết quả thao tác.
- Trong author rules thường cùng context, rule ngoài layer ưu tiên hơn rule trong layer. Sau khi đã xét layer mới so specificity. Với important, thứ tự các layer đảo chiều.

### Common mistakes

- Gắn role button vào `div` và bỏ sót activation bằng bàn phím. Dùng `aria-describedby` rồi kỳ vọng nó đặt tên cho control.
- Đổi thứ tự token trong `className`, thêm selector nặng hoặc thêm `!important` trước khi tìm rule thắng. Ghép tên utility lúc chạy rồi kỳ vọng CSS đã build có rule.

### Production solutions

- Kiểm luồng bằng bàn phím ở viewport có overlay và zoom. Dùng công cụ tự động bổ sung cho kiểm thủ công và kiểm với công nghệ hỗ trợ.
- Với MUI 7 và Tailwind 4, bật CSS layer và khai `mui` trước `utilities`. Dùng theme cho chính sách dùng chung, `className` ở root và slot API khi đích là phần tử bên trong.

### Interview keywords

- Native semantics, accessible name, focus restoration, WCAG 2.2 AA, `:focus-visible`, cascade layer, specificity, `@use`, `enableCssLayer`.

### Câu hỏi đào sâu

- Nếu sau khi đóng modal nút mở còn trong DOM nhưng đã disabled, bạn chọn đích focus thay thế nào trong flow đó?
- Nếu utility thắng ở trạng thái mặc định nhưng thua khi hover, selector, layer và property nào thật sự đổi khi con trỏ vào nút?
