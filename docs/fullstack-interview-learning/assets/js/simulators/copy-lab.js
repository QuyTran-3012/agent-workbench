(function () {
  "use strict";

  function makeSource(includeFn) {
    var obj = {
      name: "An",
      meta: { role: "dev", tags: ["js"] },
      createdAt: new Date(2025, 0, 15, 10, 0, 0),
      scores: new Map([["js", 9]])
    };
    if (includeFn) {
      obj.greet = function () { return "hi"; };
    }
    return obj;
  }

  function describeVal(v) {
    if (v === undefined) return "undefined (bị mất!)";
    if (typeof v === "function") return "function()";
    if (v instanceof Date) return "Date(" + v.getFullYear() + ")";
    if (v instanceof Map) return "Map(js=" + v.get("js") + ")";
    if (typeof v === "string") return '"' + v + '"';
    if (v && typeof v === "object") return JSON.stringify(v);
    return String(v);
  }

  Sim.register("copy-lab", {
    title: "Shallow vs Deep Copy Lab (API thật)",
    hint: "Chạy API thật (gán, spread, JSON round-trip, structuredClone) rồi sửa nested value trên bản sao để xem bản gốc có bị đổi theo không.",
    mount: function (root, ui) {
      var method = "spread";
      var includeFn = true;
      var src = null;
      var copy = null;
      var cloneErr = null;

      var methodSel = ui.select("Phương pháp copy:", [
        { value: "assign", label: "Gán trực tiếp (const copy = src)" },
        { value: "spread", label: "Object spread ({ ...src })" },
        { value: "json", label: "JSON.parse(JSON.stringify(src))" },
        { value: "structured", label: "structuredClone(src)" }
      ], function (v) { method = v; rebuildCopy(); });

      var fnToggle = ui.checkbox("Object nguồn có thuộc tính function", true, function (checked) {
        includeFn = checked;
        rebuildCopy();
      });

      var srcPanel = ui.panel("Source (src)");
      var copyPanel = ui.panel("Copy (copy)");
      var log = ui.log();

      function rebuildCopy() {
        src = makeSource(includeFn);
        copy = null;
        cloneErr = null;
        try {
          if (method === "assign") {
            copy = src;
          } else if (method === "spread") {
            copy = { ...src };
          } else if (method === "json") {
            copy = JSON.parse(JSON.stringify(src));
          } else if (method === "structured") {
            copy = structuredClone(src);
          }
          log.add("Đã tạo bản sao bằng '" + method + "' (includeFn=" + includeFn + ").", "ok");
        } catch (err) {
          cloneErr = (err.name ? err.name + ": " : "") + err.message;
          log.add("Lỗi khi copy: " + cloneErr, "error");
        }
        render();
      }

      function mutate(kind) {
        if (!copy) {
          log.add("Chưa có bản copy (copy bị lỗi DataCloneError) -> hãy bỏ chọn function để thử structuredClone.", "warn");
          return;
        }
        if (kind === "name") {
          copy.name = copy.name === "An" ? "Bình" : "An";
          log.add("Đổi copy.name = " + copy.name, "info");
        } else if (kind === "role") {
          copy.meta.role = copy.meta.role === "dev" ? "lead" : "dev";
          log.add("Đổi nested copy.meta.role = " + copy.meta.role, "info");
        } else if (kind === "map") {
          if (copy.scores instanceof Map) {
            copy.scores.set("js", copy.scores.get("js") === 9 ? 10 : 9);
            log.add("Đổi copy.scores.set('js', " + copy.scores.get("js") + ")", "info");
          } else {
            copy.scores.js = 10;
            log.add("copy.scores không còn là Map (JSON biến thành {})!", "warn");
          }
        } else if (kind === "date") {
          if (copy.createdAt instanceof Date) {
            copy.createdAt.setFullYear(copy.createdAt.getFullYear() === 2025 ? 2030 : 2025);
            log.add("Đổi copy.createdAt.setFullYear(" + copy.createdAt.getFullYear() + ")", "info");
          } else {
            log.add("copy.createdAt là string '" + copy.createdAt + "', không gọi được .setFullYear()!", "warn");
          }
        }
        render();
      }

      function renderObject(panel, obj, compareWith) {
        panel.body.textContent = "";
        if (!obj) {
          panel.body.appendChild(ui.el("div", { class: "sim-item is-bad", text: "[LỖI] " + (cloneErr || "Không có object") }));
          return;
        }
        var keys = ["name", "meta", "createdAt", "scores", "greet"];
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (k === "greet" && !includeFn) continue;
          var val = obj[k];
          var shared = compareWith && val && typeof val === "object" && val === compareWith[k];
          var cls = "sim-item";
          var tag = "";
          if (compareWith) {
            if (val === undefined) { cls += " is-bad"; tag = " [MẤT]"; }
            else if (k === "createdAt" && !(val instanceof Date)) { cls += " is-bad"; tag = " [THÀNH STRING]"; }
            else if (k === "scores" && !(val instanceof Map)) { cls += " is-bad"; tag = " [MẤT MAP]"; }
            else if (shared) { cls += " is-active"; tag = " [CHUNG THAM CHIẾU]"; }
            else if (typeof val === "object") { cls += " is-ok"; tag = " [THAM CHIẾU RIÊNG]"; }
          }
          panel.body.appendChild(ui.el("div", {
            class: cls,
            text: k + ": " + describeVal(val) + tag
          }));
        }
      }

      function render() {
        renderObject(srcPanel, src, null);
        renderObject(copyPanel, copy, src);
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, methodSel, fnToggle));
      root.appendChild(ui.controls([
        { label: "Đổi copy.name", kind: "ghost", onClick: function () { mutate("name"); } },
        { label: "Đổi copy.meta.role", kind: "primary", onClick: function () { mutate("role"); } },
        { label: "Đổi copy.scores (Map)", kind: "ghost", onClick: function () { mutate("map"); } },
        { label: "Đổi copy.createdAt (Date)", kind: "ghost", onClick: function () { mutate("date"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, srcPanel.el, copyPanel.el));
      root.appendChild(log.el);
      rebuildCopy();

      return function reset() {
        method = "spread";
        includeFn = true;
        methodSel.input.value = "spread";
        fnToggle.input.checked = true;
        log.clear();
        rebuildCopy();
      };
    }
  });
})();
