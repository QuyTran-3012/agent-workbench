(function () {
  "use strict";

  var ALL_TYPES = [
    { id: "string", label: "string" },
    { id: "number", label: "number" },
    { id: "null", label: "null" },
    { id: "circle", label: "{ kind: 'circle', radius: number }" },
    { id: "square", label: "{ kind: 'square', side: number }" }
  ];

  // Mỗi guard là một vị từ chạy trên từng thành viên union: t/f = nhánh TRUE/FALSE còn có thể xảy ra với thành viên đó.
  var OBJ = { circle: 1, square: 1 };
  function typeofIs(name) {
    return function (id) {
      // typeof null === "object": null chỉ khớp 'object'
      var rt = id === "string" ? "string" : id === "number" ? "number" : "object";
      return { t: rt === name, f: rt !== name };
    };
  }
  var GUARDS = {
    typeofString: { label: "typeof x === 'string'", test: typeofIs("string"), note: "typeof === 'string' tách chính xác string." },
    typeofNumber: { label: "typeof x === 'number'", test: typeofIs("number"), note: "typeof === 'number' tách chính xác number." },
    typeofObject: { label: "typeof x === 'object'", test: typeofIs("object"), note: "Bẫy JavaScript: typeof null === 'object' nên null vẫn còn ở nhánh TRUE (TypeScript mô phỏng đúng điều này)." },
    isNull: { label: "x === null", test: function (id) { return { t: id === "null", f: id !== "null" }; }, note: "=== null loại null khỏi nhánh FALSE. (x == null còn loại cả undefined.)" },
    truthy: {
      label: "if (x) (truthiness)",
      test: function (id) {
        // '' và 0 (và NaN) là falsy nên string/number có thể rơi vào cả hai nhánh; null chỉ falsy; object luôn truthy.
        if (id === "string" || id === "number") return { t: true, f: true };
        return { t: id !== "null", f: id === "null" };
      },
      note: "Bẫy truthiness: '' và 0 là falsy nên nhánh FALSE vẫn còn string | number; nhánh TRUE không thu hẹp string thành chuỗi không rỗng."
    },
    inRadius: {
      label: "'radius' in x",
      test: function (id) { return OBJ[id] ? { t: id === "circle", f: id !== "circle" } : { t: false, f: true, err: id === "null" ? "Object is possibly 'null'" : "toán hạng phải của 'in' không được là " + id }; },
      note: "'in' thu hẹp union object theo thuộc tính; dùng trên primitive/null là lỗi TS và ném TypeError lúc chạy."
    },
    discCircle: {
      label: "x.kind === 'circle'",
      test: function (id) { return OBJ[id] ? { t: id === "circle", f: id !== "circle" } : { t: false, f: true, err: id === "null" ? "Object is possibly 'null'" : "Property 'kind' does not exist on type '" + id + "'" }; },
      note: "Discriminated union: thuộc tính chung .kind (literal type) tách nhánh chính xác."
    }
  };

  function applyTest(g, union) {
    var res = { t: [], f: [], errs: [], note: g.note };
    union.forEach(function (id) {
      var r = g.test(id);
      if (r.t) res.t.push(id);
      if (r.f) res.f.push(id);
      if (r.err) res.errs.push(id + ": " + r.err);
    });
    res.warn = res.errs.length ? "Lỗi TypeScript: " + res.errs.join("; ") : null;
    return res;
  }

  function formatUnion(ids) {
    if (!ids.length) return "never";
    return ids.map(function (id) {
      for (var i = 0; i < ALL_TYPES.length; i++) {
        if (ALL_TYPES[i].id === id) return ALL_TYPES[i].label;
      }
      return id;
    }).join(" | ");
  }

  Sim.register("narrowing", {
    title: "TypeScript Control Flow Narrowing",
    hint: "Mỗi guard được chạy như vị từ trên từng thành viên của union (mô hình đơn giản hóa của control flow analysis, chưa có &&, ||, alias hay early return). Chọn guard và nhánh đi tiếp (TRUE hoặc FALSE) theo thứ tự để quan sát tập union còn lại, bẫy `typeof null === 'object'` và truthiness với '' / 0.",
    mount: function (root, ui) {
      var steps = [];
      var guardKey = "typeofObject";
      var branchChoice = "true";

      var guardSel = ui.select("Type Guard:", Object.keys(GUARDS).map(function (k) {
        return { value: k, label: GUARDS[k].label };
      }), function (v) { guardKey = v; });

      var branchSel = ui.select("Nhánh đi tiếp sau guard:", [
        { value: "true", label: "Nhánh if (TRUE)" },
        { value: "false", label: "Nhánh else (FALSE)" }
      ], function (v) { branchChoice = v; });

      var pipePanel = ui.panel("Chuỗi Narrowing đã áp dụng");
      var curPanel = ui.panel("Union hiện tại ở 2 nhánh");
      var log = ui.log();

      function currentUnion() {
        var cur = ALL_TYPES.map(function (t) { return t.id; });
        for (var i = 0; i < steps.length; i++) {
          var s = steps[i];
          cur = s.branch === "true" ? s.res.t : s.res.f;
        }
        return cur;
      }

      function applyGuard() {
        var input = currentUnion();
        var g = GUARDS[guardKey];
        var res = applyTest(g, input);
        steps.push({ guard: g.label, branch: branchChoice, input: input, res: res });
        if (res.warn) log.add(res.warn, "error");
        log.add(g.label + " -> TRUE: " + formatUnion(res.t) + " | FALSE: " + formatUnion(res.f), res.warn ? "warn" : "ok");
        log.add(res.note, "info");
        render();
      }

      function undo() {
        if (steps.length === 0) return;
        steps.pop();
        log.add("Đã quay lại 1 bước guard.", "info");
        render();
      }

      function render() {
        pipePanel.body.textContent = "";
        pipePanel.body.appendChild(ui.el("div", {
          class: "sim-item",
          text: "0. Đầu vào: " + formatUnion(ALL_TYPES.map(function (t) { return t.id; }))
        }));
        for (var i = 0; i < steps.length; i++) {
          var s = steps[i];
          var cls = "sim-item" + (s.res.warn ? " is-bad" : " is-ok");
          pipePanel.body.appendChild(ui.el("div", { class: cls },
            ui.el("strong", { text: (i + 1) + ". " + s.guard + " -> đi theo [" + s.branch.toUpperCase() + "]" }),
            ui.el("div", { class: "is-muted", text: "   TRUE: " + formatUnion(s.res.t) + " | FALSE: " + formatUnion(s.res.f) })
          ));
        }

        curPanel.body.textContent = "";
        var cur = currentUnion();
        curPanel.body.appendChild(ui.el("div", { class: "sim-item is-active" },
          ui.el("strong", { text: "Đang đứng ở union:" }),
          ui.el("div", { text: formatUnion(cur) })
        ));
        if (steps.length > 0) {
          var last = steps[steps.length - 1];
          curPanel.body.appendChild(ui.el("div", { class: "sim-item is-ok", text: "Nhánh TRUE bước cuối: " + formatUnion(last.res.t) }));
          curPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Nhánh FALSE bước cuối: " + formatUnion(last.res.f) }));
        }
      }

      function init() {
        steps = [];
        guardKey = "typeofObject";
        branchChoice = "true";
        guardSel.input.value = "typeofObject";
        branchSel.input.value = "true";
        log.clear();
        log.add("Bắt đầu với union 5 kiểu. Thử `typeof x === 'object'` rồi `if (x)` để thấy 2 bẫy phổ biến.", "info");
        render();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, guardSel, branchSel));
      root.appendChild(ui.controls([
        { label: "Áp dụng Guard", kind: "primary", onClick: applyGuard },
        { label: "Hoàn tác 1 bước", kind: "ghost", onClick: undo }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pipePanel.el, curPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
