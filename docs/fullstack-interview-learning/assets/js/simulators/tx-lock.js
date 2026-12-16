(function () {
  "use strict";
  var OPS = [
    { value: "begin", label: "BEGIN" }, { value: "select", label: "SELECT" }, { value: "selfu", label: "SELECT FOR UPDATE" },
    { value: "upd", label: "UPDATE balance = balance + n" }, { value: "set", label: "UPDATE balance = (giá trị đã SELECT) + n" },
    { value: "commit", label: "COMMIT" }, { value: "rollback", label: "ROLLBACK" }
  ];
  var PRESETS = {
    lost: { iso: "rc", ops: [[0, "begin"], [1, "begin"], [0, "select", "A"], [1, "select", "A"], [0, "set", "A", 10], [0, "commit"], [1, "set", "A", 20], [1, "commit"]] },
    dead: { iso: "rc", ops: [[0, "begin"], [1, "begin"], [0, "upd", "A", 10], [1, "upd", "B", 10], [0, "upd", "B", 10], [1, "upd", "A", 10]] },
    ser: { iso: "rr", ops: [[0, "begin"], [1, "begin"], [0, "select", "A"], [1, "upd", "A", 10], [1, "commit"], [0, "upd", "A", 5]] }
  };

  Sim.register("tx-lock", {
    title: "Transaction, Row Lock và Isolation (PostgreSQL)",
    hint: "Mô hình đơn giản hóa PostgreSQL: 2 transaction, 2 row (A, B), mỗi statement chạy ngay khi bạn bấm, không autocommit (phải BEGIN trước). READ COMMITTED thấy dữ liệu đã commit mới nhất ở mỗi statement; REPEATABLE READ dùng snapshot từ statement đầu tiên và báo lỗi 40001 khi sửa row đã bị transaction khác commit sau snapshot. Deadlock: nạn nhân là transaction vừa tạo ra vòng chờ (PostgreSQL thật chọn theo deadlock_timeout).",
    mount: function (root, ui) {
      var iso = "rc", rows, tx, log = ui.log();
      function init() {
        rows = { A: { val: 100, ver: 0, lock: null }, B: { val: 100, ver: 0, lock: null } };
        tx = [0, 1].map(function () { return { state: "idle", snap: null, writes: {}, reads: {}, pending: null, waitFor: null }; });
      }
      function name(i) { return "T" + (i + 1); }
      function visible(i, r) {
        var t = tx[i];
        if (t.writes[r] !== undefined) return t.writes[r];
        if (iso === "rr") { if (!t.snap) t.snap = { A: { val: rows.A.val, ver: rows.A.ver }, B: { val: rows.B.val, ver: rows.B.ver } }; return t.snap[r].val; }
        return rows[r].val;
      }
      function snapNow(i) { if (iso === "rr" && !tx[i].snap) visible(i, "A"); }
      function release(i) { ["A", "B"].forEach(function (r) { if (rows[r].lock === i) rows[r].lock = null; }); }
      function abort(i, code, msg) {
        tx[i].state = "aborted"; tx[i].pending = null; tx[i].waitFor = null; release(i);
        log.add(name(i) + " ERROR " + code + ": " + msg + ". Transaction ở trạng thái aborted, chỉ còn ROLLBACK.", "error");
        wake();
      }
      function wake() {
        tx.forEach(function (t, i) {
          if (t.state === "waiting" && rows[t.pending.row].lock === null) {
            var p = t.pending; t.pending = null; t.waitFor = null; t.state = "active";
            log.add(name(i) + " được cấp lock trên " + p.row + ", chạy tiếp statement đang chờ.", "info");
            run(i, p.op, p.row, p.n);
          }
        });
      }
      function acquire(i, op, r, n) {
        var o = rows[r].lock;
        if (o === null || o === i) { rows[r].lock = i; return true; }
        var cur = o, dead = false;
        while (cur !== null && cur !== undefined) { if (cur === i) { dead = true; break; } cur = tx[cur].state === "waiting" ? tx[cur].waitFor : null; }
        if (dead) { abort(i, "40P01", "deadlock detected (vòng chờ giữa T1 và T2 trên row " + r + ")"); return false; }
        tx[i].state = "waiting"; tx[i].pending = { op: op, row: r, n: n }; tx[i].waitFor = o;
        log.add(name(i) + " " + op + " " + r + ": row đang bị " + name(o) + " khóa -> " + name(i) + " CHỜ.", "warn");
        return false;
      }
      function run(i, op, r, n) {
        var t = tx[i];
        if (op === "begin" && t.state !== "aborted") { if (t.state === "active" || t.state === "waiting") return log.add(name(i) + ": đã trong transaction.", "warn"); tx[i] = { state: "active", snap: null, writes: {}, reads: {}, pending: null, waitFor: null }; return log.add(name(i) + " BEGIN (" + (iso === "rr" ? "REPEATABLE READ" : "READ COMMITTED") + ")", "ok"); }
        if (t.state === "idle" || t.state === "committed" || t.state === "rolledback") return log.add(name(i) + ": chưa BEGIN.", "warn");
        if (t.state === "waiting") return log.add(name(i) + ": đang chờ lock, không gửi được statement mới.", "warn");
        if (op === "rollback" || (op === "commit" && t.state === "aborted")) { release(i); t.state = "rolledback"; log.add(name(i) + (op === "commit" ? " COMMIT trên transaction aborted = ROLLBACK" : " ROLLBACK") + ", nhả lock.", "info"); return wake(); }
        if (t.state === "aborted") return log.add(name(i) + ": current transaction is aborted, commands ignored until ROLLBACK (25P02).", "error");
        if (op === "commit") {
          ["A", "B"].forEach(function (k) { if (t.writes[k] !== undefined) { rows[k].val = t.writes[k]; rows[k].ver++; } });
          release(i); t.state = "committed"; log.add(name(i) + " COMMIT: A=" + rows.A.val + ", B=" + rows.B.val, "ok"); return wake();
        }
        snapNow(i);
        if (op === "select") { t.reads[r] = visible(i, r); return log.add(name(i) + " SELECT " + r + " -> " + t.reads[r], "info"); }
        if (op === "set" && t.reads[r] === undefined) return log.add(name(i) + ": chưa SELECT " + r + " nên không có giá trị để ghi lại.", "warn");
        if (!acquire(i, op, r, n)) return;
        if (iso === "rr" && t.writes[r] === undefined && rows[r].ver !== t.snap[r].ver) return abort(i, "40001", "could not serialize access due to concurrent update (" + r + " đã bị commit sau snapshot)");
        var latest = t.writes[r] !== undefined ? t.writes[r] : rows[r].val;
        if (op === "selfu") { t.reads[r] = latest; return log.add(name(i) + " SELECT FOR UPDATE " + r + " -> " + latest + " (giữ lock)", "ok"); }
        t.writes[r] = op === "set" ? t.reads[r] + n : latest + n;
        log.add(name(i) + " UPDATE " + r + " = " + t.writes[r] + (op === "set" ? " (giá trị đọc trước đó " + t.reads[r] + " + " + n + ", ghi đè)" : " (từ giá trị mới nhất " + latest + " + " + n + ")"), "ok");
      }
      var sIso = ui.select("Isolation", [{ value: "rc", label: "READ COMMITTED" }, { value: "rr", label: "REPEATABLE READ" }], function (v) { iso = v; init(); log.clear(); log.add("Đổi isolation, đã reset dữ liệu.", "info"); render(); });
      var sTx = ui.select("Transaction", [{ value: "0", label: "T1" }, { value: "1", label: "T2" }]);
      var sOp = ui.select("Statement", OPS);
      var sRow = ui.select("Row", [{ value: "A", label: "A" }, { value: "B", label: "B" }]);
      var rAmt = ui.range("n", { min: -50, max: 50, step: 10, value: 10 });
      var state = ui.panel("Trạng thái");
      function render() {
        state.body.textContent = "";
        ["A", "B"].forEach(function (r) { state.body.appendChild(ui.el("div", { class: "sim-item " + (rows[r].lock !== null ? "is-bad" : "is-ok"), text: "Row " + r + ": giá trị đã commit = " + rows[r].val + " (version " + rows[r].ver + ")" + (rows[r].lock !== null ? ", bị " + name(rows[r].lock) + " khóa" : ", không bị khóa") })); });
        tx.forEach(function (t, i) {
          var w = Object.keys(t.writes).map(function (k) { return k + "=" + t.writes[k]; }).join(", ");
          state.body.appendChild(ui.el("div", { class: "sim-item " + (t.state === "aborted" ? "is-bad" : t.state === "waiting" ? "is-bad" : t.state === "active" ? "is-active" : "is-muted"), text: name(i) + ": " + t.state + (t.state === "waiting" ? " (chờ " + name(t.waitFor) + ")" : "") + " | chưa commit: " + (w || "không có") + (t.snap ? " | snapshot A=" + t.snap.A.val + ", B=" + t.snap.B.val : "") }));
        });
      }
      function exec() { run(+sTx.input.value, sOp.input.value, sRow.input.value, +rAmt.input.value); render(); }
      function preset(k) {
        var p = PRESETS[k]; iso = p.iso; sIso.input.value = iso; init(); log.clear();
        log.add("Kịch bản mẫu '" + k + "' (" + (iso === "rr" ? "REPEATABLE READ" : "READ COMMITTED") + ")", "info");
        p.ops.forEach(function (o) { run(o[0], o[1], o[2], o[3]); });
        render();
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sIso, sTx, sOp, sRow, rAmt));
      root.appendChild(ui.controls([
        { label: "Thực thi statement", kind: "primary", onClick: exec },
        { label: "Mẫu: lost update", kind: "ghost", onClick: function () { preset("lost"); } },
        { label: "Mẫu: deadlock", kind: "ghost", onClick: function () { preset("dead"); } },
        { label: "Mẫu: lỗi 40001", kind: "ghost", onClick: function () { preset("ser"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, state.el, log.el));
      init(); render();
      return function () { iso = "rc"; sIso.input.value = "rc"; sTx.input.value = "0"; sOp.input.value = "begin"; sRow.input.value = "A"; rAmt.sync(10); init(); log.clear(); render(); };
    }
  });
})();
