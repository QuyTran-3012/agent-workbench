(function () {
  "use strict";
  var SPC = 1, RPC = 4, CTC = 0.01, CITC = 0.005, COC = 0.0025; // mặc định của PostgreSQL
  var ROWS_PER_PAGE = 100, KEYS_PER_INDEX_PAGE = 300;
  var DEF = { n: 1000000, sel: 1, idx: true, corr: 0, key: 42 };

  function costs(c) {
    var N = c.n, T = Math.ceil(N / ROWS_PER_PAGE), sel = c.sel / 100, m = Math.max(1, Math.round(N * sel));
    var seq = T * SPC + N * CTC + N * COC;
    var out = [{ name: "Seq Scan", cost: seq, why: T + " page x " + SPC + " + " + N + " tuple x (" + CTC + " + " + COC + ")" }];
    if (!c.idx) return { rows: out, m: m, T: T };
    var h = Math.max(1, Math.ceil(Math.log(N) / Math.log(KEYS_PER_INDEX_PAGE)));
    var leaf = Math.max(1, Math.ceil(sel * Math.ceil(N / KEYS_PER_INDEX_PAGE)));
    // như genericcostestimate: chỉ tính IO cho leaf page, đi xuống cây chỉ tính CPU
    var idxCost = leaf * RPC + (Math.ceil(Math.log(N) / Math.LN2) + h * 50) * COC + m * (CITC + COC);
    var pf = Math.max(1, Math.min(T, (2 * T * m) / (2 * T + m))); // Mackert-Lohman
    var maxIO = pf * RPC, minIO = RPC + (Math.max(1, Math.ceil(sel * T)) - 1) * SPC;
    var heapIdx = maxIO + c.corr * c.corr * (minIO - maxIO) + m * (CTC + COC);
    out.push({ name: "Index Scan", cost: idxCost + heapIdx, why: "index " + idxCost.toFixed(1) + " (cao " + h + ", " + leaf + " leaf, random) + heap " + heapIdx.toFixed(1) + " (nội suy theo correlation^2 = " + (c.corr * c.corr).toFixed(2) + ")" });
    var perPage = pf < 2 ? RPC : RPC - (RPC - SPC) * Math.sqrt(pf / T);
    var heapBmp = pf * perPage + m * (CTC + COC);
    out.push({ name: "Bitmap Heap Scan", cost: idxCost + 0.1 * COC * m + heapBmp, why: "index " + idxCost.toFixed(1) + " + " + Math.round(pf) + " page heap theo thứ tự vật lý, " + perPage.toFixed(2) + "/page (bỏ qua correlation)" });
    return { rows: out, m: m, T: T };
  }

  function buildTree() {
    var keys = [], i; for (i = 1; i <= 64; i++) keys.push(i);
    var level = []; for (i = 0; i < keys.length; i += 4) level.push({ keys: keys.slice(i, i + 4), leaf: true, min: keys[i] });
    var levels = [level];
    while (level.length > 1) {
      var up = [];
      for (i = 0; i < level.length; i += 4) { var ch = level.slice(i, i + 4); up.push({ kids: ch, seps: ch.slice(1).map(function (x) { return x.min; }), min: ch[0].min }); }
      levels.unshift(up); level = up;
    }
    return level[0];
  }
  function descend(root, key) {
    var steps = [], node = root;
    while (!node.leaf) {
      var idx = 0; node.seps.forEach(function (s) { if (key >= s) idx++; });
      steps.push("Nút trong [" + node.seps.join(" | ") + "]: " + key + (idx ? " >= " + node.seps[idx - 1] : " < " + node.seps[0]) + " -> đi xuống con thứ " + (idx + 1));
      node = node.kids[idx];
    }
    steps.push("Leaf [" + node.keys.join(", ") + "]: " + (node.keys.indexOf(key) >= 0 ? "tìm thấy key " + key + " -> lấy TID để đọc heap" : "không có key " + key));
    return steps;
  }

  Sim.register("pg-scan", {
    title: "PostgreSQL Scan: Seq / Index / Bitmap",
    hint: "Mô hình đơn giản hóa công thức cost_seqscan / cost_index / cost_bitmap_heap_scan với tham số mặc định (seq_page_cost 1, random_page_cost 4, cpu_tuple_cost 0.01, cpu_index_tuple_cost 0.005, cpu_operator_cost 0.0025): 100 row/page, 300 key/index page, một điều kiện, không có cache, không có planner statistics thật. Cây B-tree minh họa nhỏ (64 key, fan-out 4) chỉ để thấy đường đi.",
    mount: function (root, ui) {
      var c = Object.assign({}, DEF), tree = buildTree();
      var sN = ui.select("Số row", [10000, 100000, 1000000, 10000000].map(function (n) { return { value: String(n), label: n.toLocaleString("en-US") }; }), function (v) { c.n = +v; render(); });
      sN.input.value = "1000000";
      var sSel = ui.select("Selectivity (% row khớp)", [0.001, 0.01, 0.1, 1, 5, 20, 100].map(function (n) { return { value: String(n), label: n + "%" }; }), function (v) { c.sel = +v; render(); });
      sSel.input.value = "1";
      var rCorr = ui.range("Correlation (0..1)", { min: 0, max: 1, step: 0.1, value: 0 }, function (v) { c.corr = +v; render(); });
      var cIdx = ui.checkbox("Có index B-tree trên cột lọc", true, function (v) { c.idx = v; render(); });
      var rKey = ui.range("Key tìm trong cây minh họa", { min: 1, max: 70, step: 1, value: 42 }, function (v) { c.key = +v; render(); });
      var pc = ui.panel("Cost ước tính (đơn vị cost)"), pt = ui.panel("Đường đi B-tree");
      function render() {
        var r = costs(c), best = r.rows.reduce(function (a, b) { return b.cost < a.cost ? b : a; });
        pc.body.textContent = ""; pt.body.textContent = "";
        pc.body.appendChild(ui.el("div", { text: "Bảng " + r.T.toLocaleString("en-US") + " page, ~" + r.m.toLocaleString("en-US") + " row khớp." }));
        r.rows.forEach(function (x) {
          pc.body.appendChild(ui.el("div", { class: "sim-item " + (x === best ? "is-ok" : "is-muted"), text: (x === best ? "[CHỌN] " : "") + x.name + ": " + x.cost.toFixed(1) + " | " + x.why }));
        });
        if (!c.idx) pc.body.appendChild(ui.el("div", { text: "Không có index nên planner chỉ còn Seq Scan." }));
        descend(tree, c.key).forEach(function (s) { pt.body.appendChild(ui.el("div", { class: "sim-item", text: s })); });
        pt.body.appendChild(ui.el("div", { class: "is-muted", text: "Với bảng thật " + c.n.toLocaleString("en-US") + " row, cây cao khoảng " + Math.max(1, Math.ceil(Math.log(c.n) / Math.log(KEYS_PER_INDEX_PAGE))) + " tầng." }));
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sN, sSel, rCorr, cIdx, rKey));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pc.el, pt.el));
      render();
      return function () {
        c = Object.assign({}, DEF); sN.input.value = "1000000"; sSel.input.value = "1"; rCorr.sync(0); cIdx.input.checked = true; rKey.sync(42); render();
      };
    }
  });
})();
