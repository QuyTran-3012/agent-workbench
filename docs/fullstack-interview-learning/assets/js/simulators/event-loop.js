(function () {
  "use strict";

  Sim.register("event-loop", {
    title: "Event Loop: Call Stack, Microtasks, Tasks & Render",
    hint: "Thêm các tác vụ (sync, setTimeout, Promise.then, queueMicrotask, await, nested microtask) rồi nhấn Step. Microtask Queue luôn rút cạn hoàn toàn trước Task tiếp theo. Mô hình đơn giản hóa: mọi setTimeout là 0ms và chạy theo thứ tự FIFO; \"cơ hội render\" được đếm trước mỗi Task, nhưng trình duyệt tự quyết định có render hay không (thường theo nhịp màn hình ~16,7ms) và không nhất thiết render giữa hai Task bất kỳ.",
    mount: function (root, ui) {
      var scriptQueue = [];
      var callStack = [];
      var microQueue = [];
      var taskQueue = [];
      var outputs = [];
      var renderCount = 0;
      var seq = 1;
      var phaseNote = "Sẵn sàng";
      var timer = null;

      var stackPanel = ui.panel("Call Stack");
      var microPanel = ui.panel("Microtask Queue (ưu tiên cao)");
      var taskPanel = ui.panel("Task / Macrotask Queue");
      var outPanel = ui.panel("Console & cơ hội render");
      var log = ui.log();
      var phaseChip = ui.chip("Sẵn sàng", "info");

      function stopTimer() {
        if (timer) { clearInterval(timer); timer = null; }
      }

      function enqueue(kind) {
        var id = seq++;
        if (kind === "sync") {
          scriptQueue.push({ type: "sync", label: "console.log('sync #" + id + "')" });
        } else if (kind === "timeout") {
          scriptQueue.push({ type: "reg-task", label: "setTimeout(cb #" + id + ", 0)", cb: { label: "timeout #" + id, logs: ["timeout #" + id] } });
        } else if (kind === "promise") {
          scriptQueue.push({ type: "reg-micro", label: "Promise.then(cb #" + id + ")", cb: { label: "promise #" + id, logs: ["promise #" + id] } });
        } else if (kind === "micro") {
          scriptQueue.push({ type: "reg-micro", label: "queueMicrotask(cb #" + id + ")", cb: { label: "microtask #" + id, logs: ["microtask #" + id] } });
        } else if (kind === "await") {
          scriptQueue.push({
            type: "await",
            label: "async fn #" + id + " (trước await -> await -> sau await)",
            before: "async-before #" + id,
            after: { label: "after-await #" + id, logs: ["after-await #" + id] }
          });
        } else if (kind === "timeoutMicro") {
          scriptQueue.push({ type: "reg-task", label: "setTimeout(cb #" + id + ", 0) chứa Promise.then", cb: { label: "timeout #" + id, logs: ["timeout #" + id], spawnMicro: { label: "then-trong-timeout #" + id, logs: ["then-trong-timeout #" + id] } } });
        } else if (kind === "nested") {
          scriptQueue.push({
            type: "reg-micro",
            label: "Promise.then(tạo nested microtask #" + id + ")",
            cb: {
              label: "outer-micro #" + id,
              logs: ["outer-micro #" + id],
              spawnMicro: { label: "nested-micro #" + id, logs: ["nested-micro #" + id] }
            }
          });
        }
        log.add("Đã thêm vào script: " + kind + " (#" + id + ")", "info");
        render();
      }

      function runAction(item) {
        callStack.push(item.label);
        if (item.logs) {
          for (var i = 0; i < item.logs.length; i++) outputs.push(item.logs[i]);
        }
        if (item.spawnMicro) {
          microQueue.push(item.spawnMicro);
          log.add(item.label + " xếp thêm nested microtask '" + item.spawnMicro.label + "'!", "warn");
        } else {
          log.add("Chạy " + item.label, "ok");
        }
      }

      function step() {
        if (callStack.length > 0) {
          var popped = callStack.pop();
          phaseNote = "Pop Call Stack: " + popped;
          render();
          return;
        }
        if (scriptQueue.length > 0) {
          var s = scriptQueue.shift();
          callStack.push(s.label);
          if (s.type === "sync") {
            outputs.push(s.label.replace("console.log('", "").replace("')", ""));
            phaseNote = "Thực thi Sync trên Call Stack";
            log.add("Sync: " + s.label, "ok");
          } else if (s.type === "reg-micro") {
            microQueue.push(s.cb);
            phaseNote = "Đẩy callback vào Microtask Queue";
            log.add("Xếp vào Microtask Queue: " + s.cb.label, "info");
          } else if (s.type === "reg-task") {
            taskQueue.push(s.cb);
            phaseNote = "Web API chuyển callback vào Task Queue";
            log.add("Xếp vào Task Queue: " + s.cb.label, "info");
          } else if (s.type === "await") {
            outputs.push(s.before);
            microQueue.push(s.after);
            phaseNote = "Phần trước await chạy sync; phần sau await vào Microtask Queue";
            log.add("await: in '" + s.before + "' ngay, xếp '" + s.after.label + "' vào Microtask Queue", "info");
          }
          render();
          return;
        }
        if (microQueue.length > 0) {
          var m = microQueue.shift();
          phaseNote = "Rút cạn Microtask Queue (trước mọi Task & Render)";
          runAction(m);
          render();
          return;
        }
        if (taskQueue.length > 0) {
          renderCount += 1;
          var t = taskQueue.shift();
          phaseNote = "Cơ hội render #" + renderCount + " (trình duyệt có thể bỏ qua) -> lấy 1 Task";
          log.add("Microtask rỗng -> cơ hội render #" + renderCount + " (có thể không render) -> lấy Task: " + t.label, "warn");
          runAction(t);
          render();
          return;
        }
        stopTimer();
        phaseNote = "Tất cả hàng đợi đã rỗng";
        log.add("Event Loop idle (Stack, Microtask, Task đều rỗng).", "muted");
        render();
      }

      function renderList(panel, items, emptyText, activeIdx) {
        panel.body.textContent = "";
        if (items.length === 0) {
          panel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: emptyText }));
          return;
        }
        for (var i = 0; i < items.length; i++) {
          var lbl = typeof items[i] === "string" ? items[i] : items[i].label;
          panel.body.appendChild(ui.el("div", {
            class: "sim-item" + (i === activeIdx ? " is-active" : ""),
            text: (i === activeIdx ? "▶ " : "• ") + lbl
          }));
        }
      }

      function render() {
        phaseChip.textContent = phaseNote;
        renderList(stackPanel, callStack.slice().reverse(), "(Stack rỗng)", callStack.length ? 0 : -1);
        renderList(microPanel, microQueue, "(Microtask rỗng)", microQueue.length ? 0 : -1);
        renderList(taskPanel, taskQueue, "(Task rỗng)", taskQueue.length ? 0 : -1);

        outPanel.body.textContent = "";
        outPanel.body.appendChild(ui.el("div", { class: "sim-item", text: "Cơ hội render đã qua (mô hình đơn giản hóa, không đảm bảo có render): " + renderCount }));
        for (var i = 0; i < outputs.length; i++) {
          outPanel.body.appendChild(ui.el("div", { class: "sim-item is-ok", text: (i + 1) + ". " + outputs[i] }));
        }
        if (scriptQueue.length > 0) {
          outPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Script còn " + scriptQueue.length + " lệnh chưa chạy" }));
        }
      }

      function init() {
        stopTimer();
        scriptQueue = [];
        callStack = [];
        microQueue = [];
        taskQueue = [];
        outputs = [];
        renderCount = 0;
        seq = 1;
        phaseNote = "Mẫu mặc định sẵn sàng";
        log.clear();
        enqueue("sync");
        enqueue("timeout");
        enqueue("nested");
        enqueue("await");
        log.clear();
        render();
      }

      root.appendChild(ui.controls([
        { label: "+ Sync log", kind: "ghost", onClick: function () { enqueue("sync"); } },
        { label: "+ setTimeout", kind: "ghost", onClick: function () { enqueue("timeout"); } },
        { label: "+ setTimeout chứa Promise.then", kind: "ghost", onClick: function () { enqueue("timeoutMicro"); } },
        { label: "+ Promise.then", kind: "ghost", onClick: function () { enqueue("promise"); } },
        { label: "+ queueMicrotask", kind: "ghost", onClick: function () { enqueue("micro"); } },
        { label: "+ async/await", kind: "ghost", onClick: function () { enqueue("await"); } },
        { label: "+ Nested microtask", kind: "ghost", onClick: function () { enqueue("nested"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-controls" },
        ui.el("button", { type: "button", class: "btn btn-sm btn-primary", text: "Step", onclick: step }),
        ui.el("button", { type: "button", class: "btn btn-sm btn-ghost", text: "Run / Pause", onclick: function () {
          if (timer) { stopTimer(); return; }
          timer = setInterval(step, 260);
        }}),
        phaseChip
      ));
      root.appendChild(ui.el("div", { class: "sim-grid" }, stackPanel.el, microPanel.el, taskPanel.el, outPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
