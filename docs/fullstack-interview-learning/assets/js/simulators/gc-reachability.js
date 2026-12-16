(function () {
  "use strict";

  var ALL_NODES = ["Root", "A", "B", "C", "D", "E"];

  Sim.register("gc-reachability", {
    title: "Garbage Collection: Mark & Sweep (Reachability)",
    hint: "Thêm/xóa tham chiếu hoặc tạo cycle cô lập (D <-> E không có đường từ Root), rồi chạy Mark -> Sweep để thấy cycle vẫn bị thu hồi. Mô hình đơn giản hóa: tracing mark-sweep toàn phần; engine thật (V8) dùng GC theo thế hệ, incremental và concurrent, không đếm tham chiếu.",
    mount: function (root, ui) {
      var edges = [];
      var alive = {};
      var marked = {};
      var markDone = false;
      var fromVal = "Root";
      var toVal = "A";

      var fromSel = ui.select("Từ node:", ALL_NODES.map(function (n) { return { value: n, label: n }; }), function (v) { fromVal = v; });
      var toSel = ui.select("Tới object:", ["A", "B", "C", "D", "E"].map(function (n) { return { value: n, label: n }; }), function (v) { toVal = v; });

      var graphPanel = ui.panel("Đồ thị Object & Tham chiếu");
      var statusPanel = ui.panel("Trạng thái Mark / Sweep");
      var log = ui.log();

      function hasEdge(u, v) {
        for (var i = 0; i < edges.length; i++) {
          if (edges[i][0] === u && edges[i][1] === v) return i;
        }
        return -1;
      }

      function addEdge(u, v) {
        if (!alive[v] || (u !== "Root" && !alive[u])) {
          log.add("Không thể nối tới object đã bị Sweep.", "warn");
          return;
        }
        if (u === v) {
          log.add("Bỏ qua self-edge (chọn 2 node khác nhau).", "warn");
          return;
        }
        if (hasEdge(u, v) === -1) {
          edges.push([u, v]);
          markDone = false;
          marked = {};
          log.add("Thêm tham chiếu: " + u + " -> " + v, "info");
        }
        render();
      }

      function removeEdge(u, v) {
        var idx = hasEdge(u, v);
        if (idx !== -1) {
          edges.splice(idx, 1);
          markDone = false;
          marked = {};
          log.add("Xóa tham chiếu: " + u + " -/-> " + v, "warn");
        } else {
          log.add("Không có cạnh " + u + " -> " + v + " để xóa.", "muted");
        }
        render();
      }

      function makeIsolatedCycle() {
        alive.D = true;
        alive.E = true;
        edges = edges.filter(function (e) {
          return !(e[1] === "D" || e[1] === "E");
        });
        if (hasEdge("D", "E") === -1) edges.push(["D", "E"]);
        if (hasEdge("E", "D") === -1) edges.push(["E", "D"]);
        markDone = false;
        marked = {};
        log.add("Đã tạo cycle cô lập: D <-> E (refcount = 1 nhưng không có đường từ Root).", "warn");
        render();
      }

      function runMark() {
        marked = { Root: true };
        var queue = ["Root"];
        var order = [];
        while (queue.length > 0) {
          var cur = queue.shift();
          for (var i = 0; i < edges.length; i++) {
            if (edges[i][0] === cur) {
              var next = edges[i][1];
              if (alive[next] && !marked[next]) {
                marked[next] = true;
                queue.push(next);
                order.push(next);
              }
            }
          }
        }
        markDone = true;
        log.add("MARK xong: reachable từ Root = [" + (order.join(", ") || "không có") + "]", "ok");
        render();
      }

      function runSweep() {
        if (!markDone) runMark();
        var collected = [];
        var objs = ["A", "B", "C", "D", "E"];
        for (var i = 0; i < objs.length; i++) {
          var id = objs[i];
          if (alive[id] && !marked[id]) {
            alive[id] = false;
            collected.push(id);
          }
        }
        edges = edges.filter(function (e) {
          return (e[0] === "Root" || alive[e[0]]) && alive[e[1]];
        });
        markDone = false;
        marked = {};
        log.add(collected.length ? ("SWEEP thu hồi: [" + collected.join(", ") + "] (gồm cả cycle không nối Root!)") : "SWEEP: không có rác để thu hồi.", collected.length ? "warn" : "info");
        render();
      }

      function countRefs(id) {
        var c = 0;
        for (var i = 0; i < edges.length; i++) if (edges[i][1] === id) c++;
        return c;
      }

      function render() {
        graphPanel.body.textContent = "";
        for (var i = 0; i < edges.length; i++) {
          graphPanel.body.appendChild(ui.el("div", { class: "sim-item", text: edges[i][0] + "  --->  " + edges[i][1] }));
        }
        if (edges.length === 0) {
          graphPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "(Không còn tham chiếu nào)" }));
        }

        statusPanel.body.textContent = "";
        var objs = ["A", "B", "C", "D", "E"];
        for (var j = 0; j < objs.length; j++) {
          var id = objs[j];
          var refs = countRefs(id);
          var label = "";
          var cls = "sim-item";
          if (!alive[id]) {
            label = "[ĐÃ THU HỒI / FREED]";
            cls += " is-muted";
          } else if (markDone) {
            if (marked[id]) { label = "[MARKED - GIỮ]"; cls += " is-ok"; }
            else { label = "[UNREACHABLE - SẼ THU HỒI]"; cls += " is-bad"; }
          } else {
            label = "[ALIVE] (in-refs=" + refs + ")";
          }
          statusPanel.body.appendChild(ui.el("div", { class: cls, text: id + ": " + label }));
        }
      }

      function init() {
        alive = { A: true, B: true, C: true, D: true, E: true };
        edges = [["Root", "A"], ["A", "B"], ["B", "C"], ["Root", "D"], ["D", "E"], ["E", "D"]];
        marked = {};
        markDone = false;
        fromVal = "Root";
        toVal = "A";
        fromSel.input.value = "Root";
        toSel.input.value = "A";
        log.clear();
        log.add("Mặc định: Root->A->B->C và Root->D<->E. Thử xóa Root->D rồi Mark & Sweep!", "info");
        render();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, fromSel, toSel));
      root.appendChild(ui.controls([
        { label: "+ Thêm ref", kind: "ghost", onClick: function () { addEdge(fromVal, toVal); } },
        { label: "- Xóa ref", kind: "ghost", onClick: function () { removeEdge(fromVal, toVal); } },
        { label: "Cô lập cycle D<->E", kind: "ghost", onClick: makeIsolatedCycle },
        { label: "1. Mark", kind: "primary", onClick: runMark },
        { label: "2. Sweep", kind: "primary", onClick: runSweep }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, graphPanel.el, statusPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
