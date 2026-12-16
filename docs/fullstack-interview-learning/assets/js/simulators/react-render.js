(function () {
  "use strict";

  Sim.register("react-render", {
    title: "React Render -> Reconciliation -> Commit",
    hint: "Kích hoạt setState ở một node, bật/tắt React.memo và props ổn định/tạo mới mỗi render. Mô hình đơn giản hóa: cây 5 component cố định, chỉ node có state đổi là node có output (DOM) khác đi; các node còn lại render lại nhưng reconcile ra cùng kết quả nên không chạm DOM.",
    mount: function (root, ui) {
      var chartMemo = false;
      var headerMemo = false;
      var stableProps = true;
      var appCount = 0;
      var dashFilter = "all";
      var chartZoom = 1;
      var renderNum = 0;
      var lastResults = {};

      var memoChartChk = ui.checkbox("React.memo(Chart)", false, function (v) { chartMemo = v; clearCycle(); });
      var memoHeaderChk = ui.checkbox("React.memo(Header)", false, function (v) { headerMemo = v; clearCycle(); });
      var stableChk = ui.checkbox("Props ổn định (useMemo/hằng số cho Chart)", true, function (v) { stableProps = v; clearCycle(); });

      var treePanel = ui.panel("Cây Component (Render / Reconcile / Commit)");
      var phasePanel = ui.panel("Tóm tắt 3 pha gần nhất");
      var log = ui.log();

      function clearCycle() {
        lastResults = {};
        renderTree();
      }

      function computeCycle(triggerNode) {
        renderNum += 1;
        var res = {};
        var ran = [];
        var skipped = [];
        var domChanged = [];

        function evalNode(name, isTarget, parentRendered, usesMemo, propsEqual, domChangedHere) {
          if (!isTarget && !parentRendered) {
            res[name] = { status: "KHÔNG CHẠM (cha không render)", cls: "is-muted", phase: "Idle" };
            return false;
          }
          if (!isTarget && usesMemo && propsEqual) {
            res[name] = { status: "SKIP (React.memo: props bằng nhau theo Object.is)", cls: "is-ok", phase: "Skipped" };
            skipped.push(name);
            return false;
          }
          ran.push(name);
          var reason = isTarget ? "state thay đổi" : (usesMemo ? "memo MISS (prop đổi tham chiếu)" : "cha render (không có memo)");
          if (domChangedHere) {
            domChanged.push(name);
            res[name] = { status: "RENDER (" + reason + ") -> COMMIT DOM đổi", cls: "is-bad", phase: "Commit DOM" };
          } else {
            res[name] = { status: "RENDER (" + reason + ") -> Reconcile giống cũ (0 DOM commit)", cls: "is-active", phase: "No DOM Diff" };
          }
          return true;
        }

        var appRan = evalNode("App", triggerNode === "App", false, false, true, triggerNode === "App");
        evalNode("Header", false, appRan, headerMemo, true, false);
        var dashRan = evalNode("Dashboard", triggerNode === "Dashboard", appRan, false, true, triggerNode === "Dashboard");
        var chartPropsEq = stableProps && triggerNode !== "Chart";
        evalNode("Chart", triggerNode === "Chart", dashRan, chartMemo, chartPropsEq, triggerNode === "Chart");
        evalNode("Sidebar", false, dashRan, false, true, false);

        lastResults = res;
        log.add("Render #" + renderNum + " từ " + triggerNode + ": Render=[" + ran.join(", ") + "], MemoSkip=[" + (skipped.join(", ") || "không") + "], DOMCommit=[" + (domChanged.join(", ") || "0 node") + "]", "info");
        renderTree(ran, skipped, domChanged);
      }

      function renderTree(ran, skipped, domChanged) {
        treePanel.body.textContent = "";
        var nodes = [
          { name: "App", indent: "", info: "state count=" + appCount },
          { name: "Header", indent: "  ├─ ", info: "memo=" + headerMemo + ", props tĩnh" },
          { name: "Dashboard", indent: "  └─ ", info: "state filter=" + dashFilter },
          { name: "Chart", indent: "      ├─ ", info: "zoom=" + chartZoom + ", memo=" + chartMemo + ", props=" + (stableProps ? "ổn định" : "tạo mới mỗi render") },
          { name: "Sidebar", indent: "      └─ ", info: "không memo, props tĩnh" }
        ];
        for (var i = 0; i < nodes.length; i++) {
          var n = nodes[i];
          var r = lastResults[n.name] || { status: "Mount ban đầu", cls: "" };
          treePanel.body.appendChild(ui.el("div", { class: "sim-item " + r.cls },
            ui.el("strong", { text: n.indent + "<" + n.name + "> (" + n.info + ")" }),
            ui.el("div", { class: "is-muted", text: n.indent + "   " + r.status })
          ));
        }

        phasePanel.body.textContent = "";
        if (!ran) {
          phasePanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Nhấn setState trên một node để chạy 3 pha." }));
          return;
        }
        phasePanel.body.appendChild(ui.el("div", { class: "sim-item is-active", text: "1. Render Phase (gọi hàm): " + ran.join(", ") }));
        phasePanel.body.appendChild(ui.el("div", { class: "sim-item is-ok", text: "2. Bỏ qua nhờ React.memo: " + (skipped.join(", ") || "(không có)") }));
        phasePanel.body.appendChild(ui.el("div", { class: "sim-item " + (domChanged.length ? "is-bad" : "is-muted"), text: "3. Commit Phase (đổi DOM thật): " + (domChanged.join(", ") || "0 node (DOM giữ nguyên)") }));
      }

      function init() {
        chartMemo = false;
        headerMemo = false;
        stableProps = true;
        appCount = 0;
        dashFilter = "all";
        chartZoom = 1;
        renderNum = 0;
        lastResults = {};
        memoChartChk.input.checked = false;
        memoHeaderChk.input.checked = false;
        stableChk.input.checked = true;
        log.clear();
        log.add("Thử setState(App) khi Chart chưa memo -> cả cây render dù chỉ state App đổi.", "info");
        renderTree();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, memoChartChk, memoHeaderChk, stableChk));
      root.appendChild(ui.controls([
        { label: "setState ở App", kind: "primary", onClick: function () { appCount += 1; computeCycle("App"); } },
        { label: "setState ở Dashboard", kind: "ghost", onClick: function () { dashFilter = dashFilter === "all" ? "active" : "all"; computeCycle("Dashboard"); } },
        { label: "setState ở Chart", kind: "ghost", onClick: function () { chartZoom += 1; computeCycle("Chart"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, treePanel.el, phasePanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
