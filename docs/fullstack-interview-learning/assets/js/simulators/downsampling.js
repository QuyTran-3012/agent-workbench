(function () {
  "use strict";
  var W = 600, H = 160, NS = "http://www.w3.org/2000/svg";

  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function series(n) {
    var r = rng(12345), y = new Array(n), i;
    for (i = 0; i < n; i++) y[i] = Math.sin(i / n * 18) + 0.4 * Math.sin(i / n * 130) + (r() - 0.5) * 0.5;
    var spikes = [{ i: Math.floor(n * 0.23), v: 5 }, { i: Math.floor(n * 0.51), v: -5 }, { i: Math.floor(n * 0.8) + 1, v: 4.5 }];
    spikes.forEach(function (s) { y[s.i] = s.v; });
    return { y: y, spikes: spikes };
  }
  function nth(y, target) { var step = Math.ceil(y.length / target), idx = []; for (var i = 0; i < y.length; i += step) idx.push(i); return idx; }
  function minmax(y, target) {
    var b = Math.max(1, Math.floor(target / 2)), size = y.length / b, idx = [];
    for (var k = 0; k < b; k++) {
      var s = Math.floor(k * size), e = Math.min(y.length, Math.floor((k + 1) * size)), lo = s, hi = s;
      for (var i = s; i < e; i++) { if (y[i] < y[lo]) lo = i; if (y[i] > y[hi]) hi = i; }
      idx.push.apply(idx, lo === hi ? [lo] : lo < hi ? [lo, hi] : [hi, lo]);
    }
    return idx;
  }
  function lttb(y, target) {
    var n = y.length;
    if (target >= n || target < 3) return y.map(function (_, i) { return i; });
    var idx = [0], a = 0, size = (n - 2) / (target - 2);
    for (var k = 0; k < target - 2; k++) {
      var ns = Math.floor((k + 1) * size) + 1, ne = Math.min(Math.floor((k + 2) * size) + 1, n), ax = 0, ay = 0;
      for (var j = ns; j < ne; j++) { ax += j; ay += y[j]; }
      ax /= (ne - ns); ay /= (ne - ns);
      var bs = Math.floor(k * size) + 1, be = Math.floor((k + 1) * size) + 1, best = -1, pick = bs;
      for (var i = bs; i < be; i++) {
        var area = Math.abs((a - ax) * (y[i] - y[a]) - (a - i) * (ay - y[a]));
        if (area > best) { best = area; pick = i; }
      }
      idx.push(pick); a = pick;
    }
    idx.push(n - 1);
    return idx;
  }

  Sim.register("downsampling", {
    title: "Downsampling chuỗi thời gian",
    hint: "Mô hình đơn giản hóa: chuỗi giả lập có seed cố định (sóng sin + nhiễu) và 3 điểm bất thường được gài sẵn; 'giữ' nghĩa là chỉ số của điểm đó nằm trong tập điểm được vẽ. Min-max chia bucket đều và giữ min/max mỗi bucket; LTTB chọn điểm tạo tam giác lớn nhất (bản gốc của Sveinn Steinarsson); every-nth chỉ lấy mỗi n điểm.",
    mount: function (root, ui) {
      var n = 10000, method = "lttb", target = 300, data = series(n);
      var sN = ui.select("Số điểm gốc", [1000, 5000, 10000, 50000].map(function (v) { return { value: String(v), label: v.toLocaleString("en-US") }; }), function (v) { n = +v; data = series(n); render(); });
      sN.input.value = "10000";
      var sM = ui.select("Thuật toán", [{ value: "none", label: "Không downsample" }, { value: "nth", label: "Every-nth" }, { value: "minmax", label: "Min-max theo bucket" }, { value: "lttb", label: "LTTB" }], function (v) { method = v; render(); });
      sM.input.value = "lttb";
      var rT = ui.range("Số điểm đích", { min: 50, max: 1000, step: 50, value: 300 }, function (v) { target = v; render(); });
      var svgBox = ui.el("div"), info = ui.panel("Kết quả");
      function render() {
        var y = data.y, idx = method === "none" ? y.map(function (_, i) { return i; }) : method === "nth" ? nth(y, target) : method === "minmax" ? minmax(y, target) : lttb(y, target);
        var set = {}; idx.forEach(function (i) { set[i] = true; });
        var lo = -6, hi = 6, px = function (i) { return (i / (n - 1) * W).toFixed(1); }, py = function (v) { return ((hi - v) / (hi - lo) * H).toFixed(1); };
        var svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("role", "img"); svg.setAttribute("style", "width:100%;height:auto;max-width:100%");
        svg.setAttribute("aria-label", "Biểu đồ " + idx.length + " điểm");
        var line = document.createElementNS(NS, "polyline");
        line.setAttribute("points", idx.map(function (i) { return px(i) + "," + py(y[i]); }).join(" "));
        line.setAttribute("fill", "none"); line.setAttribute("stroke", "currentColor"); line.setAttribute("stroke-width", "1");
        svg.appendChild(line);
        data.spikes.forEach(function (s) {
          var c = document.createElementNS(NS, "circle");
          c.setAttribute("cx", px(s.i)); c.setAttribute("cy", py(s.v)); c.setAttribute("r", 4); c.setAttribute("fill", "none");
          c.setAttribute("stroke", set[s.i] ? "#16a34a" : "#dc2626"); c.setAttribute("stroke-width", "2");
          svg.appendChild(c);
        });
        svgBox.textContent = ""; svgBox.appendChild(svg);
        info.body.textContent = "";
        info.body.appendChild(ui.el("div", { text: "Điểm vẽ: " + idx.length.toLocaleString("en-US") + " / " + n.toLocaleString("en-US") + " (" + (idx.length / n * 100).toFixed(1) + "%)" }));
        data.spikes.forEach(function (s, k) {
          info.body.appendChild(ui.el("div", { class: "sim-item " + (set[s.i] ? "is-ok" : "is-bad"), text: "Điểm bất thường #" + (k + 1) + " (chỉ số " + s.i + ", giá trị " + s.v + "): " + (set[s.i] ? "GIỮ (vòng xanh)" : "MẤT (vòng đỏ, đường vẽ không còn đỉnh này)") }));
        });
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sN, sM, rT));
      root.appendChild(svgBox); root.appendChild(info.el);
      render();
      return function () { n = 10000; method = "lttb"; target = 300; data = series(n); sN.input.value = "10000"; sM.input.value = "lttb"; rT.sync(300); render(); };
    }
  });
})();
