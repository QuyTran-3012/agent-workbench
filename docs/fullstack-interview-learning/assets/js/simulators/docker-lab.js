(function () {
  "use strict";
  var ORDERS = {
    good: [["FROM node:22-alpine", []], ["WORKDIR /app", []], ["COPY package*.json ./", ["pkg"]], ["RUN npm ci", [], 40], ["COPY . .", ["pkg", "src"]], ["RUN npm run build", [], 12]],
    bad: [["FROM node:22-alpine", []], ["WORKDIR /app", []], ["COPY . .", ["pkg", "src"]], ["RUN npm ci", [], 40], ["RUN npm run build", [], 12]]
  };
  function build(order, files, cache) {
    var parent = "";
    return ORDERS[order].map(function (l) {
      var key = parent + "|" + l[0] + "|" + l[1].map(function (f) { return f + files[f]; }).join(",");
      var hit = !!cache[key];
      cache[key] = true; parent = key; // key của layer sau phụ thuộc layer trước nên một MISS kéo theo mọi layer sau
      return { text: l[0], hit: hit, sec: hit ? 0 : (l[2] || 1) };
    });
  }

  Sim.register("docker-lab", {
    title: "Docker: layer cache, volume và Compose network",
    hint: "Mô hình đơn giản hóa: cache key = lệnh + nội dung file được COPY + layer cha; thời gian build là số giả định; COPY . . coi như gồm cả package.json và src. Trong Compose, mỗi service có network namespace riêng: localhost là chính container đó, các service trên cùng network gọi nhau bằng tên service qua DNS của Docker.",
    mount: function (root, ui) {
      var order, files, cache, last, ctr, vol, data, host, sameNet;
      var sOrder = ui.select("Thứ tự Dockerfile", [{ value: "good", label: "Tối ưu: COPY package*.json rồi mới npm ci" }, { value: "bad", label: "Kém: COPY . . rồi npm ci" }], function (v) { order = v; last = null; render(); });
      var cVol = ui.checkbox("Mount volume vào /data", false, function (v) { vol = v; render(); });
      var sHost = ui.select("web kết nối database tới", ["localhost", "127.0.0.1", "db"].map(function (h) { return { value: h, label: h }; }), function (v) { host = v; render(); });
      var cNet = ui.checkbox("web và db cùng network Compose", true, function (v) { sameNet = v; render(); });
      var pB = ui.panel("docker build"), pC = ui.panel("Container và dữ liệu"), pN = ui.panel("Compose network");
      function init() { order = "good"; files = { pkg: 1, src: 1 }; cache = {}; last = null; ctr = null; vol = false; data = { volume: [] }; host = "localhost"; sameNet = true; }
      function render() {
        [pB, pC, pN].forEach(function (p) { p.body.textContent = ""; });
        pB.body.appendChild(ui.el("div", { text: "Phiên bản file: package.json v" + files.pkg + ", src v" + files.src }));
        if (!last) pB.body.appendChild(ui.el("div", { class: "is-muted", text: "Chưa build. Các lệnh: " + ORDERS[order].map(function (l) { return l[0]; }).join(" / ") }));
        else {
          last.forEach(function (l) { pB.body.appendChild(ui.el("div", { class: "sim-item " + (l.hit ? "is-ok" : "is-bad"), text: (l.hit ? "[CACHED] " : "[MISS] ") + l.text + " (" + l.sec + "s)" })); });
          pB.body.appendChild(ui.el("div", { class: "sim-item", text: "Tổng thời gian: " + last.reduce(function (a, l) { return a + l.sec; }, 0) + "s" }));
        }
        pC.body.appendChild(ui.el("div", { class: "sim-item " + (ctr ? "is-ok" : "is-muted"), text: ctr ? "Container đang chạy (volume: " + (ctr.vol ? "có" : "không") + ")" : "Không có container" }));
        var seen = ctr ? (ctr.vol ? data.volume : ctr.layer) : [];
        pC.body.appendChild(ui.el("div", { text: "Dữ liệu /data trong container: " + (seen.length ? seen.join(", ") : "(trống)") }));
        pC.body.appendChild(ui.el("div", { class: "is-muted", text: "Volume trên host: " + (data.volume.length ? data.volume.join(", ") : "(trống)") }));
        var res = !sameNet && host === "db" ? "getaddrinfo ENOTFOUND db (khác network nên DNS không phân giải được)" : host === "db" ? "OK: kết nối db:5432 qua DNS của Docker" : "ECONNREFUSED " + (host === "localhost" ? "localhost" : host) + ":5432 (" + host + " là chính container web, ở đó không có Postgres)";
        pN.body.appendChild(ui.el("div", { class: "sim-item " + (res.indexOf("OK") === 0 ? "is-ok" : "is-bad"), text: "web -> " + host + ":5432: " + res }));
      }
      var writes = 0;
      root.appendChild(ui.el("div", { class: "sim-controls" }, sOrder, cVol, sHost, cNet));
      root.appendChild(ui.controls([
        { label: "docker build", kind: "primary", onClick: function () { last = build(order, files, cache); render(); } },
        { label: "Sửa package.json", kind: "ghost", onClick: function () { files.pkg++; render(); } },
        { label: "Sửa src", kind: "ghost", onClick: function () { files.src++; render(); } },
        { label: "docker run", kind: "ghost", onClick: function () { if (!ctr) ctr = { vol: vol, layer: [] }; render(); } },
        { label: "Ghi 1 bản ghi vào /data", kind: "ghost", onClick: function () { if (ctr) { writes++; (ctr.vol ? data.volume : ctr.layer).push("rec" + writes); } render(); } },
        { label: "docker rm -f", kind: "ghost", onClick: function () { ctr = null; render(); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pB.el, pC.el, pN.el));
      init(); render();
      return function () { init(); writes = 0; sOrder.input.value = "good"; cVol.input.checked = false; sHost.input.value = "localhost"; cNet.input.checked = true; render(); };
    }
  });
})();
