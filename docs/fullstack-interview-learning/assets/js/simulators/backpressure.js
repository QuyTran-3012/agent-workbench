(function () {
  "use strict";
  Sim.register("backpressure", {
    title: "Stream Backpressure & highWaterMark",
    hint: "Mô hình đơn giản hóa: mỗi chunk có cùng kích thước (tính theo chunk, không theo byte), mỗi tick producer ghi rồi consumer rút buffer. Quy tắc Writable thật: write() trả false khi độ dài buffer >= highWaterMark; producer phải dừng tới khi 'drain'. Bỏ qua tín hiệu đó thì buffer (bộ nhớ) tăng không giới hạn.",
    mount: function (root, ui) {
      var cfg = { prod: 4, cons: 2, hwm: 8, respect: true };
      var s, rows;
      function init() { s = { tick: 0, buf: 0, paused: false, produced: 0, consumed: 0, peak: 0, drains: 0, hist: [] }; }
      function tick() {
        var wrote = 0, ret = true, note = [];
        if (s.paused && cfg.respect) note.push("producer đang chờ 'drain'");
        else {
          for (var i = 0; i < cfg.prod; i++) {
            s.buf++; s.produced++; wrote++;
            ret = s.buf < cfg.hwm; // Writable.write() trả về buffer < highWaterMark
            if (!ret && cfg.respect) { s.paused = true; note.push("write() trả false -> producer dừng sau " + wrote + " chunk"); break; }
          }
          if (!ret && !cfg.respect) note.push("write() trả false nhưng bị bỏ qua");
        }
        var drained = Math.min(s.buf, cfg.cons);
        s.buf -= drained; s.consumed += drained;
        if (s.paused && s.buf === 0) { s.paused = false; s.drains++; note.push("buffer rỗng -> emit 'drain', producer chạy lại"); }
        s.peak = Math.max(s.peak, s.buf);
        s.tick++;
        s.hist.push({ t: s.tick, wrote: wrote, drained: drained, buf: s.buf, paused: s.paused, note: note.join("; ") });
        if (s.hist.length > 14) s.hist.shift();
      }
      function inputRange(label, key, min, max) {
        return ui.range(label, { min: min, max: max, step: 1, value: cfg[key] }, function (v) { cfg[key] = +v; render(); });
      }
      var rp = inputRange("Producer (chunk/tick)", "prod", 1, 10), rc = inputRange("Consumer (chunk/tick)", "cons", 1, 10), rh = inputRange("highWaterMark (chunk)", "hwm", 2, 20);
      var chk = ui.checkbox("Tôn trọng backpressure (dừng khi write() trả false)", true, function (v) { cfg.respect = v; render(); });
      var status = ui.panel("Trạng thái"), table = ui.panel("Từng tick (14 tick gần nhất)");
      function render() {
        status.body.textContent = ""; table.body.textContent = "";
        var over = s.buf >= cfg.hwm;
        status.body.appendChild(ui.el("div", { class: "sim-item " + (over ? "is-bad" : "is-ok"), text: "Buffer (bộ nhớ): " + s.buf + "/" + cfg.hwm + " chunk " + "#".repeat(Math.min(s.buf, 60)) }));
        status.body.appendChild(ui.el("div", { text: "Tick " + s.tick + " | đã ghi " + s.produced + " | đã tiêu thụ " + s.consumed + " | đỉnh buffer " + s.peak + " | số lần 'drain' " + s.drains }));
        status.body.appendChild(ui.el("div", { class: "sim-item " + (s.paused ? "is-bad" : "is-ok"), text: s.paused ? "Producer: TẠM DỪNG chờ 'drain'" : "Producer: đang ghi" }));
        var net = cfg.prod - cfg.cons;
        status.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: !cfg.respect && net > 0 ? "Bỏ qua backpressure: buffer tăng khoảng " + net + " chunk/tick, không có trần." : "Với backpressure, buffer bị chặn quanh highWaterMark (có thể vượt nhẹ vì 1 lần ghi nhiều chunk)." }));
        s.hist.forEach(function (h) {
          table.body.appendChild(ui.el("div", { class: "sim-item " + (h.paused ? "is-bad" : "is-muted"), text: "t" + h.t + ": ghi " + h.wrote + ", rút " + h.drained + ", buffer=" + h.buf + (h.note ? " | " + h.note : "") }));
        });
        if (!s.hist.length) table.body.appendChild(ui.el("div", { text: "Chưa có tick nào." }));
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, rp, rc, rh, chk));
      root.appendChild(ui.controls([
        { label: "Tick", kind: "primary", onClick: function () { tick(); render(); } },
        { label: "Tick x10", kind: "ghost", onClick: function () { for (var i = 0; i < 10; i++) tick(); render(); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, status.el, table.el));
      init(); render();
      return function () {
        cfg = { prod: 4, cons: 2, hwm: 8, respect: true };
        rp.sync(4); rc.sync(2); rh.sync(8); chk.input.checked = true;
        init(); render();
      };
    }
  });
})();
