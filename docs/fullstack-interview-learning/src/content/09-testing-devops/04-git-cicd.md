Khi hai nhánh cùng tiến, merge và rebase tạo lịch sử khác nhau thế nào? Bài này nối quyết định đó với câu hỏi CI đã kiểm commit nào và hệ thống đang chạy artifact nào. CV ghi công việc review và merge pull request, còn CI/CD xuất hiện trong Technical Skills. Hai dữ kiện đó đủ để trình bày kinh nghiệm review và trả lời câu hỏi pipeline bằng thiết kế minh họa.

## objectives

- Đọc được nhánh, `HEAD`, commit cha và merge base từ một đồ thị commit.
- Dự đoán được fast-forward, merge commit và việc tạo commit mới khi rebase một nhánh đã phân kỳ.
- Chọn được cách cập nhật nhánh đang chia sẻ và xử lý conflict dựa vào ý định của cả hai phía.
- Phân biệt CI, continuous delivery và continuous deployment qua các cổng kiểm tra cụ thể.
- Lần được từ commit đã kiểm đến artifact đã build, promote và xác minh sau khi triển khai.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| commit | /kəˈmɪt/ | bản ghi phiên bản | Tham chiếu snapshot và các commit cha cùng metadata |
| branch | /bræntʃ/ | nhánh | Ref có thể di chuyển, thường trỏ tới tip của một dòng phát triển |
| merge base | /mɝdʒ beɪs/ | tổ tiên chung phù hợp | Đầu vào để Git so thay đổi của hai nhánh khi hợp nhất |
| fast-forward | /ˌfæst ˈfɔrwɚd/ | tiến ref thẳng | Dời tip đến hậu duệ khi không cần commit hợp nhất |
| rebase | /ˌriˈbeɪs/ | đặt lại nền nhánh | Áp lại các commit được chọn lên một nền mới |
| conflict | /ˈkɑnflɪkt/ | xung đột | Trường hợp Git cần người quyết định cách ghép thay đổi |
| continuous integration | /kənˈtɪnjuəs ˌɪntəˈɡreɪʃən/ | tích hợp liên tục | Tích hợp thay đổi thường xuyên và tự động kiểm phiên bản tích hợp |
| artifact | /ˈɑrtəˌfækt/ | đầu ra đóng gói | File hoặc image được build, lưu và đưa qua các môi trường |
| deployment | /dɪˈplɔɪmənt/ | triển khai | Đưa một phiên bản định danh được vào môi trường chạy |
| rollback | /ˈroʊlˌbæk/ | quay lại phiên bản | Khôi phục phiên bản vận hành trước nếu tương thích trạng thái hiện tại |

## fundamentals

### WHAT: Git theo dõi đồ thị, pipeline theo dõi bản phát hành

Commit Git trỏ đến một tree snapshot và có thể trỏ đến commit cha. Một branch là ref tới tip. `HEAD` thường trỏ tới branch đang checkout, và ở trạng thái detached có thể trỏ trực tiếp tới commit. Sau `git fetch`, remote-tracking ref như `origin/main` phản ánh trạng thái đã fetch. Nhánh local `main` có thể vẫn đứng ở commit khác. Ba tên nhìn giống nhau nhưng dẫn tới ba lựa chọn khác nhau khi debug.

Merge tích hợp hai lịch sử. Nếu tip hiện tại là tổ tiên của tip đưa vào và chính sách cho phép fast-forward, Git chỉ tiến ref. Với lịch sử phân kỳ, một merge thành công thông thường tạo commit có hai cha. Rebase một nhánh phân kỳ áp lại từng commit được chọn lên nền mới. Commit được áp lại có parent khác và thường có ID mới. Một số commit có thể được bỏ qua vì patch tương đương đã có ở upstream hoặc trở thành rỗng theo các tùy chọn. [Git, git-merge](https://git-scm.com/docs/git-merge), [Git, git-rebase](https://git-scm.com/docs/git-rebase)

### WHY: Một dấu xanh cần gắn với đúng phiên bản

Khi test chỉ chạy trên tip của feature, base có thể đã tiến sau lần kiểm. Hai thay đổi có thể ghép được về text mà sai hành vi sau khi tích hợp. Kiểm candidate sẽ lên nhánh đích hoặc kiểm lại commit cuối trên nhánh đích, tùy mô hình tích hợp. Khi phát hành, build một artifact định danh được rồi chạy kiểm thử và promote đúng artifact đó. Nếu job production build lại từ tên branch hoặc kéo tag di động, kết quả trong staging có thể thuộc image khác.

### HOW: Chọn cách nhập nhánh và đường thăng phiên bản

Với feature ngắn, branch từ trunk, cập nhật thường xuyên và mở PR nhỏ. Rebase nhánh cá nhân nếu muốn review theo chuỗi patch sạch. Khi nhiều người đã dựa vào nhánh, đưa cập nhật vào bằng merge để các commit họ đang giữ vẫn là tổ tiên. Một nhánh release dài hạn phù hợp khi bảo trì phiên bản riêng, nhưng cần quy định backport và nơi sửa gốc. Với squash merge, thay đổi thành một commit trên nhánh đích. Trên CLI, `git merge --squash feature` chuẩn bị nội dung và cần thêm `git commit`. Dọn feature sau merge hoặc tạo feature mới nếu công việc tiếp tục để không kỳ vọng commit gốc xuất hiện trên trunk.

CI tích hợp thường xuyên và chạy kiểm tự động cho source đã xác định. Continuous delivery giữ bản đã kiểm ở trạng thái có thể phát hành, với release production có thể qua phê duyệt. Continuous deployment tự triển khai mỗi thay đổi đạt cổng đã định. Một pipeline có thể chạy format, lint, typecheck, test rồi build hoặc chạy một số bước song song. Điều kiện quan trọng là phiên bản được kiểm truy ra đúng nguồn, kết quả lỗi chặn đường đi tiếp, và job deploy dùng đúng artifact đã qua kiểm. Chi tiết quality gate phân tích tĩnh xem bài 9.5.

### Khi nào dùng, khi nào không

- Dùng nhánh ngắn khi ưu tiên tích hợp sớm. Tách release chưa hoàn tất khỏi người dùng bằng cơ chế phát hành phù hợp nếu tính năng kéo dài nhiều PR.
- Merge cập nhật vào nhánh chia sẻ. Nếu team bắt buộc rewrite một nhánh đã publish, cần điều phối những người dựa trên lịch sử và biết chính xác tip remote đang thay.
- Promote artifact khi các môi trường chạy cùng bản build. Nếu cấu hình phải đóng vào build, lưu và kiểm artifact riêng cho từng cấu hình để biết chính xác thứ sẽ được deploy.

### Hiểu lầm thường gặp

- Conflict sạch về text vẫn có thể sai nghiệp vụ. Test trên snapshot đã ghép mới lộ lỗi hợp đồng giữa hai phần.
- `--force-with-lease` kiểm tip remote theo điều kiện kỳ vọng. Nó không kiểm xem có người đang phát triển dựa trên các commit cũ hay không.
- Revert trên Git tạo commit đảo thay đổi. Rollback môi trường chạy là thao tác phát hành và còn chịu ràng buộc về dữ liệu, cấu hình và schema.

## internals

Giả sử `A` là tổ tiên chung, `B` là tip trunk và `C` là tip feature. Merge để tích hợp `C` vào `B`, hoặc rebase `C` lên `B`, đều có thể tạo cùng tree cuối ở ví dụ đơn giản. Đồ thị và bước xử lý conflict khác nhau.

| Bước | Merge vào trunk | Rebase feature lên trunk |
|---|---|---|
| 1. Chọn nền | Git tìm merge base phù hợp giữa hai tip, ở đây là `A` | Git xác định tập commit cần áp lại và nền mới, ở đây là `B` |
| 2. Ghép thay đổi | Git so hai phía theo gốc chung, thử kết hợp thành snapshot | Git áp thay đổi của `C` lên `B`; nhiều commit được áp theo lượt |
| 3. Khi xung đột | Đọc trạng thái index, sửa snapshot, stage rồi hoàn tất merge | Sửa theo ý định của patch đang áp, stage rồi `git rebase --continue` |
| 4. Cập nhật ref | Với hai tip phân kỳ, trunk trỏ merge commit có hai cha | Feature trỏ `C'` nếu patch được áp lại, trunk vẫn ở `B` |
| 5. Xác nhận | Test snapshot đã hợp nhất rồi quản lý push theo chính sách nhánh | So patch trước và sau bằng `range-diff`, rồi test trên nền mới |

Khi conflict nội dung thông thường, index có thể giữ stage 1 cho base, stage 2 cho phía ours và stage 3 cho phía theirs. Các kiểu xung đột xóa/thêm có thể thiếu một số stage. Xem `git ls-files -u` và `git show :1:đường-dẫn` nếu stage tồn tại. Trong merge, ours là phía đang checkout. Với rebase dùng merge backend, ours là lịch sử đang dựng bắt đầu từ upstream, theirs là thay đổi của commit feature đang được áp lại. Đọc `git status` và commit đang áp trước khi chọn. Dùng `git merge --abort` hay `git rebase --abort` theo thao tác hiện tại để hủy và quay về điểm bắt đầu. Nếu bắt đầu merge khi working tree còn thay đổi chưa commit, `git merge --abort` có thể không khôi phục được các thay đổi đó. [Git, Conflict Resolution](https://git-scm.com/docs/git-merge#_how_to_resolve_conflicts), [Git, git-range-diff](https://git-scm.com/docs/git-range-diff)

Khi pipeline chạy, commit input là một giá trị có thể ghi lại. Build sinh artifact và pipeline lưu định danh artifact, ví dụ digest image. Job deploy lấy chính định danh đã kiểm và sau đó chạy smoke test trên phiên bản đang phục vụ. Với nhiều lượt phát hành cùng vào một môi trường, serialize deploy hoặc chặn bản cũ ghi đè bản mới, tùy chính sách release. Digest định danh nội dung image hoặc manifest tương ứng, trong khi tag có thể trỏ sang nội dung khác. [Docker, Image digests](https://docs.docker.com/dhi/explore/security-concepts/digests/)

### Mô hình đơn giản hóa và implementation thực tế

Đồ thị `A → B` và `A → C` có một merge base. Trong lịch sử criss-cross có thể có nhiều merge base tốt, và Git dùng merge strategy thích hợp để ghép. Rebase ở ví dụ tạo một dòng commit thường. Rebase có thể giữ bố cục merge bằng tùy chọn phù hợp và vẫn tạo lại các commit liên quan. Sơ đồ pipeline dưới đây diễn tả các điều kiện chuyển trạng thái. Tên job, cách khóa môi trường và quy tắc promote tùy hệ thống chạy. [Git, git-merge-base](https://git-scm.com/docs/git-merge-base), [Git, Rebasing Merges](https://git-scm.com/docs/git-rebase#_rebasing_merges)

## workflow

```flow
title: Từ pull request đến artifact đang chạy
Chọn candidate | Ghi commit hoặc kết quả tích hợp Git cần kiểm.
Chạy kiểm tra | Test và kiểm chất lượng trên candidate đã xác định.
Đóng gói artifact | Build từ candidate và ghi định danh artifact.
Kiểm trên staging | Deploy chính artifact đó rồi chạy smoke test.
Promote production | Chuyển cùng artifact và ghi commit, digest, kết quả kiểm.
```

Đọc từ trên xuống khi phát hành. Khi có sự cố, đi ngược từ phiên bản đang chạy đến digest và commit đã kiểm. Một commit feature đã pass hôm qua có thể ghép vào một base khác hôm nay. Một job staging đã xanh có thể dùng digest khác job production nếu cả hai lấy một tag di động. Hãy so chính xác cặp commit và artifact trước khi tìm lỗi ứng dụng.

## code

### Ví dụ 1: Tạo hai đồ thị từ cùng điểm rẽ nhánh

Chạy block trong Bash với Git 2.28 trở lên. Block tự tạo repo lab và đặt tác giả cục bộ chỉ cho repo đó.

```bash
set -e
lab=$(mktemp -d)
cd "$lab"
git init -q -b main
git config user.name "Interview Lab"
git config user.email "lab@example.invalid"
git -c commit.gpgsign=false commit --allow-empty -qm base
git branch feature
printf '%s\n' trunk > trunk.txt
git add trunk.txt
git -c commit.gpgsign=false commit -qm trunk
git switch -q feature
printf '%s\n' feature > feature.txt
git add feature.txt
git -c commit.gpgsign=false commit -qm feature
git branch rebased
git switch -q main
git -c commit.gpgsign=false merge -q --no-ff --no-edit feature
git switch -q rebased
git -c rebase.updateRefs=false rebase --no-gpg-sign main^1
git log --all --oneline --graph --decorate
git diff --exit-code main rebased
```

Trunk và feature thay hai file khác nhau. `main` đi tới merge commit có hai cha. `rebased` áp patch feature lên `main^1`, tức tip trunk ngay trước merge. Kết quả mong đợi là đồ thị có commit feature gốc và bản replay, còn diff cuối rỗng vì hai tree có cùng nội dung. Hash sẽ tùy lần chạy.

**Lỗi thường gặp** So tree giống nhau rồi kết luận ancestor và ID commit cũng giống nhau.

**Ứng dụng production** Dùng log graph để kiểm có ai đang dựa trên commit cũ trước khi đổi lịch sử của một nhánh.

### Ví dụ 2: Đọc cả ba phía của conflict

Chạy phần đầu ở một repo lab sạch đã có nhánh `main`, có cấu hình tác giả cục bộ và có thể commit. Hai nhánh sửa cùng giá trị `timeoutMs`. Quyết định minh họa là policy cuối phải giữ `3500` đã được xác nhận sau khi xem cả hai yêu cầu.

```bash
printf 'timeoutMs=1000\n' > app.conf
git add app.conf
git commit -qm base-timeout
git switch -qc feature-timeout
printf 'timeoutMs=3500\n' > app.conf
git commit -qam feature-timeout
git switch -q main
printf 'timeoutMs=2000\n' > app.conf
git commit -qam trunk-timeout
git merge --no-edit feature-timeout
```

Lệnh merge dự kiến báo conflict và trả khác 0. Tiếp tục ở chính repo đó.

```bash
git status --short
git show :1:app.conf
git show :2:app.conf
git show :3:app.conf
printf 'timeoutMs=3500\n' > app.conf
git add app.conf
git diff --cached --check
git commit --no-edit
```

Ba lần `git show` lần lượt in `timeoutMs=1000`, `timeoutMs=2000` và `timeoutMs=3500`. Sau khi chọn giá trị theo hợp đồng, stage snapshot đã sửa, kiểm lỗi whitespace và dấu conflict còn sót bằng `git diff --cached --check` rồi tạo merge commit. Ở app thật, chạy thêm test với timeout và các giá trị biên đã thống nhất.

**Lỗi thường gặp** Chọn phía theirs cho cả file khi chỉ có một hunk xung đột.

**Ứng dụng production** Giữ phạm vi giải conflict nhỏ, so diff quanh hunk và test playbook của phần bị ảnh hưởng.

### Ví dụ 3: Tách tag di động khỏi artifact đã được duyệt

Mô hình dùng ID ngắn giả định. Staging ghi lại định danh nó đã kiểm, sau đó một build khác cập nhật tag dùng chung.

```js run
const tags = new Map([["candidate", "artifact-a"]]);
const checked = tags.get("candidate");
console.log("staging checked:", checked);
tags.set("candidate", "artifact-b");
console.log("deploy by tag:", tags.get("candidate"));
console.log("promote checked:", checked);
```
```output
staging checked: artifact-a
deploy by tag: artifact-b
promote checked: artifact-a
```

Map chỉ mô phỏng lookup tag. Sau lần cập nhật, đọc `candidate` trả ID khác. Giữ định danh cũ cho bước promote giữ liên hệ với bản staging đã kiểm. Với registry thật, cần đồng thời bảo đảm artifact còn tồn tại và môi trường phù hợp platform đã kiểm.

**Lỗi thường gặp** Gắn nhãn `candidate` cho mọi build rồi dùng nhãn đó để duyệt production.

**Ứng dụng production** Ghi digest và commit vào kết quả build, rồi ghi đúng chúng trong bản ghi deployment và smoke test.

## comparison

| Cách tích hợp | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Merge commit | Giữ quan hệ cha và lịch sử feature | Đồ thị dày nếu merge thường xuyên | Nhánh dùng chung, cần thấy mốc tích hợp |
| Rebase rồi fast-forward | Lịch sử tuyến tính, thay đổi đọc như một chuỗi patch | Commit replay có ID mới, conflict có thể xuất hiện nhiều lượt | Feature cá nhân chưa có người dựa vào |
| Squash merge | Một commit cho thay đổi logic của PR | Commit gốc không thành tổ tiên của trunk | PR nhỏ, commit thử nghiệm nhiều, feature kết thúc sau khi merge |

| Cách tổ chức nhánh | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Feature ngắn về trunk | Tích hợp sớm, giảm thời gian lệch base | Cần chia nhỏ thay đổi và kiểm tương thích thường xuyên | Sản phẩm phát hành liên tục |
| Release branch riêng | Cô lập thời gian ổn định bản phát hành và backport | Phải đồng bộ bản vá giữa các dòng | Cùng lúc bảo trì nhiều phiên bản |
| Feature dài hạn | Có khoảng riêng cho các thay đổi chưa tích hợp được | Drift lớn, khó xác nhận hợp đồng giữa các nhánh | Nâng cấp lớn cần phối hợp, chia được thành các điểm tích hợp thì ưu tiên chia |

## questions

### Q: Git merge và rebase khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P2 | skills: git | project: -

**Ngắn:** Merge tích hợp hai lịch sử. Nếu đã phân kỳ, nó thường tạo commit có hai cha. Rebase áp lại commit của feature lên base mới, nên các commit được áp lại có ID mới. Với nhánh đã chia sẻ, tôi thường merge.

**Sâu:** Cả hai có thể cho cùng tree nhưng ancestry và commit ID khác. Merge có thể fast-forward nếu tip hiện tại là tổ tiên. Bẫy follow-up: rebase có thể gặp conflict ở từng commit được replay, nên một file có thể cần xử lý nhiều lần.

### Q: Fast-forward merge là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: git | project: -

**Ngắn:** Khi tip nhánh hiện tại là tổ tiên của tip nhánh được đưa vào, Git có thể đưa ref hiện tại tiến thẳng tới tip kia. Với fast-forward, không cần tạo commit merge mới. Nếu hai nhánh phân kỳ thì `--ff-only` sẽ dừng.

**Sâu:** Kiểm quan hệ tổ tiên bằng `git merge-base --is-ancestor A B`. Có thể dùng `--no-ff` để yêu cầu merge commit khi muốn giữ mốc tích hợp trong lịch sử. Bẫy follow-up: một đồ thị có sẵn merge commit vẫn có thể fast-forward nếu thỏa quan hệ tổ tiên.

### Q: Bạn xử lý merge conflict thế nào?
> type: practical | difficulty: middle | priority: P2 | skills: git | project: -

**Ngắn:** Tôi xem `git status`, đọc mục đích hai thay đổi rồi kiểm nội dung từ base và hai phía. Tôi sửa hunk theo hợp đồng đã thống nhất, stage file và chạy test phần bị ảnh hưởng trước khi hoàn tất merge.

**Sâu:** Với conflict đơn giản, xem các stage bằng `git show :1:path`, `:2:path`, `:3:path`. Đọc thêm diff sau khi sửa để bắt phần vô tình mất. Bẫy follow-up: ours/theirs trong rebase dùng merge backend có góc nhìn khác merge thường. Xác định operation hiện tại trước khi chọn phía.

### Q: CI/CD là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: cicd | project: -

**Ngắn:** CI giúp tích hợp thay đổi thường xuyên và tự động test bản tích hợp. Continuous delivery giữ bản đó sẵn sàng phát hành, có thể qua một bước duyệt. Continuous deployment tự đưa bản đạt điều kiện lên production.

**Sâu:** Ghi nguồn build, kết quả kiểm, artifact và nơi deploy để lần ngược được. Với production có phê duyệt, cùng artifact vẫn có thể đi qua staging và production mà không build lại. Bẫy follow-up: lịch chạy build hàng đêm là tự động hóa, còn tần suất tích hợp và phản hồi trên từng thay đổi mới quyết định cách nhóm thực hành CI.

### Q: Khi nào dùng nhánh release riêng?
> type: practical | difficulty: middle | priority: P2 | skills: git | project: -

**Ngắn:** Tôi dùng khi cần bảo trì một phiên bản riêng trong lúc trunk tiếp tục thay đổi. Nhóm phải thống nhất bản vá đi từ đâu sang đâu và chạy bộ kiểm cho từng bản. Nếu chỉ có một dòng release, nhánh ngắn thường dễ đồng bộ hơn.

**Sâu:** Có thể sửa trên trunk rồi cherry-pick bản vá về release branch, hoặc theo chiều ngược nếu yêu cầu khẩn cấp đã định sẵn. Document commit nguồn và kiểm lại trên base release khác. Bẫy follow-up: cherry-pick có thể tạo commit ID khác dù thay đổi tương đương, nên dùng ancestry đơn thuần để nhận diện backport có thể sai.

### Q: force-with-lease bảo vệ được điều gì?
> type: mechanism | difficulty: middle | priority: P2 | skills: git | project: -

**Ngắn:** Nó cho phép cập nhật cưỡng bức nếu tip remote còn đúng giá trị kỳ vọng. Nếu ai đó vừa push sang một tip khác, push bị từ chối. Với nhánh chung, tôi vẫn ưu tiên merge để người đang dựa trên commit cũ làm tiếp.

**Sâu:** Dạng không chỉ rõ expected OID có thể dùng remote-tracking ref. Fetch tự động có thể làm ref này tiến mà người push chưa review commit mới. Khi rewrite đã được phối hợp, chỉ định `--force-with-lease=refs/heads/<nhánh>:<oid-đã-kiểm>` cho điều kiện cụ thể. Bẫy follow-up: lease không biết có người đã tạo nhánh local từ tip cũ. [Git, git-push](https://git-scm.com/docs/git-push)

### Q: PR xanh nhưng ghép vào main lại đỏ, vì sao?
> type: production | difficulty: middle | priority: P2 | skills: git, cicd | project: -

**Ngắn:** Tôi kiểm CI đã chạy trên tip feature hay trên kết quả ghép với main lúc đó. Nếu main tiến tiếp, hai thay đổi có thể va vào nhau về nghiệp vụ dù Git không báo conflict. Tôi chạy kiểm trên commit sẽ tích hợp hoặc commit cuối.

**Sâu:** Một pipeline có thể kiểm temporary merge candidate, hoặc dùng hàng đợi ghép theo thứ tự và chạy lại khi base đổi. Bẫy follow-up: ngay cả candidate đã kiểm cũng cần liên hệ được với merge thực tế hoặc được kiểm lại sau merge nếu chính sách tạo commit khác.

### Q: Tại sao promote theo digest sau khi staging pass?
> type: mechanism | difficulty: middle | priority: P2 | skills: cicd | project: -

**Ngắn:** Digest giúp tôi lấy đúng image mà staging đã kiểm. Nếu deploy theo tag dùng chung, một build khác có thể đổi tag trước lúc production kéo image. Tôi lưu digest cùng kết quả build và dùng chính digest ấy ở bước promote.

**Sâu:** Cùng artifact cần cấu hình và môi trường tương thích. Với image đa nền tảng, kiểm platform production và manifest được runtime chọn. Bẫy follow-up: pin digest cho biết bytes nào đã được chọn, còn việc runtime có dùng đúng cấu hình và schema cần xác minh riêng.

### Q: Pipeline chạy test đỏ nhưng job báo xanh, bạn kiểm gì?
> type: production | difficulty: middle | priority: P2 | skills: cicd | project: -

**Ngắn:** Tôi đọc exit code runner nhận, rồi kiểm script có pipe qua tee hoặc cấu hình cho phép lỗi không. Nếu bài test fail mà shell vẫn trả 0, cổng deploy sẽ hiểu nhầm. Tôi thử một failure có kiểm soát và xem deploy bị chặn chưa.

**Sâu:** Với Bash, pipeline mặc định trả status của lệnh cuối. Khi bật `set -o pipefail`, pipeline trả status của lệnh thất bại ngoài cùng bên phải, hoặc 0 nếu mọi lệnh thành công. Bẫy follow-up: hãy xác nhận executor thật vì shell khác có thể có cú pháp và ngữ nghĩa khác. Cờ ignore failure của job cũng có thể làm đường deploy tiếp tục.

### Q: Khi nào rollback artifact khó hơn revert commit?
> type: follow-up | difficulty: middle | priority: P2 | skills: git, cicd | project: -

**Ngắn:** Khi bản mới đã thay schema hay ghi dữ liệu mà bản cũ đọc không được, kéo image cũ có thể làm hệ thống tệ hơn. Tôi kiểm tương thích dữ liệu trước. Nếu phù hợp, deploy lại digest cũ rồi xác minh; còn Git revert là bước cập nhật source riêng.

**Sâu:** Tách quyết định chuyển runtime và sửa source. Revert merge cần xác định parent mainline đúng bằng `-m`, và remerge về sau chịu ảnh hưởng vì lịch sử gốc vẫn có quan hệ tổ tiên. Bẫy follow-up: một rollback thành công ở HTTP healthcheck vẫn có thể lỗi khi thực hiện thao tác chạm schema đã đổi. [Git, git-revert](https://git-scm.com/docs/git-revert)

## cases

### Case: Đồng đội mất điểm nối ổn định sau rebase nhánh chung
> group: process | tech: git | priority: P2 | project: -

#### Scenario
Case minh họa: Hai người cùng dựa vào tip `C` của nhánh `shared-feature`. Trunk đã tiến đến `B`.

#### Symptom
Sau khi tip chung được rebase và thay bằng `C'`, commit `C` không còn là tổ tiên của tip mới. Nhánh local của người kia đã có commit con của `C`.

#### Root Cause
Rebase đổi quan hệ cha và ID commit được replay. Nhánh local của người kia vẫn bám vào commit cũ.

#### Reproduction
Dùng repo lab từ ví dụ 1. Cả hai bản checkout commit `feature` ở detached HEAD để thử mà không dời nhánh. `main^1` là trunk trước merge. Bản trước in `not ancestor`, bản sau in `ancestor`. Chỉ cần thử local, không push.

#### Debugging
Dùng `git log --all --graph --oneline` để tìm cả hai dòng. Kiểm ancestry của tip cũ thay vì chỉ so nội dung.

#### Tools
`git merge-base --is-ancestor`, log graph và ref lưu tip cũ.

#### Solution
Khi cả hai còn dựa vào lịch sử cũ, merge trunk mới vào nhánh chung để giữ commit cũ là tổ tiên.

#### Code Before
```bash
git switch --detach feature
old=$(git rev-parse HEAD)
git -c rebase.updateRefs=false rebase --no-gpg-sign main^1
if git merge-base --is-ancestor "$old" HEAD; then
  echo "ancestor"
else
  echo "not ancestor"
fi
```

#### Code After
```bash
git switch --detach feature
old=$(git rev-parse HEAD)
git -c commit.gpgsign=false merge --no-edit main^1
if git merge-base --is-ancestor "$old" HEAD; then
  echo "ancestor"
else
  echo "not ancestor"
fi
```

#### Trade-off
Merge để lại một commit tích hợp trong đồ thị và giữ được điểm nối của đồng đội. Rebase tiện cho nhánh cá nhân khi cần lịch sử tuyến tính.

#### Prevention
Xác định nhánh nào có người cộng tác trước khi rewrite và áp quy tắc không force-push lên nhánh đó.

#### Interview Answer
Tôi sẽ kiểm ai đã dựa vào tip cũ. Ở đây có người đang phát triển từ C, nên tôi merge trunk vào nhánh chung để họ tiếp tục từ lịch sử hiện tại.

### Case: Chọn một phía của conflict làm mất điều kiện khóa tài khoản
> group: process | tech: git | priority: P2 | project: -

#### Scenario
Case minh họa: Từ điều kiện gốc chỉ kiểm tier, phía trunk thêm cấm tài khoản bị khóa. Feature chấp nhận thêm tier partner. Cả hai sửa cùng biểu thức.

#### Symptom
Sau khi giải conflict bằng cách lấy điều kiện trên feature, tài khoản partner đã khóa vẫn dùng được quyền truy cập.

#### Root Cause
Người giải chỉ giữ logic mở rộng tier và bỏ điều kiện khóa đã thêm từ trunk.

#### Reproduction
Trong một repo lab, tạo chung file có `user.tier === "pro"`. Trunk đổi thành `!user.locked && user.tier === "pro"`, feature đổi thành `user.tier === "pro" || user.tier === "partner"` trên cùng dòng. Merge hai tip rồi so hai cách giải bên dưới bằng Node. Thứ tự output là partner mở khóa và partner bị khóa.

#### Debugging
Đọc yêu cầu của hai commit và xem `git diff` ở hunk. Kiểm thêm dữ liệu bị khóa để nhìn thấy nhánh logic đã biến mất.

#### Tools
`git show`, `git ls-files -u` và test hành vi với fixture.

#### Solution
Giữ điều kiện mới từ trunk và mở rộng nhóm tier với ngoặc rõ ràng.

#### Code Before
```js run
function canUseFeature(user) {
  return user.tier === "pro" || user.tier === "partner";
}
console.log(canUseFeature({ tier: "partner", locked: false }));
console.log(canUseFeature({ tier: "partner", locked: true }));
```
```output
true
true
```

#### Code After
```js run
function canUseFeature(user) {
  return !user.locked && (user.tier === "pro" || user.tier === "partner");
}
console.log(canUseFeature({ tier: "partner", locked: false }));
console.log(canUseFeature({ tier: "partner", locked: true }));
```
```output
true
false
```

#### Trade-off
Ghép theo ý định cần đọc cả hai thay đổi. Với hai yêu cầu thật sự mâu thuẫn, cần xác nhận lại hợp đồng trước khi stage.

#### Prevention
Test đại diện từ hai phía trên snapshot đã ghép. Chọn input kết hợp để kiểm thứ tự phép toán và nhánh phủ định.

#### Interview Answer
Tôi đọc hai commit như hai yêu cầu riêng. Sau khi ghép, tôi thử partner bị khóa để chắc rằng thay đổi bên feature giữ đúng quy tắc khóa của trunk.

### Case: tee che exit code lỗi của lệnh test trên runner
> group: process | tech: cicd | priority: P2 | project: -

#### Scenario
Case minh họa: Job Bash stream output test qua `tee` để lưu log. Deploy được phép chạy nếu job trả 0.

#### Symptom
Log có chữ `FAIL` và lệnh test thoát 1 nhưng job vẫn trả 0.

#### Root Cause
Status của pipeline mặc định lấy từ lệnh cuối. `tee` ghi log thành công nên trả 0.

#### Reproduction
Chạy từng block như một script bằng `bash` trong thư mục lab có quyền ghi. Script in FAIL ở cả hai bản. So exit code từ shell gọi script ngay sau lần chạy.

#### Debugging
Trong bản chẩn đoán riêng, kiểm `${PIPESTATUS[@]}` ngay sau pipe để thấy status từng thành phần.

#### Tools
Bash, log test và trường exit code của job.

#### Solution
Bật `pipefail` để giữ lỗi của lệnh test trong status pipeline.

#### Code Before
```bash
set +o pipefail
node -e 'console.error("FAIL"); process.exitCode = 1' 2>&1 | tee test.log
```

#### Code After
```bash
set -o pipefail
node -e 'console.error("FAIL"); process.exitCode = 1' 2>&1 | tee test.log
```

#### Trade-off
Pipefail làm lộ lỗi từ cả lệnh test lẫn lệnh ghi log. Nếu script còn bước dọn phía sau, giữ hoặc truyền riêng status trước khi làm bước khác.

#### Prevention
Kiểm pipeline bằng một bài test cố ý đỏ trên nhánh lab để xác nhận log được lưu và job vẫn fail.

#### Interview Answer
Tôi sẽ chạy lệnh Bash rút gọn và đọc exit code từng phần. Tôi giữ tee để lưu log, bật pipefail rồi xác nhận job đỏ khi test đỏ.

### Case: Production lấy tag đã bị build kế tiếp cập nhật
> group: deployment | tech: cicd | priority: P2 | project: -

#### Scenario
Case minh họa: Staging đã qua smoke test trên artifact A. Trước khi duyệt production, một build khác ghi đè tag `candidate` thành B.

#### Symptom
Production nhận B dù kết quả kiểm được duyệt thuộc A.

#### Root Cause
Job deploy đọc tag tại thời điểm chạy. Nó không nhận định danh cố định của artifact đã pass.

#### Reproduction
Chạy từng block mô phỏng registry với hai artifact. Bản trước in B, bản sau in A. Trong registry thật, so digest được ghi lúc staging và digest runtime ở production.

#### Debugging
Đối chiếu timestamp lúc tag đổi, digest của lần test và digest mà deploy đã resolve.

#### Tools
Metadata build, registry manifest và bản ghi deployment.

#### Solution
Truyền định danh đã kiểm làm input deploy. Trong ví dụ, chuỗi `artifact-a` mô phỏng digest đã lưu.

#### Code Before
```js run
const registryTags = new Map([["candidate", "artifact-a"]]);
const approved = registryTags.get("candidate");
registryTags.set("candidate", "artifact-b");
function deploy(id) { console.log("deploy:", id); }
deploy(registryTags.get("candidate"));
```
```output
deploy: artifact-b
```

#### Code After
```js run
const registryTags = new Map([["candidate", "artifact-a"]]);
const approved = registryTags.get("candidate");
registryTags.set("candidate", "artifact-b");
function deploy(id) { console.log("deploy:", id); }
deploy(approved);
```
```output
deploy: artifact-a
```

#### Trade-off
Promote digest cần giữ artifact đủ lâu để deploy hoặc rollback. Theo dõi retention và kiểm platform của image khi có nhiều kiến trúc.

#### Prevention
Ghi digest trong kết quả test và release record. Kiểm deployment sau rollout để xác nhận digest thực sự đang chạy.

#### Interview Answer
Tôi sẽ so digest ở staging với digest ở production. Nếu tag đã trỏ sang bản khác, tôi dùng lại digest được duyệt và sửa pipeline để chuyển định danh đó qua từng bước.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Git | Technical Skills + Experience | TPS Software | Review và merge pull request trong phạm vi công việc chung. CV không gắn việc này với một dự án riêng. | Có minh chứng dự án | Kể một PR đã review thật và cách xác nhận thay đổi trước khi merge. |
| CI/CD | Technical Skills | — | Được liệt kê trong Technical Skills. CV không nêu dự án hay nhà cung cấp CI. | Chỉ có trong Technical Skills | Kiến thức bổ trợ phỏng vấn. Trình bày pipeline minh họa ở mức commit, test, artifact và deploy. |

## english

### EN: What changes when you rebase a feature branch?

**VI:** Điều gì thay đổi khi rebase một feature branch?

**Answer:** Git applies the feature changes on a new base. The commits that it recreates have new IDs, so other people may need to update their local work.

**Answer VI:** Git áp các thay đổi của feature lên base mới. Commit được tạo lại có ID mới, nên người khác có thể cần cập nhật phần việc cục bộ.

**Vocabulary:** recreate /ˌriˈkrieɪt/ tạo lại, base /beɪs/ nền nhánh

**Grammar:** `That it recreates` bổ nghĩa cho `the commits`.

### EN: When is a fast-forward possible?

**VI:** Khi nào có thể fast-forward?

**Answer:** It is possible when the current tip is an ancestor of the tip you are merging in. Git can move the current branch reference forward in the existing history.

**Answer VI:** Có thể thực hiện khi tip hiện tại là tổ tiên của tip đang được đưa vào. Git có thể tiến ref của nhánh hiện tại trong lịch sử đã có.

**Vocabulary:** ancestor /ˈænˌsɛstɚ/ tổ tiên, reference /ˈrɛfərəns/ tham chiếu

**Grammar:** `When + mệnh đề` chỉ điều kiện có thể tiến ref.

### EN: How do you resolve a conflict between two business rules?

**VI:** Bạn giải conflict giữa hai quy tắc nghiệp vụ thế nào?

**Answer:** I read both changes and find the reason for each one. Then I write the combined rule and test a case that uses both changes.

**Answer VI:** Tôi đọc cả hai thay đổi và tìm lý do của từng phần. Sau đó tôi viết quy tắc đã ghép và test một trường hợp dùng cả hai thay đổi.

**Vocabulary:** reason /ˈrizən/ lý do, combined /kəmˈbaɪnd/ đã ghép

**Grammar:** `Each one` nói đến từng thay đổi trong nhóm đã nêu.

### EN: How is continuous delivery different from continuous deployment?

**VI:** Continuous delivery khác continuous deployment thế nào?

**Answer:** With delivery, a tested version stays ready to release. With deployment, a change that passes the checks goes to production automatically.

**Answer VI:** Với delivery, tôi giữ một phiên bản đã test sẵn sàng phát hành. Với deployment, thay đổi qua các kiểm tra sẽ tự động lên production.

**Vocabulary:** delivery /dɪˈlɪvəri/ chuyển giao, automatically /ˌɔtəˈmætɪkli/ tự động

**Grammar:** `Ready to + động từ` nói điều đã sẵn sàng thực hiện.

### EN: Why do you promote the same artifact to production?

**VI:** Vì sao bạn promote cùng artifact lên production?

**Answer:** I want production to run the version that passed staging tests. I would pass the artifact ID so the deploy job can select that exact version.

**Answer VI:** Tôi muốn production chạy phiên bản đã qua test staging. Tôi sẽ truyền ID artifact để job deploy chọn đúng phiên bản đó.

**Vocabulary:** promote /prəˈmoʊt/ đưa lên môi trường tiếp, exact /ɪɡˈzækt/ chính xác

**Grammar:** `So + chủ ngữ + can` diễn tả mục đích theo kết quả mong đợi.

### EN: What would you check before rolling back a release?

**VI:** Bạn kiểm gì trước khi rollback một release?

**Answer:** I would check whether the old application can read and write with the current schema and data. If it can, I would deploy the previous artifact and run a smoke test.

**Answer VI:** Tôi sẽ kiểm ứng dụng cũ có đọc và ghi được với schema và dữ liệu hiện tại không. Nếu được, tôi sẽ deploy artifact trước và chạy smoke test.

**Vocabulary:** previous /ˈpriviəs/ trước đó, current /ˈkɝənt/ hiện tại

**Grammar:** `If it can` dùng `can` để thay cho cả cụm `can read and write with the current schema and data`.

## quick-review

### Key concepts

- Branch là ref, commit là snapshot có cha. Fast-forward tiến ref khi quan hệ tổ tiên cho phép. Merge phân kỳ và replay của rebase làm đồ thị khác nhau.
- CI kiểm phiên bản tích hợp. Continuous delivery giữ bản sẵn sàng phát hành. Continuous deployment tự động đưa bản đạt cổng lên production.

### Mechanisms

- Xem merge base, hai phía và index khi conflict. Trong rebase, đọc commit đang được áp và chiều ours/theirs của backend.
- Lease kiểm expected remote ref. Artifact digest xác định nội dung được chọn. Ghi cả commit và digest để lần ngược deploy.

### Common mistakes

- Rebase nhánh đang được nhiều người dựa vào rồi cưỡng bức push. Merge trước khi rewrite trừ khi đã phối hợp cách cập nhật.
- Thấy Git ghép sạch và bỏ test quan hệ giữa hai thay đổi. Chạy test trên snapshot sau tích hợp.
- Dùng status của `tee` làm status test, hoặc dùng tag mutable để đưa bản đã duyệt lên production.

### Production solutions

- Chọn nhánh ngắn theo mặc định nhóm, ghi rõ luồng backport khi có release branch. Kiểm candidate ngay khi base thay đổi.
- Build, lưu và promote theo định danh artifact. Sau deploy, xác nhận runtime đúng phiên bản và smoke test qua đường đi đại diện.
- Kiểm schema/dữ liệu trước rollback. Nếu cần sửa source, tạo revert hoặc patch trên Git theo tình trạng của nhánh chia sẻ.

### Interview keywords

- Commit graph, merge base, fast-forward, index stages, shared branch, force-with-lease, merge candidate, artifact promotion, digest.

### Câu hỏi đào sâu

- Nếu đồng nghiệp đã fetch tip cũ nhưng chưa push gì, lease có phát hiện việc họ đang dựa vào tip đó không?
- Nếu candidate đã pass nhưng trunk tiến trước merge, làm sao chứng minh artifact đang deploy thuộc đúng snapshot đã kiểm?
