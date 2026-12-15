# AI-assisted Development

Ôn Claude Code và Codex qua một thay đổi nhỏ có phạm vi, quyền và cách kiểm chứng rõ ràng. Chuyển hướng dẫn lặp lại thành Agent Skills, tức các gói hướng dẫn mà agent có thể nạp khi cần. Sau cùng ôn Multi-agent Workflows, cách chia việc giữa nhiều agent, qua ranh giới tệp, bàn giao kết quả và kiểm tra sau khi hợp nhất.

## Claude Code

### Là gì

Claude Code là coding agent do Anthropic phát triển. Coding agent là chương trình dùng mô hình để chọn hành động như đọc file, sửa code hoặc chạy lệnh trong phạm vi quyền của phiên. Ví dụ dùng Claude Code CLI 2.x.

Tài liệu chính thức: https://code.claude.com/docs/en/cli-reference

### Dùng để làm gì

Dùng cho công việc cần lần qua nhiều file, giải thích hành vi hoặc thực hiện thay đổi đi kèm tiêu chí kiểm tra. Với thao tác cơ học đã có lệnh xác định, dùng lệnh đó trực tiếp. Codex là lựa chọn agent khác. Chọn dựa trên bối cảnh có thể cấp, cơ chế quyền và cách nhóm kiểm chứng kết quả.

### Kiến thức cần học

- [ ] **Bối cảnh repo và `CLAUDE.md`.** Đặt quy ước dài hạn và lệnh kiểm tra chuẩn vào file hướng dẫn. Giữ mục tiêu và giới hạn chỉ áp dụng cho lần làm việc trong prompt của lần đó.
- [ ] **Đọc trước khi sửa.** Yêu cầu agent tìm điểm vào, nơi gọi và bài test hiện có trước khi đề xuất. Hành vi dễ hỏng thường nằm ở caller cũ hoặc dữ liệu tạo theo định dạng cũ.
- [ ] **Permission mode và sandbox.** Permission mode là cách kiểm tra quyền khi agent định dùng công cụ. Sandbox giới hạn khả năng của tiến trình thực thi theo cấu hình hệ thống. Chọn quyền nhỏ nhất phù hợp với việc đọc, lập kế hoạch hay sửa.
- [ ] **Context window và phiên.** Context window là lượng thông tin mô hình dùng tại một thời điểm. Trong phiên dài, tóm tắt có thể lược bớt lý do của một quyết định, nên lưu điều kiện chấp nhận và lệnh đã chạy trong đầu ra có thể kiểm tra.
- [ ] **Agent loop và kiểm chứng.** Agent lấy thông tin bằng công cụ, cập nhật giả thuyết rồi quyết định bước tiếp. Yêu cầu dẫn file và báo kết quả thực thi để người review có thể phân biệt bằng chứng với suy luận.

### Code ví dụ

Từ một repo thử có màn hình giỏ hàng, mở phiên lập kế hoạch sau khi đã đăng nhập CLI.

```bash
claude --permission-mode plan \
  "Lần theo cách tính tổng tiền giỏ hàng. Nêu file, hàm và test hiện có.
Chỉ đề xuất điểm nên sửa nếu quy tắc làm tròn thay đổi. Không chỉnh file."
```

**Giải thích code:**

- `--permission-mode plan` mở chế độ lập kế hoạch để đọc và phân tích trước khi sửa.
- Prompt yêu cầu ba bằng chứng cụ thể để kiểm tra đường đi từ UI đến quy tắc tính tiền.
- Nêu một thay đổi nghiệp vụ giả định để agent chỉ ra ảnh hưởng tới bên gọi và test, thay vì tạo bản vá ngay.

### Luồng chạy

```flow
Nạp bối cảnh :: Claude Code đọc yêu cầu, chỉ dẫn dự án và quyền của phiên.
Chọn công cụ :: Agent chọn hành động phù hợp với câu hỏi và kiểm tra quyền.
Quan sát :: Agent đọc kết quả công cụ và cập nhật giả thuyết.
Lặp hoặc kết thúc :: Agent tiếp tục khi thiếu bằng chứng và báo cáo khi đủ điều kiện.
```

Nếu một thao tác bị từ chối, xem hành động đó có cần cho mục tiêu hay có thể thu hẹp phạm vi. Kiểm tra bằng chứng còn thiếu trước khi chuyển từ phân tích sang sửa.

### Lỗi hay gặp

- Nhét hướng dẫn riêng của một việc vào `CLAUDE.md`. Giữ file này cho quy ước lâu dài và đưa yêu cầu một lần vào prompt.
- Duyệt kế hoạch chỉ vì trình bày rõ. Mở các file được dẫn, kiểm tra caller và xác nhận cách kiểm thử.
- Đánh đồng đề xuất lệnh với lệnh đã chạy. Yêu cầu log ngắn hoặc mã thoát của bước xác minh.
- Tiếp tục phiên dài khi mục tiêu đã đổi. Tạo phiên mới với phạm vi và tiêu chí rõ ràng khi bối cảnh trước đó gây nhiễu.

### Tự kiểm tra

1. Đặt quy ước build dài hạn ở đâu và giới hạn file cho một việc ở đâu?
   Gợi ý: Quy ước ở `CLAUDE.md`, giới hạn cho việc hiện tại ở prompt.
2. Vì sao hỏi điểm vào và caller trước khi sửa một hàm dùng chung?
   Gợi ý: Caller có thể dựa vào hành vi cũ mà hàm và test riêng không thể hiện.
3. Dựa vào đâu để chấp nhận báo cáo của agent?
   Gợi ý: Đối chiếu file hoặc diff và kết quả thực của các lệnh xác minh.

## Codex

### Là gì

Codex là coding agent do OpenAI phát triển, có giao diện dòng lệnh và các giao diện khác. Codex CLI có thể đọc repo, thực thi công cụ theo chính sách của phiên và tạo bản vá. Ví dụ dùng Codex CLI 0.x, đối chiếu lệnh với nhánh 0.177.x trong lịch sử phát hành. [Changelog chính thức của OpenAI](https://learn.chatgpt.com/docs/changelog)

Tài liệu chính thức: https://learn.chatgpt.com/docs/developer-commands?surface=cli

### Dùng để làm gì

Dùng cho việc cần sửa theo phạm vi, truy tìm ảnh hưởng hoặc thu thập bằng chứng từ repo. Dùng phiên tương tác khi cần trao đổi qua nhiều lượt và `codex exec` cho tác vụ không tương tác với đầu vào rõ. Với việc xác định hoàn toàn bằng script, chạy script trực tiếp. Claude Code là một lựa chọn khác cùng nhóm.

### Kiến thức cần học

- [ ] **Chỉ dẫn theo phạm vi thư mục.** `AGENTS.md` mô tả quy ước lâu dài, lệnh kiểm tra và cách làm việc. Bắt đầu phiên ở đúng thư mục và kiểm tra hướng dẫn gần khu vực đang làm.
- [ ] **Sandbox và approval.** Sandbox giới hạn quyền của lệnh, chẳng hạn chỉ đọc. Approval là chính sách có yêu cầu chấp thuận thêm hay không. Chọn theo tác động cần thiết cho tác vụ.
- [ ] **Chế độ tương tác và `exec`.** Phiên tương tác phù hợp khi cần kiểm tra kế hoạch rồi chỉnh yêu cầu. `exec` phù hợp cho đầu vào cố định và có thể xuất JSON Lines, tức mỗi dòng là một sự kiện JSON riêng.
- [ ] **Cô lập diff.** Worktree cho phép tách thay đổi của agent khỏi phiên đang sửa. Khi review, đối chiếu diff với phạm vi yêu cầu và phân biệt thay đổi mới với thay đổi đã có.
- [ ] **Xử lý kết quả trong tự động hóa.** Phân biệt tiến trình thoát thành công, tác vụ đạt tiêu chí và bước xác minh thực sự đã chạy. Hệ thống gọi agent nên kiểm tra từng điều kiện trước khi dùng kết quả.

### Code ví dụ

Chạy từ một repo thử có dữ liệu giả. Phiên sau chỉ cần đọc mã để lập danh sách điểm gọi hàm.

```bash
codex exec --sandbox read-only --json \
  "Tìm mọi điểm gọi formatCurrency. Liệt kê đường dẫn, caller
và nơi định nghĩa quy tắc làm tròn. Ghi rõ mục chưa xác minh. Không sửa file."
```

**Giải thích code:**

- `exec` chạy không tương tác. `--sandbox read-only` giới hạn các lệnh do mô hình tạo ở chế độ chỉ đọc.
- `--json` cho chương trình gọi nhận luồng sự kiện JSON Lines. Đọc từng dòng riêng khi cần xử lý tự động.
- Prompt chỉ rõ hàm cần lần theo và loại bằng chứng cần trả, đồng thời cho phép báo chỗ còn thiếu.

### Luồng chạy

```flow
Khởi tạo phiên :: Codex nạp cấu hình, chỉ dẫn dự án và yêu cầu.
Tìm bằng chứng :: Agent chọn công cụ đọc mã rồi đánh giá kết quả.
Kiểm tra phạm vi :: Chính sách phiên giới hạn hành động theo quyền đã cấp.
Trả kết quả :: Agent tổng hợp bằng chứng, phần chưa xác minh và trạng thái tác vụ.
```

Khi dùng `--json`, thu kết quả cuối cùng bên cạnh lỗi và mã thoát. Lượt chạy bị ngắt có thể đã phát sự kiện nhưng chưa có câu trả lời cuối.

### Lỗi hay gặp

- Mở quyền ghi cho tác vụ chỉ lập danh sách. Dùng phiên chỉ đọc và chỉ cấp thêm khi đầu ra đòi hỏi.
- Dùng số dòng cũ làm bằng chứng cho mã vừa đổi. Đối chiếu với commit hoặc diff đang review.
- Phân tích toàn bộ stdout như một JSON duy nhất khi dùng `--json`. Đọc theo từng dòng và kiểm tra sự kiện hoàn tất.
- Xem phần tóm tắt là bằng chứng đủ cho bản vá. Đọc diff, lệnh xác minh và kết quả của chúng.

### Tự kiểm tra

1. Khi nào nên dùng phiên tương tác thay cho `exec`?
   Gợi ý: Khi cần điều chỉnh yêu cầu, kiểm tra kế hoạch hoặc ra quyết định giữa chừng.
2. Bước tự động hóa nên làm gì nếu nhận vài sự kiện JSON nhưng chưa có kết quả cuối?
   Gợi ý: Kiểm tra mã thoát và đánh dấu lượt chạy chưa hoàn tất.
3. Vì sao worktree hữu ích khi review thay đổi của agent?
   Gợi ý: Nó tách thư mục và index khỏi việc đang làm, giúp quy diff về đúng lượt thực thi.

## Agent Skills

### Là gì

Agent Skills là định dạng mở để đóng gói hướng dẫn và tài nguyên cho quy trình lặp lại. Đặc tả do Anthropic khởi xướng và cộng đồng Agent Skills duy trì. Đặc tả không gắn major version cho định dạng này. Ví dụ dùng cấu trúc `SKILL.md` với hai trường bắt buộc `name` và `description`, có thể đặt trong thư mục skill của Codex CLI 0.x hoặc Claude Code 2.x.

Tài liệu chính thức: https://agentskills.io/specification

### Dùng để làm gì

Dùng khi nhiều tác vụ cần cùng một quy trình, chẳng hạn kiểm tra hợp đồng API theo các bước đã thống nhất. Với chỉ dẫn luôn áp dụng cho repo, dùng file hướng dẫn dự án. Với bước cần cưỡng chế kết quả xác định, dùng script hoặc kiểm tra CI. Một prompt thao tác một lần phù hợp khi chưa có quy trình lặp lại.

### Kiến thức cần học

- [ ] **Frontmatter và trigger.** Frontmatter là phần metadata YAML ở đầu file. `name` khớp thư mục skill, còn `description` nêu tình huống kích hoạt để agent chọn đúng.
- [ ] **Progressive disclosure.** Host có thể tải tên và mô tả trước, đọc thân hướng dẫn khi chọn skill, rồi mở file tham chiếu theo nhu cầu. Chia tài liệu theo câu hỏi cụ thể để tránh nạp bối cảnh không liên quan.
- [ ] **Quy trình và điều kiện dừng.** Mô tả đầu vào, các bước cần bằng chứng, đầu ra và trường hợp thiếu dữ liệu. Một chỉ dẫn rõ giúp agent báo thiếu hợp đồng gốc thay vì tự suy ra.
- [ ] **Tách chuẩn chung và phần riêng của host.** Giữ hai trường bắt buộc và thân Markdown theo đặc tả. Kiểm tra riêng đường dẫn discovery và tùy chọn mở rộng của mỗi host trước khi chia sẻ.
- [ ] **Đánh giá và quyền thực thi.** Thử yêu cầu khớp, gần giống nhưng lệch phạm vi, và thiếu đầu vào. Script đi kèm chịu quyền của host, nên đọc và kiểm tra hành vi script trước khi dùng.

### Code ví dụ

Trong repo thử, đoạn Bash sau tạo một skill cho Codex. Với Claude Code, cùng thư mục skill có thể đặt dưới `.claude/skills/` theo quy ước của host. Ví dụ chỉ chứa hướng dẫn review, không cần script tùy biến. [Cách Codex tải skill](https://learn.chatgpt.com/docs/build-skills) · [Skill trong Claude Code](https://code.claude.com/docs/en/skills)

```bash
mkdir -p .agents/skills/check-api-contract
cat > .agents/skills/check-api-contract/SKILL.md <<'EOF'
---
name: check-api-contract
description: Kiểm tra thay đổi endpoint khi review pull request sửa hợp đồng REST.
---

1. Đọc diff và tìm hợp đồng của phiên bản trước.
2. Đối chiếu method, đường dẫn, mã trạng thái và trường bắt buộc.
3. Ghi khác biệt theo endpoint, kèm đường dẫn và test đã có.
4. Nếu chưa thấy hợp đồng cũ, báo thiếu bằng chứng và nêu nơi đã tìm.
EOF
```

**Giải thích code:**

- Tên thư mục và `name` đều là `check-api-contract`. Mô tả gắn với pull request thay đổi hợp đồng REST.
- Here-document, tức khối văn bản giữa lệnh và `EOF`, ghi toàn bộ định nghĩa `SKILL.md` vào repo thử.
- Các bước đưa ra cách đối chiếu cụ thể và yêu cầu ghi phần thiếu bằng chứng.

### Luồng chạy

```flow
Khám phá :: Host tìm skill theo đường dẫn và đọc metadata.
Chọn skill :: Người dùng gọi trực tiếp hoặc host chọn theo mô tả.
Nạp hướng dẫn :: Host đọc SKILL.md và mở tài nguyên liên quan khi cần.
Thực hiện :: Agent áp dụng quy trình trong quyền hiện có và trả đầu ra yêu cầu.
```

Nếu skill không được chọn, kiểm tra nơi đặt, frontmatter và mô tả. Nếu dữ liệu gốc thiếu, áp dụng điều kiện dừng của quy trình.

### Lỗi hay gặp

- Đặt mô tả quá rộng như “review mọi thứ”. Ghi đầu vào và đối tượng công việc mà skill xử lý.
- Sao chép thuộc tính riêng của một host vào mọi môi trường. Giữ phần dùng chung theo đặc tả và ghi phụ thuộc host rõ ràng.
- Nạp toàn bộ bộ hướng dẫn vào `SKILL.md`. Giữ luồng chính ở file này và dẫn đến tài liệu khi cần.
- Chỉ thử yêu cầu khớp rõ ràng. Thử yêu cầu ngoài phạm vi và yêu cầu thiếu bằng chứng.

### Tự kiểm tra

1. Agent đọc gì để chọn skill trước khi thấy phần thân hướng dẫn?
   Gợi ý: Metadata, nhất là tên và mô tả.
2. Khi nào nên viết script hoặc kiểm tra CI thay vì chỉ thêm dòng hướng dẫn?
   Gợi ý: Khi điều kiện có thể kiểm tra xác định và cần luôn được thực thi.
3. Giữ một skill dùng được trên nhiều host bằng cách nào?
   Gợi ý: Giữ định dạng chuẩn, kiểm tra đường dẫn và quyền riêng của từng host.

## Multi-agent Workflows

### Là gì

Multi-agent Workflows là nhóm mẫu điều phối nhiều agent, không có nhà cung cấp hay major version chung. Anthropic mô tả các mẫu như parallelization, tức xử lý song song, và orchestrator–workers, tức một bộ điều phối chia việc cho các worker rồi hợp nhất kết quả. Ví dụ mô phỏng mẫu xử lý song song bằng JavaScript trên Node.js 24.x.

Tài liệu chính thức: https://www.anthropic.com/research/building-effective-agents

### Dùng để làm gì

Dùng khi các phần việc thật sự độc lập hoặc cần đánh giá cùng một đầu ra từ nhiều góc nhìn. Khi các bước sửa cùng file hoặc phải chờ quyết định về giao diện chung, dùng một agent tuần tự hoặc một workflow có thứ tự xác định. Với các kiểm tra hoàn toàn cơ học, script có thể chạy song song với ít chi phí hơn.

### Kiến thức cần học

- [ ] **Mẫu điều phối.** Parallelization phù hợp khi đã biết cách chia. Orchestrator–workers phù hợp khi bộ điều phối phải đọc đầu vào mới biết các phần việc. Evaluator–optimizer đặt một bước đánh giá sau mỗi lần tạo và dừng khi đạt tiêu chí hoặc hết lượt.
- [ ] **Handoff và ranh giới sở hữu.** Handoff là gói bàn giao mục tiêu, phạm vi, đầu ra và bằng chứng. Khi nhiều worker sửa mã, mỗi worker cần vùng ghi riêng hoặc worktree riêng để giữ nguồn gốc từng diff.
- [ ] **Hợp nhất theo bằng chứng.** Chuẩn hóa báo cáo thành vị trí, nhận định, bằng chứng và mức độ chắc chắn. Đối chiếu các báo cáo với cùng phiên bản dữ liệu trước khi tổng hợp hoặc giải quyết mâu thuẫn.
- [ ] **Retry có giới hạn và trạng thái dở.** Lưu trạng thái riêng của mỗi việc để chạy lại phần thất bại. Nếu có tác động ghi, ưu tiên thao tác idempotent, tức lặp lại cùng đầu vào vẫn cho cùng trạng thái mong muốn.
- [ ] **Đo chi phí điều phối.** So với cách dùng một agent về thời gian chờ, lượng context và số lỗi bị bỏ sót. Chỉ duy trì nhiều worker khi cải thiện kết quả thực tế sau khi tính công hợp nhất.

### Code ví dụ

Lưu thành `review.mjs` và chạy `node review.mjs`. Hai hàm bên dưới mô phỏng worker chỉ đọc, với một báo cáo thành công và một nguồn dữ liệu chưa sẵn sàng.

```js
const jobs = [
  {
    name: "ui",
    run: async () => ({ file: "src/form.tsx", note: "Kiểm tra nhãn nút lưu." }),
  },
  {
    name: "docs",
    run: async () => { throw new Error("Thiếu bản tài liệu đầu vào"); },
  },
];

const results = await Promise.allSettled(jobs.map((job) => job.run()));
for (const [index, result] of results.entries()) {
  const worker = jobs[index].name;
  if (result.status === "fulfilled") {
    console.log({ worker, report: result.value });
  } else {
    console.error({ worker, error: String(result.reason) });
    process.exitCode = 1;
  }
}
```

**Giải thích code:**

- Mỗi job có tên và phạm vi riêng. Hai kết quả giả dùng để minh họa quy trình mà không cần gọi mô hình.
- `Promise.allSettled()` giữ kết quả của nhiệm vụ thành công ngay cả khi nhiệm vụ khác thất bại.
- Lỗi giữ tên worker để điều phối viên biết phần nào cần chạy lại. Mã thoát thể hiện báo cáo chung còn thiếu.

### Luồng chạy

```flow
Chia việc :: Bộ điều phối xác định phần độc lập và đầu ra của từng worker.
Giao bối cảnh :: Mỗi worker nhận đúng tài liệu, phạm vi và tiêu chí cần thiết.
Thu báo cáo :: Hệ thống lưu bằng chứng và trạng thái riêng của mỗi tác vụ.
Đối chiếu :: Bộ điều phối kiểm tra mâu thuẫn, phần thiếu và ranh giới thay đổi.
Chốt kết quả :: Người chịu trách nhiệm xác nhận đầu ra hoặc giao lại phần còn thiếu.
```

Nếu một worker lỗi, giữ kết quả của worker khác và hẹn chạy lại đúng phần thiếu khi có dữ liệu. Nếu hai báo cáo mâu thuẫn, dùng bằng chứng từ cùng phiên bản nguồn để phân xử.

### Lỗi hay gặp

- Chia hai nhiệm vụ ghi cùng file rồi ghép máy móc. Phân vùng quyền ghi hoặc làm tuần tự.
- Nhận báo cáo không có commit hoặc nguồn. Gắn phiên bản dữ liệu và yêu cầu bằng chứng có thể mở lại.
- Chạy lại toàn bộ vì một worker lỗi. Lưu trạng thái riêng và retry đúng công việc thất bại.
- Xem số phiếu đồng ý là kết luận. Đối chiếu từng nhận định với dữ liệu và tiêu chí chấp nhận.

### Tự kiểm tra

1. Một agent đổi kiểu dữ liệu, agent khác đổi caller phụ thuộc kiểu đó. Có nên chạy độc lập ngay?
   Gợi ý: Chốt hợp đồng chung trước hoặc làm theo thứ tự phụ thuộc.
2. Giữ gì khi một worker thất bại sau khi các worker khác đã xong?
   Gợi ý: Giữ báo cáo, bằng chứng và trạng thái riêng của từng worker để chỉ chạy lại phần thiếu.
3. Khi nào nên chọn một quy trình kiểm tra thông thường?
   Gợi ý: Khi các bước đều xác định được và có thể chạy bằng script.
