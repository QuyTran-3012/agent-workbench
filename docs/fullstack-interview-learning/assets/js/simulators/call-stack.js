(function () {
  "use strict";

  var MAX_FRAMES = 5;

  function makePrograms(depth) {
    var recFns = {};
    for (var k = depth; k >= 0; k--) {
      var stmts = [{ line: 1, op: "init", name: "tag", val: "'n=" + k + "'" }];
      if (k <= 0) stmts.push({ line: 2, op: "ret", val: "0" });
      else {
        stmts.push({ line: 3, op: "call", fn: "rec(" + (k - 1) + ")" });
        stmts.push({ line: 3, op: "ret", val: "0" });
      }
      recFns["rec(" + k + ")"] = { vars: { n: String(k) }, lets: { tag: "<uninitialized> (TDZ)" }, stmts: stmts };
    }
    return {
      nested: {
        label: "Nested Calls + Hoisting/TDZ",
        lines: [
          "var x = 1; let y = 2;",
          "function main() { let a = 10; return greet('An'); }",
          "function greet(name) { var msg = format(name); return msg; }",
          "function format(s) { const tag = '[HI]'; return tag + ' ' + s; }",
          "main();"
        ],
        global: {
          vars: { x: "undefined", main: "fn()", greet: "fn()", format: "fn()" },
          lets: { y: "<uninitialized> (TDZ)" },
          stmts: [
            { line: 0, op: "var", name: "x", val: "1" },
            { line: 0, op: "init", name: "y", val: "2" },
            { line: 4, op: "call", fn: "main" }
          ]
        },
        fns: {
          main: {
            vars: {}, lets: { a: "<uninitialized> (TDZ)" },
            stmts: [{ line: 1, op: "init", name: "a", val: "10" }, { line: 1, op: "call", fn: "greet" }, { line: 1, op: "ret", val: "'[HI] An'" }]
          },
          greet: {
            vars: { name: "'An'", msg: "undefined" }, lets: {},
            stmts: [{ line: 2, op: "call", fn: "format" }, { line: 2, op: "var", name: "msg", val: "'[HI] An'" }, { line: 2, op: "ret", val: "'[HI] An'" }]
          },
          format: {
            vars: { s: "'An'" }, lets: { tag: "<uninitialized> (TDZ)" },
            stmts: [{ line: 3, op: "init", name: "tag", val: "'[HI]'" }, { line: 3, op: "ret", val: "'[HI] An'" }]
          }
        }
      },
      recursion: {
        label: "Recursion (RangeError khi > " + MAX_FRAMES + " frames)",
        lines: ["function rec(n) {", "  const tag = 'n=' + n;", "  if (n <= 0) return 0;", "  return rec(n - 1);", "}", "rec(depth);"],
        global: { vars: { depth: String(depth), rec: "fn(n)" }, lets: {}, stmts: [{ line: 5, op: "call", fn: "rec(" + depth + ")" }] },
        fns: recFns
      },
      throwCatch: {
        label: "Throw / Catch Stack Unwinding",
        lines: [
          "function check(v) { if (v < 0) throw new Error('Âm!'); }",
          "function work(v) { let ok = false; check(v); ok = true; }",
          "function main() { let err = null; try { work(-1); } catch (e) { err = e.message; } }",
          "main();"
        ],
        global: { vars: { check: "fn()", work: "fn()", main: "fn()" }, lets: {}, stmts: [{ line: 3, op: "call", fn: "main" }] },
        fns: {
          main: {
            vars: {}, lets: { err: "<uninitialized> (TDZ)" }, hasCatch: true,
            stmts: [{ line: 2, op: "init", name: "err", val: "null" }, { line: 2, op: "call", fn: "work" }, { line: 2, op: "set", name: "err", val: "'Âm!' (gán trong catch)" }, { line: 2, op: "ret", val: "undefined" }]
          },
          work: {
            vars: { v: "-1" }, lets: { ok: "<uninitialized> (TDZ)" },
            stmts: [{ line: 1, op: "init", name: "ok", val: "false" }, { line: 1, op: "call", fn: "check" }, { line: 1, op: "var", name: "ok", val: "true" }]
          },
          check: { vars: { v: "-1" }, lets: {}, stmts: [{ line: 0, op: "throw", err: "Error: Âm!" }] }
        }
      }
    };
  }

  Sim.register("call-stack", {
    title: "Call Stack & Execution Context",
    hint: "Chọn chương trình và độ sâu recursion (giới hạn mô phỏng " + MAX_FRAMES + " frames). Nhấn Step để thấy Creation Phase (hoist var=undefined, let/const=TDZ) rồi Execution Phase. Mô hình đơn giản hóa: lệnh của mỗi chương trình được dựng sẵn; engine thật cho phép sâu cỡ hàng chục nghìn frame, " + MAX_FRAMES + " chỉ để dễ quan sát.",
    mount: function (root, ui) {
      var progKey = "nested", depth = 3, frames = [], model = null, done = false, activeLine = -1, timer = null;
      var progSel = ui.select("Chương trình:", [
        { value: "nested", label: "Nested Calls + Hoisting/TDZ" },
        { value: "recursion", label: "Recursion (tạo RangeError khi quá sâu)" },
        { value: "throwCatch", label: "Throw / Catch Unwinding" }
      ], function (v) { progKey = v; initState(); });
      var depthRange = ui.range("Độ sâu recursion:", { min: 1, max: 7, step: 1, value: 3 }, function (v) {
        depth = v;
        if (progKey === "recursion") initState();
      });
      var codeWrap = ui.el("div"), codeView = null;
      var stackPanel = ui.panel("Call Stack (tối đa " + MAX_FRAMES + " frames)");
      var log = ui.log(), statusChip = ui.chip("Sẵn sàng", "info");

      function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

      function makeFrame(name, spec) {
        var env = {};
        Object.keys(spec.vars || {}).forEach(function (k) { env[k] = { val: spec.vars[k], kind: "var" }; });
        Object.keys(spec.lets || {}).forEach(function (k) { env[k] = { val: spec.lets[k], kind: "let/const" }; });
        return { name: name, phase: "Creation", pc: 0, env: env, stmts: spec.stmts, hasCatch: Boolean(spec.hasCatch) };
      }

      function step() {
        if (done) { stopTimer(); return; }
        if (frames.length === 0) {
          frames.push(makeFrame("Global", model.global));
          log.add("Push Global -> Creation Phase (var=undefined, let/const=TDZ)", "info");
          return render();
        }
        var top = frames[frames.length - 1];
        if (top.phase === "Creation") {
          top.phase = "Execution";
          if (top.stmts[0]) activeLine = top.stmts[0].line;
          log.add(top.name + ": xong Creation -> sang Execution Phase", "info");
          return render();
        }
        if (top.pc >= top.stmts.length) {
          frames.pop();
          log.add("Pop " + top.name, "ok");
          if (frames.length === 0) { done = true; activeLine = -1; stopTimer(); }
          return render();
        }
        var st = top.stmts[top.pc++];
        activeLine = st.line;
        if (st.op === "var" || st.op === "init") {
          top.env[st.name] = { val: st.val, kind: st.op === "init" ? "let/const" : "var" };
          log.add(top.name + ": " + st.name + " = " + st.val + (st.op === "init" ? " (thoát TDZ)" : ""), "ok");
        } else if (st.op === "set") {
          top.env[st.name].val = st.val;
          log.add(top.name + ": " + st.name + " = " + st.val, "ok");
        } else if (st.op === "call") {
          if (frames.length >= MAX_FRAMES) {
            log.add("RangeError: Maximum call stack size exceeded (> " + MAX_FRAMES + " frames)!", "error");
            frames.length = 0; done = true; stopTimer();
          } else {
            frames.push(makeFrame(st.fn, model.fns[st.fn]));
            log.add("Push frame " + st.fn + " -> Creation Phase", "info");
          }
        } else if (st.op === "ret") {
          frames.pop();
          log.add("Pop " + top.name + " -> return " + st.val, "ok");
          if (frames.length === 0) { done = true; stopTimer(); }
        } else if (st.op === "throw") {
          log.add(top.name + " ném " + st.err + " -> unwind stack!", "error");
          while (frames.length > 0 && !frames[frames.length - 1].hasCatch) {
            log.add("Unwind (pop): " + frames.pop().name, "warn");
          }
          if (frames.length > 0) log.add("Bắt lỗi trong catch của " + frames[frames.length - 1].name, "ok");
          else { done = true; stopTimer(); }
        }
        render();
      }

      function render() {
        if (codeView) codeView.highlight(activeLine);
        statusChip.textContent = done ? "Hoàn tất" : ("Frames: " + frames.length + "/" + MAX_FRAMES);
        statusChip.className = "chip " + (done ? "is-ok" : "is-active");
        stackPanel.body.textContent = "";
        if (frames.length === 0) {
          stackPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: done ? "(Stack rỗng — kết thúc)" : "(Stack rỗng — nhấn Step)" }));
          return;
        }
        for (var i = frames.length - 1; i >= 0; i--) {
          var f = frames[i], isTop = i === frames.length - 1;
          var card = ui.el("div", { class: "sim-item" + (isTop ? " is-active" : "") },
            ui.el("strong", { text: (isTop ? "[TOP] " : "") + f.name + " (" + f.phase + ")" })
          );
          Object.keys(f.env).forEach(function (k) {
            var b = f.env[k];
            card.appendChild(ui.el("div", {
              class: b.val.indexOf("TDZ") !== -1 ? "is-bad" : "is-muted",
              text: "  " + k + " [" + b.kind + "]: " + b.val
            }));
          });
          stackPanel.body.appendChild(card);
        }
      }

      function initState() {
        stopTimer();
        model = makePrograms(depth)[progKey];
        frames = []; done = false; activeLine = -1;
        log.clear();
        codeWrap.textContent = "";
        codeView = ui.code(model.lines);
        codeWrap.appendChild(codeView.el);
        render();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, progSel, depthRange, statusChip));
      root.appendChild(ui.controls([
        { label: "Step", kind: "primary", onClick: step },
        { label: "Run / Pause", kind: "ghost", onClick: function () {
          if (timer) return stopTimer();
          if (done) initState();
          timer = setInterval(step, 240);
        }}
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, codeWrap, stackPanel.el));
      root.appendChild(log.el);
      initState();

      return function reset() {
        progKey = "nested"; depth = 3;
        progSel.input.value = "nested"; depthRange.sync(3);
        initState();
      };
    }
  });
})();
