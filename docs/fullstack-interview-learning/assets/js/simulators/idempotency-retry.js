(function () {
  "use strict";
  var PROC = 200, SLOW = 1500, FAST = 10; // ms: xử lý thường, xử lý chậm, tra key đã lưu
  var DEF = { max: 3, base: 100, timeout: 1000, kind: "resplost", count: 1, keyOn: false, newKey: false };

  function simulate(c) {
    var t = 0, charges = 0, ev = [], store = {}, done = false, a, key, kind, dur, out, rec, line;
    for (a = 1; a <= c.max && !done; a++) {
      key = c.newKey ? "k" + a : "k1";
      kind = a <= c.count ? c.kind : "ok";
      line = "t=" + t + "ms, lần " + a + " (Idempotency-Key: " + (c.keyOn ? key : "không gửi") + "): ";
      rec = c.keyOn ? store[key] : null;
      if (kind === "reqlost") { ev.push({ ok: false, text: line + "request MẤT trên đường, server không biết." }); out = "timeout"; }
      else if (rec && rec.doneAt <= t) {
        dur = FAST; out = kind === "resplost" ? "timeout" : "ok";
        ev.push({ ok: out === "ok", text: line + "server thấy key đã xử lý, trả lại kết quả cũ, không tạo charge mới." + (out === "timeout" ? " Response lại mất." : "") });
      } else if (rec) {
        dur = FAST; out = "conflict";
        ev.push({ ok: false, text: line + "key đang được xử lý (xong lúc t=" + rec.doneAt + "ms) -> server trả 409 Conflict." });
      } else {
        charges++; dur = kind === "slow" ? SLOW : PROC;
        if (c.keyOn) store[key] = { doneAt: t + dur };
        out = kind === "resplost" || dur > c.timeout ? "timeout" : "ok";
        ev.push({ ok: out === "ok", text: line + "server tạo charge #" + charges + " (xong lúc t=" + (t + dur) + "ms)." + (kind === "resplost" ? " Response bị mất." : "") + (kind === "slow" ? " Xử lý chậm " + dur + "ms." : "") });
      }
      if (out === "ok") { t += dur; ev.push({ ok: true, text: "t=" + t + "ms: client nhận 200 OK." }); done = true; break; }
      t += out === "conflict" ? FAST : c.timeout;
      ev.push({ ok: false, text: "t=" + t + "ms: " + (out === "conflict" ? "client nhận 409" : "client hết timeout " + c.timeout + "ms") + ", coi là lỗi tạm thời." });
      if (a < c.max) { var w = c.base * Math.pow(2, a - 1); t += w; ev.push({ ok: true, text: "Backoff mũ: chờ " + w + "ms (base " + c.base + " x 2^" + (a - 1) + ")." }); }
    }
    return { ev: ev, charges: charges, success: done, end: t };
  }

  Sim.register("idempotency-retry", {
    title: "Retry, Backoff và Idempotency Key",
    hint: "Mô hình đơn giản hóa: xử lý thường 200ms, 'server chậm' 1500ms, retry theo backoff mũ không jitter, lỗi chỉ áp cho N lần gửi đầu. Server giữ key trong store; khi key đang chạy dở nó trả 409. Charge được tạo ở thời điểm server bắt đầu xử lý, vì retry không thể biết request trước đã tới chưa.",
    mount: function (root, ui) {
      var c = Object.assign({}, DEF);
      var rMax = ui.range("Số lần gửi tối đa", { min: 1, max: 5, step: 1, value: c.max }, function (v) { c.max = v; render(); });
      var rCount = ui.range("Số lần gửi đầu bị lỗi", { min: 0, max: 5, step: 1, value: c.count }, function (v) { c.count = v; render(); });
      var rTo = ui.range("Timeout client (ms)", { min: 500, max: 3000, step: 250, value: c.timeout }, function (v) { c.timeout = v; render(); });
      var sBase = ui.select("Backoff gốc (ms)", [100, 200, 500].map(function (n) { return { value: String(n), label: String(n) }; }), function (v) { c.base = +v; render(); });
      var sKind = ui.select("Kiểu lỗi", [{ value: "reqlost", label: "Request bị mất" }, { value: "resplost", label: "Response bị mất" }, { value: "slow", label: "Server chậm (quá timeout)" }], function (v) { c.kind = v; render(); });
      sKind.input.value = "resplost";
      var cKey = ui.checkbox("Server dùng idempotency key store", false, function (v) { c.keyOn = v; render(); });
      var cNew = ui.checkbox("Client sinh key mới mỗi lần retry (sai)", false, function (v) { c.newKey = v; render(); });
      var tl = ui.panel("Dòng thời gian"), res = ui.panel("Kết quả");
      function render() {
        var r = simulate(c);
        tl.body.textContent = ""; res.body.textContent = "";
        r.ev.forEach(function (e) { tl.body.appendChild(ui.el("div", { class: "sim-item " + (e.ok ? "is-ok" : "is-bad"), text: e.text })); });
        res.body.appendChild(ui.el("div", { class: "sim-item " + (r.charges > 1 ? "is-bad" : "is-ok"), text: "Số charge đã tạo: " + r.charges + (r.charges > 1 ? " (THU TIỀN NHIỀU LẦN)" : "") }));
        res.body.appendChild(ui.el("div", { class: "sim-item " + (r.success ? "is-ok" : "is-bad"), text: "Client: " + (r.success ? "thành công lúc t=" + r.end + "ms" : "bỏ cuộc sau " + c.max + " lần") }));
        if (!r.success && r.charges >= 1) res.body.appendChild(ui.el("div", { class: "sim-item is-bad", text: "Tiền đã bị trừ nhưng client không biết: cần tra cứu trạng thái bằng key." }));
        if (c.keyOn && c.newKey) res.body.appendChild(ui.el("div", { class: "sim-item is-bad", text: "Key khác nhau mỗi lần nên server coi là thao tác mới: store không có tác dụng." }));
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, rMax, rCount, rTo, sBase, sKind, cKey, cNew));
      root.appendChild(ui.el("div", { class: "sim-grid" }, tl.el, res.el));
      render();
      return function () {
        c = Object.assign({}, DEF);
        rMax.sync(3); rCount.sync(1); rTo.sync(1000); sBase.input.value = "100"; sKind.input.value = "resplost";
        cKey.input.checked = false; cNew.input.checked = false;
        render();
      };
    }
  });
})();
