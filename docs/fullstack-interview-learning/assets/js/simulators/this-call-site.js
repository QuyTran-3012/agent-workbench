(function () {
  "use strict";

  // Mỗi tổ hợp tạo ra đoạn code thật, chạy bằng new Function; kết quả `this` là kết quả thực của engine.
  function build(kind, style, strict) {
    var L = [], rule = "";
    if (strict || kind === "classMethod") L.push("'use strict';");
    var ctor = "fn";
    if (kind === "normal") {
      L.push("function fn() { return this; }");
      rule = { plain: strict ? "Default binding + strict mode: this = undefined." : "Default binding + sloppy mode: this rơi về globalThis.",
        method: "Implicit binding: object đứng trước dấu chấm của lời gọi obj.fn() là this.",
        call: "Explicit binding: call/apply truyền thẳng this.",
        "new": "new binding: tạo object mới kế thừa fn.prototype và dùng làm this." }[style];
      L.push({ plain: "return [fn(), fn];", method: "obj.fn = fn;\nreturn [obj.fn(), fn];", call: "return [fn.call(customObj), fn];", "new": "return [new fn(), fn];" }[style]);
    } else if (kind === "arrow") {
      // new Function không phải ES module: mô phỏng this cấp module bằng hàm strict gọi với undefined.
      L.push("return (function () { // mô phỏng top-level ESM: this = undefined\n'use strict';");
      L.push("const maker = { read: () => this }; // object literal không tạo this");
      L.push("const fn = maker.read;");
      rule = style === "new" ? "Arrow function không có [[Construct]] nên new ném TypeError."
        : "Arrow không có this riêng và object literal không tạo this, nên arrow đọc this cấp module (ESM) = undefined, gọi qua object hay call cũng vậy.";
      L.push({ plain: "return [fn(), maker];", method: "return [maker.read(), maker];", call: "return [fn.call(customObj), maker];", "new": "return [new fn(), fn];" }[style]);
      L.push("}).call(undefined);");
    } else if (kind === "arrowInMethod") {
      L.push("const maker = { create() { return () => this; } }; // this của create() là maker");
      L.push("const fn = maker.create();");
      rule = style === "new" ? "Arrow function không có [[Construct]] nên new ném TypeError."
        : "Arrow function không có this riêng: this lấy từ nơi nó được ĐỊNH NGHĨA (create() được gọi qua maker.create() nên this là maker); call-site không đổi được.";
      L.push({ plain: "return [fn(), maker];", method: "obj.fn = fn;\nreturn [obj.fn(), maker];", call: "return [fn.call(customObj), maker];", "new": "return [new fn(), fn];" }[style]);
      ctor = "maker";
    } else if (kind === "bound") {
      L.push("function Fn() { return this; }");
      L.push("const bound = Fn.bind(boundObj);");
      rule = { plain: "Hard binding: bound() luôn giữ this = boundObj.",
        method: "bind thắng implicit binding: this vẫn là boundObj dù gọi qua obj.fn().",
        call: "bind thắng call/apply: this của hàm đã bind không bị ghi đè.",
        "new": "new thắng bind: this là instance mới của Fn, boundObj bị bỏ qua." }[style];
      L.push({ plain: "return [bound(), Fn];", method: "obj.fn = bound;\nreturn [obj.fn(), Fn];", call: "return [bound.call(customObj), Fn];", "new": "return [new bound(), Fn];" }[style]);
      ctor = "Fn";
    } else {
      L.push("class User { greet() { return this; } } // thân class luôn là strict mode");
      L.push("const extracted = new User().greet;");
      rule = { plain: "Method tách khỏi object mất implicit binding; thân class là strict nên this = undefined (không phải globalThis).",
        method: "Gán lại vào obj rồi gọi obj.extracted(): implicit binding cho this = obj.",
        call: "Explicit binding: call truyền thẳng customObj.",
        "new": "Method của class không có [[Construct]] nên new ném TypeError." }[style];
      L.push({ plain: "return [extracted(), User];", method: "obj.extracted = extracted;\nreturn [obj.extracted(), User];", call: "return [extracted.call(customObj), User];", "new": "return [new extracted(), User];" }[style]);
      ctor = "User";
    }
    return { code: L.join("\n"), rule: rule, ctor: ctor };
  }

  function describe(v, ctor, env) {
    if (v === undefined) return "undefined";
    if (v === env.obj) return "obj (object đứng trước dấu chấm)";
    if (v === env.customObj) return "customObj";
    if (v === env.boundObj) return "boundObj";
    if (v === env.globalRef) return "globalThis (window)";
    if (typeof ctor === "object" && v === ctor) return "maker (this lexical của create())";
    if (typeof ctor === "function" && v instanceof ctor) return "instance mới của " + ctor.name;
    return String(v);
  }

  Sim.register("this-call-site", {
    title: "Quy tắc xác định `this` theo Call-Site",
    hint: "Đoạn code bên dưới được chạy thật bằng new Function, nên kết quả là của engine. Thứ tự ưu tiên: new > bind > call/apply > obj.method() > default; arrow function dùng this lexical. Trường hợp top-level ESM được mô phỏng bằng một hàm strict gọi với this = undefined.",
    mount: function (root, ui) {
      var kind = "normal", style = "plain", mode = "strict";
      var kindSel = ui.select("Loại hàm:", [
        { value: "normal", label: "Normal function" },
        { value: "arrow", label: "Arrow là property của object literal (top-level ESM)" },
        { value: "arrowInMethod", label: "Arrow tạo bên trong method create()" },
        { value: "bound", label: "Bound (fn.bind(boundObj))" },
        { value: "classMethod", label: "Class method tách rời (extracted)" }
      ], function (v) { kind = v; render(); });
      var styleSel = ui.select("Cách gọi (call-site):", [
        { value: "plain", label: "Gọi trực tiếp: fn()" },
        { value: "method", label: "Qua object: obj.fn()" },
        { value: "call", label: "Explicit: fn.call(customObj)" },
        { value: "new", label: "Constructor: new fn()" }
      ], function (v) { style = v; render(); });
      var modeSel = ui.select("Chế độ:", [
        { value: "strict", label: "'use strict'" },
        { value: "sloppy", label: "Sloppy (non-strict)" }
      ], function (v) { mode = v; render(); });

      var codeWrap = ui.el("div");
      var resultPanel = ui.panel("Kết quả `this` và quy tắc");
      var log = ui.log();

      function render() {
        var b = build(kind, style, mode === "strict");
        var env = { obj: { name: "obj" }, customObj: { name: "customObj" }, boundObj: { name: "boundObj" }, globalRef: globalThis };
        var shown = null, err = null, thisVal;
        try {
          var out = new Function("obj", "customObj", "boundObj", b.code)(env.obj, env.customObj, env.boundObj);
          thisVal = out[0];
          shown = describe(thisVal, out[1], env);
        } catch (e) { err = e; }
        var lines = b.code.split("\n");
        var view = ui.code(lines);
        view.highlight(lines.length - (kind === "arrow" ? 2 : 1));
        codeWrap.textContent = "";
        codeWrap.appendChild(view.el);
        resultPanel.body.textContent = "";
        resultPanel.body.appendChild(ui.el("div", { class: "sim-item " + (err ? "is-bad" : "is-ok") },
          ui.el("strong", { text: err ? "[LỖI] " + err.name + ": " + err.message : "[KẾT QUẢ] this = " + shown })));
        resultPanel.body.appendChild(ui.el("div", { class: "sim-item", text: "Quy tắc: " + b.rule }));
        resultPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Strict hiệu lực: " + (mode === "strict" || kind === "classMethod" || kind === "arrow" ? "CÓ" : "KHÔNG") + (kind === "classMethod" ? " (thân class luôn strict)" : kind === "arrow" ? " (ES module luôn strict)" : "") }));
        log.clear();
        log.add(kind + " + " + style + " (" + mode + ") -> " + (err ? err.name : shown), err ? "error" : "ok");
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, kindSel, styleSel, modeSel));
      root.appendChild(ui.el("div", { class: "sim-grid" }, codeWrap, resultPanel.el));
      root.appendChild(log.el);
      render();

      return function reset() {
        kind = "normal"; style = "plain"; mode = "strict";
        kindSel.input.value = "normal"; styleSel.input.value = "plain"; modeSel.input.value = "strict";
        render();
      };
    }
  });
})();
