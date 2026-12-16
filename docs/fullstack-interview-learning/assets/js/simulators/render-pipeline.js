(function () {
  "use strict";
  var PROPS = [
    { value: "width", label: "width", layout: true, paint: true },
    { value: "top", label: "top (position: relative)", layout: true, paint: true },
    { value: "color", label: "color", layout: false, paint: true },
    { value: "background", label: "background-color", layout: false, paint: true },
    { value: "transform", label: "transform", layout: false, paint: "unlessLayer" },
    { value: "opacity", label: "opacity", layout: false, paint: "unlessLayer" }
  ];
  function engine() {
    var e = { dirty: { style: false, layout: false, paint: false, comp: false }, n: { style: 0, layout: 0, paint: 0, comp: 0, forced: 0 } };
    e.write = function (prop, layer) {
      var p = PROPS.filter(function (x) { return x.value === prop; })[0];
      e.dirty.style = true; e.dirty.comp = true;
      if (p.layout) e.dirty.layout = true;
      if (p.paint === true || (p.paint === "unlessLayer" && !layer)) e.dirty.paint = true;
    };
    e.read = function () { // offsetWidth buộc style + layout phải mới
      if (e.dirty.layout) { e.n.forced++; e.n.layout++; e.dirty.layout = false; }
      if (e.dirty.style) { e.n.style++; e.dirty.style = false; }
    };
    e.frame = function () {
      ["style", "layout", "paint", "comp"].forEach(function (k) { if (e.dirty[k]) { e.n[k]++; e.dirty[k] = false; } });
    };
    return e;
  }
  function loop(mode, N) {
    var e = engine(), i;
    if (mode === "thrash") for (i = 0; i < N; i++) { e.write("width"); e.read(); }
    else { for (i = 0; i < N; i++) e.read(); for (i = 0; i < N; i++) e.write("width"); }
    e.frame();
    return e.n;
  }

  Sim.register("render-pipeline", {
    title: "Browser Render Pipeline và Layout Thrashing",
    hint: "Mô hình đơn giản hóa kiểu Chrome: mỗi frame chạy Style, Layout, Paint, Composite khi có cờ dirty; đọc offsetWidth khi layout đang dirty sẽ chạy layout đồng bộ (forced layout). Kết quả thật phụ thuộc layer promotion (will-change, animation) và từng trình duyệt; transform/opacity chỉ bỏ qua Paint khi phần tử đã có layer riêng.",
    mount: function (root, ui) {
      var prop = "width", layer = false, N = 10, e, log = ui.log();
      var sProp = ui.select("Thuộc tính CSS", PROPS, function (v) { prop = v; });
      var cLayer = ui.checkbox("Phần tử đã có layer riêng (will-change/animation)", false, function (v) { layer = v; });
      var rN = ui.range("N (số vòng đọc/ghi)", { min: 1, max: 50, step: 1, value: 10 }, function (v) { N = v; render(); });
      var pState = ui.panel("Trạng thái frame hiện tại"), pLoop = ui.panel("Layout thrashing");
      function names() { var d = e.dirty; return [d.style && "Style", d.layout && "Layout", d.paint && "Paint", d.comp && "Composite"].filter(Boolean).join(" -> ") || "(không có gì)"; }
      function render() {
        pState.body.textContent = ""; pLoop.body.textContent = "";
        pState.body.appendChild(ui.el("div", { class: "sim-item " + (e.dirty.layout ? "is-bad" : "is-ok"), text: "Giai đoạn đang chờ chạy ở frame kế: " + names() }));
        pState.body.appendChild(ui.el("div", { text: "Đã chạy: Style " + e.n.style + ", Layout " + e.n.layout + ", Paint " + e.n.paint + ", Composite " + e.n.comp + " | forced layout: " + e.n.forced }));
        var a = loop("thrash", N), b = loop("batch", N);
        pLoop.body.appendChild(ui.el("div", { class: "sim-item is-bad", text: "Xen kẽ ghi width + đọc offsetWidth x" + N + ": " + a.layout + " lần layout, " + a.forced + " forced layout" }));
        pLoop.body.appendChild(ui.el("div", { class: "sim-item is-ok", text: "Gom batch (đọc hết rồi ghi hết) x" + N + ": " + b.layout + " lần layout, " + b.forced + " forced layout" }));
        pLoop.body.appendChild(ui.el("div", { class: "is-muted", text: "Mỗi forced layout phải tính lại hình học của cả cây bị ảnh hưởng nên chi phí tăng theo N." }));
      }
      function act(text, fn, kind) { fn(); log.add(text + " -> chờ: " + names() + " | forced=" + e.n.forced, kind || "info"); render(); }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sProp, cLayer, rN));
      root.appendChild(ui.controls([
        { label: "Ghi thuộc tính", kind: "primary", onClick: function () { act("Ghi " + prop + (layer ? " (có layer)" : ""), function () { e.write(prop, layer); }); } },
        { label: "Đọc offsetWidth", kind: "ghost", onClick: function () { var f = e.n.forced; act("Đọc offsetWidth", e.read, e.n.forced > f ? "warn" : "info"); } },
        { label: "Kết thúc frame", kind: "ghost", onClick: function () { act("Frame kết thúc, chạy các stage dirty", e.frame, "ok"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pState.el, pLoop.el));
      root.appendChild(log.el);
      e = engine(); render();
      return function () { e = engine(); prop = "width"; layer = false; N = 10; sProp.input.value = "width"; cLayer.input.checked = false; rN.sync(10); log.clear(); render(); };
    }
  });
})();
