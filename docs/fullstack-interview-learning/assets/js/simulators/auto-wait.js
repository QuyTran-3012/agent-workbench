(function () {
  "use strict";
  var CHECKS = [["attached", "attached (có trong DOM)", 300], ["visible", "visible", 600], ["stable", "stable (không còn chuyển động)", 1200], ["receives", "receives events (không bị che)", 1500], ["enabled", "enabled", 2000]];
  var NEVER = 8000;
  function retryTimes() { var seq = [0, 20, 100, 100, 500], t = 0, out = [], i; for (i = 0; t <= 60000; i++) { t += i < seq.length ? seq[i] : 500; out.push(t); } return out; }
  var TIMES = retryTimes();

  function simulate(c) {
    var ready = Math.max.apply(null, CHECKS.map(function (x) { return c.t[x[0]] >= NEVER ? Infinity : c.t[x[0]]; }));
    function autoFrom(start) { // thời điểm check đầu tiên đạt, tính từ lúc gọi click()
      // lần kiểm cuối diễn ra đúng lúc hết timeout nên đạt kịp timeout vẫn là PASS
      if (ready - start > c.timeout) return { ok: false, at: start + c.timeout };
      var next = TIMES.filter(function (x) { return start + x >= ready; })[0];
      return { ok: true, at: start + Math.min(next, c.timeout) };
    }
    function missing(at) { return CHECKS.filter(function (x) { return c.t[x[0]] >= NEVER || c.t[x[0]] > at; }).map(function (x) { return x[0]; }); }
    var a = autoFrom(0), s = autoFrom(c.n);
    // force vẫn phải chờ locator trỏ tới được phần tử (attached); chỉ bỏ qua các kiểm tra actionability
    var found = c.t.attached < NEVER && c.t.attached - c.n <= c.timeout;
    var f = found ? Math.max(c.n, c.t.attached) : c.n + c.timeout, m = missing(f);
    return [
      { name: "locator.click() (auto-wait)", ok: a.ok, time: a.at, note: a.ok ? "click ngay khi mọi điều kiện đạt" : "TimeoutError: còn thiếu " + missing(c.timeout).join(", ") },
      { name: "waitForTimeout(" + c.n + ") + click({ force: true })", ok: found && m.length === 0, time: f, note: !found ? "TimeoutError: force vẫn phải chờ phần tử attached" : m.length ? "force bỏ qua actionability: thao tác khi chưa " + m.join(", ") + " (lỗi, flaky hoặc không có tác dụng)" : "đủ điều kiện đúng lúc, nhưng phụ thuộc may rủi" },
      { name: "waitForTimeout(" + c.n + ") + click()", ok: s.ok, time: s.at, note: s.ok ? "sleep cố định rồi vẫn auto-wait: tốn " + Math.max(0, s.at - a.at) + "ms so với chỉ auto-wait" : "TimeoutError sau " + c.n + " + " + c.timeout + "ms" }
    ];
  }

  Sim.register("auto-wait", {
    title: "Playwright auto-wait so với waitForTimeout",
    hint: "Mô hình đơn giản hóa: mỗi điều kiện actionability bật lên một lần và giữ nguyên; kiểm tra lại theo lịch 0, 20, 100, 100, rồi mỗi 500ms (Playwright thật dùng lịch tương tự kết hợp sự kiện); 'stable' thật là 2 frame liên tiếp không đổi hộp bao. Đặt thời điểm bằng 8000 nghĩa là không bao giờ đạt. Timeout mặc định thật của click là theo actionTimeout (0 = chỉ còn timeout của test).",
    mount: function (root, ui) {
      var c;
      function init() { c = { n: 1000, timeout: 5000, t: {} }; CHECKS.forEach(function (x) { c.t[x[0]] = x[2]; }); }
      init();
      var sliders = CHECKS.map(function (x) { return ui.range(x[1] + " lúc (ms)", { min: 0, max: NEVER, step: 100, value: x[2] }, function (v) { c.t[x[0]] = v; render(); }); });
      var rN = ui.range("waitForTimeout n (ms)", { min: 0, max: 6000, step: 100, value: 1000 }, function (v) { c.n = v; render(); });
      var rT = ui.range("Timeout của click (ms)", { min: 1000, max: 10000, step: 500, value: 5000 }, function (v) { c.timeout = v; render(); });
      var out = ui.panel("So sánh 3 cách");
      function render() {
        out.body.textContent = "";
        simulate(c).forEach(function (r) {
          out.body.appendChild(ui.el("div", { class: "sim-item " + (r.ok ? "is-ok" : "is-bad") },
            ui.el("strong", { text: r.name + ": " + (r.ok ? "PASS" : "FAIL") + " sau " + r.time + "ms" }), ui.el("div", { text: r.note })));
        });
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sliders[0], sliders[1], sliders[2], sliders[3], sliders[4], rN, rT));
      root.appendChild(out.el);
      render();
      return function () { init(); CHECKS.forEach(function (x, i) { sliders[i].sync(x[2]); }); rN.sync(1000); rT.sync(5000); render(); };
    }
  });
})();
