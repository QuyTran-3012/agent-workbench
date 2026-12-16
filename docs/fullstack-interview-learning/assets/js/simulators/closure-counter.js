(function () {
  "use strict";

  function makeCounter(start) {
    var count = start;
    return {
      inc: function () { count += 1; return count; },
      dec: function () { count -= 1; return count; },
      value: function () { return count; }
    };
  }

  function buildLoopVar() {
    var fns = [];
    for (var i = 0; i < 3; i++) {
      fns.push(function () { return i; });
    }
    return fns;
  }

  function buildLoopLet() {
    var fns = [];
    for (let i = 0; i < 3; i++) { // mỗi vòng lặp có binding i riêng (per-iteration binding)
      fns.push(function () { return i; });
    }
    return fns;
  }

  Sim.register("closure-counter", {
    title: "Closure Environments & Loop Trap (var vs let)",
    hint: "Tạo nhiều counter chạy closure thật để xem mỗi lần gọi tạo Lexical Environment riêng; bật var/let để chạy callback thật trong vòng lặp.",
    mount: function (root, ui) {
      var counters = [];
      var nextId = 1;
      var startVal = 0;
      var loopMode = "var";
      var loopFns = [];
      var loopOutputs = [null, null, null];

      var startRange = ui.range("Giá trị khởi tạo:", { min: 0, max: 10, step: 1, value: 0 }, function (v) {
        startVal = v;
      });
      var loopSel = ui.select("Kiểu biến vòng lặp:", [
        { value: "var", label: "for (var i = 0; i < 3; i++)" },
        { value: "let", label: "for (let i = 0; i < 3; i++)" }
      ], function (v) {
        loopMode = v;
        rebuildLoop();
      });

      var counterPanel = ui.panel("Counters (Closure độc lập)");
      var loopPanel = ui.panel("Vòng lặp Callback (chạy hàm thật)");
      var log = ui.log();

      function addCounter() {
        if (counters.length >= 5) {
          log.add("Tối đa 5 counter cùng lúc để dễ quan sát.", "warn");
          return;
        }
        var c = makeCounter(startVal);
        var id = nextId++;
        counters.push({ id: id, start: startVal, api: c });
        log.add("makeCounter(" + startVal + ") -> tạo Closure Env #" + id + " { count: " + startVal + " }", "ok");
        renderCounters();
      }

      function renderCounters() {
        counterPanel.body.textContent = "";
        for (var i = 0; i < counters.length; i++) {
          (function (item) {
            var val = item.api.value();
            var row = ui.el("div", { class: "sim-item" },
              ui.el("strong", { text: "Counter #" + item.id + " | [[Scope]] { count: " + val + " } " }),
              ui.el("button", {
                type: "button",
                text: "+1",
                onclick: function () {
                  var next = item.api.inc();
                  log.add("Counter #" + item.id + ".inc() -> count = " + next, "ok");
                  renderCounters();
                }
              }),
              " ",
              ui.el("button", {
                type: "button",
                text: "-1",
                onclick: function () {
                  var next = item.api.dec();
                  log.add("Counter #" + item.id + ".dec() -> count = " + next, "info");
                  renderCounters();
                }
              })
            );
            counterPanel.body.appendChild(row);
          })(counters[i]);
        }
      }

      function rebuildLoop() {
        loopFns = loopMode === "var" ? buildLoopVar() : buildLoopLet();
        loopOutputs = [null, null, null];
        renderLoop();
      }

      function renderLoop() {
        loopPanel.body.textContent = "";
        var note = loopMode === "var"
          ? "var: 1 biến i dùng chung cho cả 3 closure -> sau vòng lặp i = 3."
          : "let: mỗi vòng lặp tạo 1 Lexical Environment riêng cho i (0, 1, 2).";
        loopPanel.body.appendChild(ui.el("div", { class: "sim-item " + (loopMode === "var" ? "is-bad" : "is-ok"), text: note }));

        for (var i = 0; i < 3; i++) {
          (function (idx) {
            var out = loopOutputs[idx];
            var txt = out === null ? "(chưa gọi)" : ("kết quả = " + out);
            var cls = out === null ? "sim-item" : (loopMode === "var" ? "sim-item is-bad" : "sim-item is-ok");
            loopPanel.body.appendChild(ui.el("div", { class: cls },
              ui.el("button", {
                type: "button",
                text: "Gọi fns[" + idx + "]()",
                onclick: function () {
                  var res = loopFns[idx]();
                  loopOutputs[idx] = res;
                  log.add(loopMode + " -> fns[" + idx + "]() trả về " + res, loopMode === "var" ? "warn" : "ok");
                  renderLoop();
                }
              }),
              ui.el("span", { text: " -> " + txt })
            ));
          })(i);
        }
      }

      function init() {
        counters = [];
        nextId = 1;
        startVal = 0;
        loopMode = "var";
        startRange.sync(0);
        loopSel.input.value = "var";
        log.clear();
        addCounter();
        addCounter();
        rebuildLoop();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, startRange, loopSel));
      root.appendChild(ui.controls([
        { label: "+ Tạo counter mới", kind: "primary", onClick: addCounter },
        { label: "Chạy tất cả fns[0..2]()", kind: "ghost", onClick: function () {
          for (var i = 0; i < 3; i++) loopOutputs[i] = loopFns[i]();
          log.add("Chạy cả 3 callback (" + loopMode + "): [" + loopOutputs.join(", ") + "]", loopMode === "var" ? "warn" : "ok");
          renderLoop();
        }}
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, counterPanel.el, loopPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
