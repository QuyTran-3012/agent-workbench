(function () {
  "use strict";
  var DUR = { fs: 60, crypto: 200, dns: 80 }; // ms mỗi task trong pool
  var NET_MS = 120; // thời gian chờ socket (không chiếm thread của pool)
  var DEFAULT = { size: 4, fs: 2, crypto: 4, dns: 2, net: 3, block: 0 };

  function compute(st) {
    var free = [], i, tasks = [], t;
    for (i = 0; i < st.size; i++) free.push(0);
    ["fs", "crypto", "dns"].forEach(function (k) {
      for (i = 1; i <= st[k]; i++) tasks.push({ name: k + "#" + i, kind: k, dur: DUR[k], pool: true });
    });
    tasks.forEach(function (x) {
      var th = 0;
      for (var j = 1; j < free.length; j++) if (free[j] < free[th]) th = j;
      x.thread = th; x.start = free[th]; x.end = x.start + x.dur; free[th] = x.end;
    });
    for (i = 1; i <= st.net; i++) tasks.push({ name: "net#" + i, kind: "net", dur: NET_MS, pool: false, thread: -1, start: 0, end: NET_MS });
    // callback chạy trên main thread: chỉ khi main thread rảnh (sau block), callback tốn 0ms trong mô hình này
    tasks.forEach(function (x) { x.cb = Math.max(x.end, st.block); x.delay = x.cb - x.end; });
    var span = Math.max(st.block, 1);
    tasks.forEach(function (x) { span = Math.max(span, x.cb); });
    return { tasks: tasks, span: span };
  }

  Sim.register("thread-pool", {
    title: "libuv Thread Pool vs Network I/O",
    hint: "Mô hình đơn giản hóa: mỗi loại task có thời gian cố định (fs 60ms, crypto 200ms, dns.lookup 80ms, socket 120ms), task vào pool theo thứ tự fs, crypto, dns, thread rảnh sớm nhất nhận task kế tiếp; callback tốn 0ms và chỉ chạy khi main thread hết bị chặn. Socket TCP dùng epoll/kqueue của hệ điều hành nên không chiếm thread của pool; dns.lookup dùng pool (getaddrinfo) còn dns.resolve thì không.",
    mount: function (root, ui) {
      var st = Object.assign({}, DEFAULT);
      var sizeSel = ui.select("UV_THREADPOOL_SIZE", [1, 2, 4, 8].map(function (n) { return { value: String(n), label: String(n) + (n === 4 ? " (mặc định)" : "") }; }), function (v) { st.size = +v; render(); });
      function rng(label, key, max) {
        return ui.range(label, { min: 0, max: max, step: 1, value: st[key] }, function (v) { st[key] = +v; render(); });
      }
      var ctl = [sizeSel, rng("Số task fs.readFile", "fs", 8), rng("Số task crypto.pbkdf2", "crypto", 8), rng("Số task dns.lookup", "dns", 8), rng("Số request socket (net)", "net", 8)];
      var blockR = ui.range("CPU chặn main thread (ms)", { min: 0, max: 600, step: 20, value: 0 }, function (v) { st.block = +v; render(); });
      sizeSel.input.value = "4";
      var lanes = ui.panel("Lịch chạy (ms)"), sum = ui.panel("Kết quả tính được");

      function lane(items, span, total) {
        var box = ui.el("div", { style: "position:relative;height:20px;border:1px solid currentColor;opacity:.9;margin:2px 0" });
        items.forEach(function (x) {
          box.appendChild(ui.el("span", { title: x.name, style: "position:absolute;top:0;height:100%;left:" + (x.start / span * 100) + "%;width:" + (x.dur / span * 100) + "%;background:currentColor;opacity:" + (x.kind === "net" ? 0.2 : x.kind === "crypto" ? 0.6 : 0.4) + ";border-right:1px solid" }));
        });
        return box;
      }
      function render() {
        var r = compute(st), i;
        lanes.body.textContent = ""; sum.body.textContent = "";
        var blk = [{ name: "block", kind: "blk", start: 0, dur: st.block }];
        lanes.body.appendChild(ui.el("div", { text: "Main thread: " + (st.block ? "bị chặn bởi CPU 0-" + st.block + "ms (callback phải chờ)" : "rảnh, chạy callback ngay khi I/O xong") }));
        lanes.body.appendChild(lane(blk, r.span));
        for (i = 0; i < st.size; i++) {
          var mine = r.tasks.filter(function (x) { return x.thread === i; });
          lanes.body.appendChild(ui.el("div", { text: "Thread " + (i + 1) + ": " + (mine.length ? mine.map(function (x) { return x.name + " [" + x.start + "-" + x.end + "]"; }).join(" | ") : "(không có task)") }));
          lanes.body.appendChild(lane(mine, r.span));
        }
        var net = r.tasks.filter(function (x) { return x.kind === "net"; });
        lanes.body.appendChild(ui.el("div", { text: "Socket (epoll, ngoài pool): " + (net.length ? net.length + " request chạy song song, mỗi cái [0-" + NET_MS + "]" : "(không có)") }));
        lanes.body.appendChild(lane(net, r.span));
        var poolTasks = r.tasks.filter(function (x) { return x.pool; });
        var poolEnd = Math.max.apply(null, [0].concat(poolTasks.map(function (x) { return x.end; })));
        var maxDelay = Math.max.apply(null, [0].concat(r.tasks.map(function (x) { return x.delay; })));
        sum.body.appendChild(ui.el("div", { class: "sim-item", text: "Pool xong task cuối lúc " + poolEnd + "ms (" + poolTasks.length + " task / " + st.size + " thread)." }));
        sum.body.appendChild(ui.el("div", { class: "sim-item " + (maxDelay ? "is-bad" : "is-ok"), text: "Tổng thời gian đến callback cuối: " + r.span + "ms. Callback bị trễ tối đa " + maxDelay + "ms vì main thread bận." }));
        if (poolTasks.length > st.size) sum.body.appendChild(ui.el("div", { class: "sim-item", text: "Có " + (poolTasks.length - st.size) + " task phải xếp hàng chờ thread rảnh: tăng UV_THREADPOOL_SIZE sẽ rút ngắn thời gian." }));
        r.tasks.sort(function (a, b) { return a.cb - b.cb; }).slice(0, 12).forEach(function (x) {
          sum.body.appendChild(ui.el("div", { class: "sim-item " + (x.delay ? "is-bad" : "is-muted"), text: x.name + ": xong " + x.end + "ms, callback chạy " + x.cb + "ms" + (x.delay ? " (trễ " + x.delay + "ms)" : "") }));
        });
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, ctl[0], ctl[1], ctl[2], ctl[3], ctl[4], blockR));
      root.appendChild(ui.el("div", { class: "sim-grid" }, lanes.el, sum.el));
      render();
      return function () {
        st = Object.assign({}, DEFAULT);
        sizeSel.input.value = "4";
        ["fs", "crypto", "dns", "net"].forEach(function (k, i) { ctl[i + 1].sync(st[k]); });
        blockR.sync(0);
        render();
      };
    }
  });
})();
