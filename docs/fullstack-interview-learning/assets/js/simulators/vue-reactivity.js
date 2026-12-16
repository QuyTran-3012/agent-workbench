(function () {
  "use strict";

  Sim.register("vue-reactivity", {
    title: "Vue 3 Proxy Reactivity (track / trigger / lazy computed)",
    hint: "Chạy hệ thống Proxy track/trigger thật: ghi thuộc tính để kích hoạt trigger, đọc computed để kiểm tra lazy + cache, thử destructure mất reactivity và ref tự unwrap trong reactive. Mô hình đơn giản hóa: effect chạy đồng bộ (Vue thật gom vào scheduler), không dọn dependency cũ, chỉ có get/set trap.",
    mount: function (root, ui) {
      var activeEffect = null;
      var targetMap = new WeakMap();
      var log = ui.log();

      function track(target, key) {
        if (!activeEffect) return;
        var depsMap = targetMap.get(target);
        if (!depsMap) {
          depsMap = new Map();
          targetMap.set(target, depsMap);
        }
        var dep = depsMap.get(key);
        if (!dep) {
          dep = new Set();
          depsMap.set(key, dep);
        }
        if (!dep.has(activeEffect)) {
          dep.add(activeEffect);
          log.add("track(" + (target.__name || "obj") + "." + String(key) + ") -> gắn subscriber", "info");
        }
      }

      function trigger(target, key) {
        var depsMap = targetMap.get(target);
        if (!depsMap) return;
        var dep = depsMap.get(key);
        if (!dep) return;
        log.add("trigger(" + (target.__name || "obj") + "." + String(key) + ") -> báo " + dep.size + " subscriber", "warn");
        dep.forEach(function (eff) {
          if (eff.scheduler) eff.scheduler();
          else eff();
        });
      }

      function isRef(v) {
        return Boolean(v && v.__v_isRef);
      }

      function ref(initial) {
        var r = {
          __v_isRef: true,
          __name: "ref",
          _value: initial,
          get value() {
            track(r, "value");
            return r._value;
          },
          set value(next) {
            if (Object.is(r._value, next)) return;
            r._value = next;
            trigger(r, "value");
          }
        };
        return r;
      }

      function reactive(raw) {
        return new Proxy(raw, {
          get: function (target, key, receiver) {
            track(target, key);
            var val = Reflect.get(target, key, receiver);
            return isRef(val) ? val.value : val;
          },
          set: function (target, key, value, receiver) {
            var oldVal = target[key];
            if (isRef(oldVal) && !isRef(value)) {
              oldVal.value = value;
              return true;
            }
            if (Object.is(oldVal, value)) return true;
            var ok = Reflect.set(target, key, value, receiver);
            trigger(target, key);
            return ok;
          }
        });
      }

      function effect(fn, options) {
        var eff = function () {
          var prev = activeEffect; // effect lồng nhau (computed trong effect) phải khôi phục effect ngoài
          activeEffect = eff;
          try {
            return fn();
          } finally {
            activeEffect = prev;
          }
        };
        eff.scheduler = options && options.scheduler ? options.scheduler : null;
        if (!options || !options.lazy) eff();
        return eff;
      }

      function computed(getter) {
        var dirty = true;
        var cached;
        var runner = effect(getter, {
          lazy: true,
          scheduler: function () {
            if (!dirty) {
              dirty = true;
              trigger(compObj, "value");
            }
          }
        });
        var compObj = {
          __v_isRef: true,
          __name: "computed",
          isDirty: function () { return dirty; },
          get value() {
            track(compObj, "value");
            if (dirty) {
              cached = runner();
              dirty = false;
            }
            return cached;
          }
        };
        return compObj;
      }

      var bonusRef = null;
      var state = null;
      var totalComp = null;
      var effectRuns = 0;
      var computedRuns = 0;
      var lastTotalRead = null;
      var destructuredPrice = null;
      var copyEffectRuns = null;

      var statePanel = ui.panel("Trạng thái Reactive & Computed");
      var trapPanel = ui.panel("So sánh Destructure & Ref Unwrap");

      function render() {
        statePanel.body.textContent = "";
        statePanel.body.appendChild(ui.el("div", { class: "sim-item", text: "state.price = " + state.price + " | state.qty = " + state.qty }));
        statePanel.body.appendChild(ui.el("div", { class: "sim-item is-ok", text: "bonusRef.value = " + bonusRef.value + " | state.bonus (auto-unwrap) = " + state.bonus }));
        statePanel.body.appendChild(ui.el("div", { class: "sim-item " + (totalComp.isDirty() ? "is-bad" : "is-active"), text: "computed total: dirty=" + totalComp.isDirty() + " | lần đọc cuối=" + (lastTotalRead === null ? "(chưa đọc)" : lastTotalRead) }));
        statePanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "effectRuns=" + effectRuns + " | computedRuns=" + computedRuns }));

        trapPanel.body.textContent = "";
        trapPanel.body.appendChild(ui.el("div", { class: "sim-item " + (copyEffectRuns === null ? "is-muted" : (copyEffectRuns < effectRuns ? "is-bad" : "is-ok")), text: copyEffectRuns === null ? "Chưa tạo effect dùng bản copy." : "Effect đọc state.price + state.qty chạy " + effectRuns + " lần; effect dùng bản copy `price` (destructure) chạy " + copyEffectRuns + " lần" + (copyEffectRuns < effectRuns ? " [KHÔNG THEO DÕI, MẤT REACTIVITY]" : "") }));
        trapPanel.body.appendChild(ui.el("div", {
          class: "sim-item " + (destructuredPrice !== null && destructuredPrice !== state.price ? "is-bad" : "is-muted"),
          text: destructuredPrice === null ? "Chưa destructure `const { price } = state`." : ("destructuredPrice = " + destructuredPrice + " vs state.price = " + state.price + (destructuredPrice !== state.price ? " [MẤT REACTIVITY!]" : " (cùng giá trị lúc copy)"))
        }));
      }

      function init() {
        targetMap = new WeakMap();
        effectRuns = 0;
        computedRuns = 0;
        lastTotalRead = null;
        destructuredPrice = null;
        copyEffectRuns = null;
        log.clear();

        bonusRef = ref(10);
        state = reactive({ __name: "state", price: 100, qty: 2, bonus: bonusRef });
        totalComp = computed(function () {
          computedRuns += 1;
          return state.price * state.qty + state.bonus;
        });
        effect(function () {
          effectRuns += 1;
          return state.price + state.qty;
        });
        log.add("Khởi tạo: effect theo dõi (price, qty); computed `total` đang lazy (chưa tính cho đến khi đọc .value).", "info");
        render();
      }

      root.appendChild(ui.controls([
        { label: "state.price += 10", kind: "primary", onClick: function () { state.price += 10; render(); } },
        { label: "state.qty += 1", kind: "ghost", onClick: function () { state.qty += 1; render(); } },
        { label: "Đọc total.value (computed)", kind: "primary", onClick: function () {
          var before = computedRuns;
          lastTotalRead = totalComp.value;
          log.add("Đọc total.value = " + lastTotalRead + (computedRuns > before ? " (tính lại!)" : " (lấy từ CACHE!)"), computedRuns > before ? "warn" : "ok");
          render();
        }},
        { label: "Ghi state.bonus += 5 (ref unwrap)", kind: "ghost", onClick: function () { state.bonus += 5; render(); } },
        { label: "const { price } = state + effect dùng bản copy", kind: "ghost", onClick: function () {
          if (copyEffectRuns !== null) { log.add("Đã tạo effect dùng bản copy; nhấn Reset để thử lại.", "info"); return; }
          destructuredPrice = state.price;
          var copy = destructuredPrice; // đọc xong ngoài effect: chỉ là số, không còn nối với Proxy
          copyEffectRuns = 0;
          effect(function () { copyEffectRuns += 1; return copy * 2; });
          log.add("Destructure `const { price } = state` lấy số nguyên thủy " + destructuredPrice + "; effect dùng biến này không track được gì -> state.price đổi sẽ không chạy lại nó (dùng toRef/toRefs để giữ reactivity).", "warn");
          render();
        }}
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, statePanel.el, trapPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
