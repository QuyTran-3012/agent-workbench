(function () {
  "use strict";

  var CODE_LINES = [
    "const x = 'global-x'; const onlyGlobal = 42;",
    "function helper() { return x; } // ĐỊNH NGHĨA ở Global",
    "function outer() {",
    "  const x = 'outer-x'; const y = 'outer-y';",
    "  function inner() {",
    "    const z = 'inner-z';",
    "    // thử gọi helper() và tra biến tại đây",
    "  }",
    "}"
  ];

  var SCOPES = {
    global: { label: "Global Scope", parent: null, line: 0, vars: { x: "'global-x'", onlyGlobal: "42", helper: "fn()", outer: "fn()" } },
    helper: { label: "helper() (định nghĩa ở Global, gọi từ inner)", parent: "global", line: 1, vars: {} },
    outer: { label: "outer() (định nghĩa ở Global)", parent: "global", line: 3, vars: { x: "'outer-x'", y: "'outer-y'", inner: "fn()" } },
    inner: { label: "inner() (định nghĩa trong outer)", parent: "outer", line: 5, vars: { z: "'inner-z'" } }
  };

  Sim.register("scope-chain", {
    title: "Lexical Scope Chain Lookup",
    hint: "Chọn biến và scope bắt đầu, nhấn Step để theo dõi [[OuterEnv]] theo nơi hàm ĐƯỢC ĐỊNH NGHĨA (lexical), không phải nơi gọi.",
    mount: function (root, ui) {
      var varName = "x";
      var startScope = "inner";
      var visited = [];
      var foundAt = null;
      var failed = false;
      var cursor = null;

      var varSel = ui.select("Tìm biến:", [
        { value: "x", label: "x (shadowed ở outer & global)" },
        { value: "y", label: "y (ở outer)" },
        { value: "z", label: "z (chỉ ở inner)" },
        { value: "onlyGlobal", label: "onlyGlobal (ở global)" },
        { value: "missingVar", label: "missingVar (không tồn tại)" }
      ], function (v) { varName = v; resetLookup(); });

      var scopeSel = ui.select("Scope bắt đầu:", [
        { value: "inner", label: "inner()" },
        { value: "helper", label: "helper() — gọi từ inner()" },
        { value: "outer", label: "outer()" },
        { value: "global", label: "global" }
      ], function (v) { startScope = v; resetLookup(); });

      var codeView = ui.code(CODE_LINES);
      var chainPanel = ui.panel("Chuỗi Lexical Environment");
      var log = ui.log();

      function resetLookup() {
        visited = [];
        foundAt = null;
        failed = false;
        cursor = startScope;
        log.clear();
        if (startScope === "helper") {
          log.add("Lưu ý: helper() được GỌI trong inner(), nhưng [[OuterEnv]] trỏ về Global (nơi định nghĩa).", "warn");
        }
        render();
      }

      function step() {
        if (foundAt || failed) return;
        var sc = SCOPES[cursor];
        visited.push(cursor);
        if (Object.prototype.hasOwnProperty.call(sc.vars, varName)) {
          foundAt = cursor;
          var shadowed = hasOuterShadow(sc.parent, varName);
          log.add("Tìm thấy '" + varName + "' = " + sc.vars[varName] + " trong " + sc.label + (shadowed ? " (đã SHADOW biến cùng tên ở outer)" : ""), "ok");
        } else if (sc.parent) {
          log.add("Không có '" + varName + "' ở " + sc.label + " -> đi theo [[OuterEnv]] sang " + SCOPES[sc.parent].label, "info");
          cursor = sc.parent;
        } else {
          failed = true;
          log.add("[[OuterEnv]] === null: ReferenceError: " + varName + " is not defined", "error");
        }
        render();
      }

      function hasOuterShadow(parentId, name) {
        var p = parentId;
        while (p) {
          if (Object.prototype.hasOwnProperty.call(SCOPES[p].vars, name)) return true;
          p = SCOPES[p].parent;
        }
        return false;
      }

      function runAll() {
        while (!foundAt && !failed) step();
      }

      function chainIds() {
        var out = [], p = startScope;
        while (p) { out.push(p); p = SCOPES[p].parent; }
        return out;
      }

      function render() {
        var activeLine = cursor ? SCOPES[cursor].line : -1;
        if (foundAt) activeLine = SCOPES[foundAt].line;
        codeView.highlight(activeLine);

        chainPanel.body.textContent = "";
        var order = ["inner", "outer", "helper", "global"];
        for (var i = 0; i < order.length; i++) {
          var id = order[i];
          var sc = SCOPES[id];
          var isVisited = visited.indexOf(id) !== -1;
          var isFound = foundAt === id;
          var isNext = !foundAt && !failed && cursor === id;
          var skippedByLexical = chainIds().indexOf(id) === -1;

          var badge = "[CHƯA TRA]";
          var cls = "sim-item";
          if (isFound) { badge = "[TÌM THẤY]"; cls += " is-ok"; }
          else if (failed && id === "global") { badge = "[ReferenceError]"; cls += " is-bad"; }
          else if (isNext) { badge = "[ĐANG TRA]"; cls += " is-active"; }
          else if (skippedByLexical) { badge = "[NGOÀI CHUỖI TỪ SCOPE BẮT ĐẦU]"; cls += " is-muted"; }
          else if (isVisited) { badge = "[KHÔNG CÓ -> LÊN OUTER]"; cls += " is-muted"; }

          var varsText = Object.keys(sc.vars).map(function (k) {
            return k + ": " + sc.vars[k];
          }).join(", ") || "(trống)";

          var box = ui.el("div", { class: cls },
            ui.el("strong", { text: badge + " " + sc.label }),
            ui.el("div", { class: "is-muted", text: "[[OuterEnv]] -> " + (sc.parent || "null") + " | Biến: " + varsText })
          );
          chainPanel.body.appendChild(box);
        }
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, varSel, scopeSel));
      root.appendChild(ui.controls([
        { label: "Step Lookup", kind: "primary", onClick: step },
        { label: "Run hết", kind: "ghost", onClick: runAll }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, codeView.el, chainPanel.el));
      root.appendChild(log.el);
      resetLookup();

      return function reset() {
        varName = "x";
        startScope = "inner";
        varSel.input.value = "x";
        scopeSel.input.value = "inner";
        resetLookup();
      };
    }
  });
})();
