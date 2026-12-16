(function () {
  "use strict";
  var FAILS = [
    { value: "none", label: "Không lỗi" },
    { value: "mw", label: "Middleware ném Error" },
    { value: "guard", label: "Guard trả false (403)" },
    { value: "intA-pre", label: "Interceptor A ném lỗi trước next.handle()" },
    { value: "pipe", label: "Pipe: dữ liệu không hợp lệ (400)" },
    { value: "handler-http", label: "Handler ném NotFoundException (404)" },
    { value: "handler-error", label: "Handler ném Error thường" },
    { value: "intB-post", label: "Interceptor trong cùng (B) ném lỗi ở pha sau" }
  ];
  var ERR = {
    mw: { status: 500, http: false, msg: "Error từ middleware" },
    guard: { status: 403, http: true, msg: "ForbiddenException (canActivate trả false)" },
    "intA-pre": { status: 500, http: false, msg: "Error từ interceptor A" },
    pipe: { status: 400, http: true, msg: "BadRequestException (ValidationPipe)" },
    "handler-http": { status: 404, http: true, msg: "NotFoundException" },
    "handler-error": { status: 500, http: false, msg: "Error thường trong handler" },
    "intB-post": { status: 500, http: false, msg: "Error từ interceptor B (pha sau)" }
  };

  function simulate(cfg) {
    var two = cfg.interceptors === 2;
    var pre = [{ id: "mw", label: "Middleware" }, { id: "guard", label: "Guard" }, { id: "intA-pre", label: "Interceptor A (trước handler)" }];
    if (two) pre.push({ id: "intB-pre", label: "Interceptor B (trước handler)" });
    pre.push({ id: "pipe", label: "Pipe" }, { id: "handler", label: "Handler" });
    var post = [];
    if (two) post.push({ id: "intB-post", label: "Interceptor B (sau handler)" });
    post.push({ id: "intA-post", label: "Interceptor A (sau handler)" });
    var failId = cfg.fail === "handler-http" || cfg.fail === "handler-error" ? "handler" : cfg.fail;
    if (failId === "intB-post" && !two) failId = "intA-post";
    var path = [], n = 0, err = null, i;
    for (i = 0; i < pre.length; i++) {
      if (err) { path.push({ label: pre[i].label, state: "skip", note: "không chạy" }); continue; }
      if (failId === pre[i].id) {
        err = ERR[cfg.fail]; path.push({ label: pre[i].label, state: "fail", note: "#" + (++n) + " ném lỗi: " + err.msg });
      } else path.push({ label: pre[i].label, state: "ok", note: "#" + (++n) + " chạy" });
    }
    var entered = {}; // interceptor đã gọi next.handle() thành công thì mới có pha sau
    pre.forEach(function (st, k) { if (st.id.indexOf("int") === 0 && path[k].state === "ok") entered[st.id.slice(0, 4)] = true; });
    post.forEach(function (st) {
      if (!entered[st.id.slice(0, 4)]) { path.push({ label: st.label, state: "skip", note: "không chạy (chưa gọi next.handle())" }); return; }
      if (err) { path.push({ label: st.label, state: "skip", note: "lỗi đi qua: map/tap bị bỏ qua, chỉ catchError mới xử lý" }); return; }
      if (failId === st.id) { err = two ? ERR["intB-post"] : { status: 500, http: false, msg: "Error từ interceptor A (pha sau)" }; path.push({ label: st.label, state: "fail", note: "#" + (++n) + " ném lỗi: " + err.msg }); }
      else path.push({ label: st.label, state: "ok", note: "#" + (++n) + " chạy (pha response đi ngược thứ tự pha request)" });
    });
    var out = { path: path, err: err };
    if (!err) { out.status = 200; out.by = "Không có exception, trả response"; }
    else {
      var f = cfg.filter;
      if (f === "all") { out.status = err.status; out.by = "AllExceptionsFilter @Catch() (bắt mọi loại lỗi)"; }
      else if (f === "http" && err.http) { out.status = err.status; out.by = "HttpExceptionFilter @Catch(HttpException)"; }
      else if (err.http) { out.status = err.status; out.by = "BaseExceptionFilter mặc định (HttpException -> đúng status)"; }
      else { out.status = 500; out.by = "BaseExceptionFilter mặc định" + (f === "http" ? " (HttpExceptionFilter KHÔNG khớp vì đây không phải HttpException)" : "") + ": Internal server error"; }
    }
    return out;
  }

  Sim.register("nest-lifecycle", {
    title: "NestJS Request Lifecycle",
    hint: "Mô hình đơn giản hóa: một route với middleware, một guard, 1-2 interceptor, một pipe và handler; bỏ qua thứ tự global/controller/route và hook khác. Quy tắc giữ nguyên như Nest thật: guard chạy trước interceptor, interceptor bọc cả pipe và handler (pha sau đi ngược thứ tự), mọi lỗi đi tới exception filter.",
    mount: function (root, ui) {
      var cfg = { fail: "none", filter: "base", interceptors: 2 };
      var selFail = ui.select("Bước bị lỗi", FAILS, function (v) { cfg.fail = v; render(); });
      var selFilter = ui.select("Exception filter đăng ký", [
        { value: "base", label: "Không có (mặc định)" },
        { value: "http", label: "HttpExceptionFilter @Catch(HttpException)" },
        { value: "all", label: "AllExceptionsFilter @Catch()" }], function (v) { cfg.filter = v; render(); });
      var selInt = ui.select("Số interceptor", [{ value: "1", label: "1" }, { value: "2", label: "2" }], function (v) { cfg.interceptors = +v; render(); });
      selInt.input.value = "2";
      var pathPanel = ui.panel("Đường đi của request"), resPanel = ui.panel("Kết quả");
      function render() {
        var r = simulate(cfg);
        pathPanel.body.textContent = ""; resPanel.body.textContent = "";
        r.path.forEach(function (p) {
          pathPanel.body.appendChild(ui.el("div", { class: "sim-item " + (p.state === "ok" ? "is-ok" : p.state === "fail" ? "is-bad" : "is-muted"), text: "[" + (p.state === "ok" ? "CHẠY" : p.state === "fail" ? "LỖI" : "BỎ QUA") + "] " + p.label + ": " + p.note }));
        });
        pathPanel.body.appendChild(ui.el("div", { class: "sim-item " + (r.err ? "is-bad" : "is-ok"), text: r.err ? "-> Exception filter xử lý lỗi" : "-> Response trả về client" }));
        resPanel.body.appendChild(ui.el("div", { class: "sim-item " + (r.status === 200 ? "is-ok" : "is-bad"), text: "HTTP status: " + r.status }));
        resPanel.body.appendChild(ui.el("div", { text: "Xử lý bởi: " + r.by }));
        if (cfg.interceptors === 2 && !r.err) resPanel.body.appendChild(ui.el("div", { text: "Thứ tự: A.pre -> B.pre -> handler -> B.post -> A.post (interceptor ngoài cùng chạy sau cùng ở pha response)." }));
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, selFail, selFilter, selInt));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pathPanel.el, resPanel.el));
      render();
      return function () {
        cfg = { fail: "none", filter: "base", interceptors: 2 };
        selFail.input.value = "none"; selFilter.input.value = "base"; selInt.input.value = "2";
        render();
      };
    }
  });
})();
