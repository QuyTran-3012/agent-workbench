(function () {
  "use strict";

  var MODES = {
    functional: { label: "Functional updater: setCount(c => c + 1), deps []", code: "setInterval(() => setCount(c => c + 1), 1000)" },
    ref: { label: "useRef: countRef.current, deps []", code: "setInterval(() => { countRef.current += 1; setCount(countRef.current); }, 1000)" },
    deps: { label: "Đủ dependency: [count] + cleanup clearInterval", code: "setInterval(() => setCount(count + 1), 1000) // effect chạy lại mỗi khi count đổi" }
  };
  var STALE_CODE = "setInterval(() => setCount(count + 1), 1000) // deps []: callback của render #1";

  // Mỗi "side" là một component: danh sách render (mỗi render có count riêng) + callback interval đang sống thuộc render nào.
  function makeSide(mode) {
    return { mode: mode, state: 0, renders: [{ n: 1, count: 0 }], cbRender: 1, ref: 0, effectRuns: 1 };
  }

  function commit(side, next) {
    if (Object.is(next, side.state)) return false; // setState cùng giá trị: React bail out, không render lại
    side.state = next;
    side.renders.push({ n: side.renders.length + 1, count: next });
    if (side.mode === "ref") side.ref = next;
    if (side.mode === "deps") { side.cbRender = side.renders.length; side.effectRuns += 1; }
    return true;
  }

  function tickSide(side) {
    var cb = side.renders[side.cbRender - 1]; // closure mà interval đang giữ
    var next;
    if (side.mode === "stale") next = cb.count + 1;
    else if (side.mode === "functional") next = side.state + 1;
    else if (side.mode === "ref") { side.ref += 1; next = side.ref; }
    else next = cb.count + 1;
    return { used: cb.count, next: next, rendered: commit(side, next) };
  }

  Sim.register("stale-closure", {
    title: "Stale Closure trong useEffect + setInterval (trước / sau)",
    hint: "Mô hình đơn giản hóa: mỗi nhịp interval được bấm tay (không có timer thật). Mỗi render có `count` riêng; callback interval chỉ thấy count của render đã tạo ra nó. Cột trái: deps [] (lỗi), cột phải: cách sửa bạn chọn.",
    mount: function (root, ui) {
      var fixMode = "functional", left, right, ticks = 0;
      var modeSel = ui.select("Cách sửa (cột phải):", [
        { value: "functional", label: MODES.functional.label },
        { value: "ref", label: MODES.ref.label },
        { value: "deps", label: MODES.deps.label }
      ], function (v) { fixMode = v; init(); });
      var leftPanel = ui.panel("TRƯỚC: deps [] (stale closure)");
      var rightPanel = ui.panel("SAU: cách sửa đã chọn");
      var log = ui.log();

      function tick() {
        ticks += 1;
        var a = tickSide(left), b = tickSide(right);
        log.add("Tick #" + ticks + " | trước: callback đọc count=" + a.used + " -> set " + a.next + (a.rendered ? "" : " (bằng state cũ, React bỏ qua render)") +
          " | sau: set " + b.next + (b.rendered ? "" : " (không đổi)"), a.next === b.next ? "ok" : "warn");
        render();
      }

      function userClick() {
        // người dùng bấm nút +1 ở UI: luôn là updater theo state mới nhất
        commit(left, left.state + 1); commit(right, right.state + 1);
        log.add("Người dùng bấm +1 trên UI: cả hai cột tăng, nhưng callback interval của cột trái vẫn giữ count=" + left.renders[0].count + ".", "info");
        render();
      }

      function renderSide(panel, side, code) {
        panel.body.textContent = "";
        var cb = side.renders[side.cbRender - 1];
        var usesClosure = side.mode === "stale" || side.mode === "deps";
        var stale = usesClosure && cb.count !== side.state;
        panel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: code }));
        panel.body.appendChild(ui.el("div", { class: "sim-item " + (stale ? "is-bad" : "is-ok") },
          ui.el("strong", { text: "UI hiện count = " + side.state + " (render #" + side.renders.length + ")" }),
          ui.el("div", { text: "Interval đang giữ closure của render #" + cb.n + " (count=" + cb.count + ")" + (!usesClosure ? " (callback không đọc closure, dùng updater/ref)" : stale ? " [STALE: lệch " + (side.state - cb.count) + "]" : " [khớp state]") }),
          ui.el("div", { class: "is-muted", text: "Effect đã chạy " + side.effectRuns + " lần" + (side.mode === "ref" ? " | ref.current=" + side.ref : "") })));
        side.renders.slice(-5).forEach(function (r) {
          panel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Render #" + r.n + ": count=" + r.count }));
        });
      }

      function render() {
        renderSide(leftPanel, left, STALE_CODE);
        renderSide(rightPanel, right, MODES[fixMode].code);
      }

      function init() {
        ticks = 0;
        left = makeSide("stale"); right = makeSide(fixMode);
        log.clear();
        log.add("Effect mount ở render #1 với count=0. Nhấn Tick: deps [] luôn tính 0 + 1 nên kẹt ở 1.", "info");
        render();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, modeSel));
      root.appendChild(ui.controls([
        { label: "Tick interval (+1 nhịp)", kind: "primary", onClick: tick },
        { label: "Tick x3", kind: "ghost", onClick: function () { tick(); tick(); tick(); } },
        { label: "Người dùng bấm +1", kind: "ghost", onClick: userClick }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, leftPanel.el, rightPanel.el));
      root.appendChild(log.el);
      init();

      return function reset() {
        fixMode = "functional"; modeSel.input.value = "functional";
        init();
      };
    }
  });
})();
