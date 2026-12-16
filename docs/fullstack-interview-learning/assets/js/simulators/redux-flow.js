(function () {
  "use strict";

  var ids = new WeakMap(), nextId = 1;
  function refId(o) { if (!ids.has(o)) ids.set(o, nextId++); return "#" + ids.get(o); }

  function initialState() { return { count: 0, filter: "all", items: [{ id: 1, text: "Học Redux", done: false }] }; }

  // Reducer thuần (immutable) và reducer đột biến (sai) để so sánh; không dùng Immer.
  function pureReducer(s, a) {
    if (a.type === "INC") return { count: s.count + 1, filter: s.filter, items: s.items };
    if (a.type === "TOGGLE_FILTER") return { count: s.count, filter: s.filter === "all" ? "done" : "all", items: s.items };
    if (a.type === "ADD_ITEM") return { count: s.count, filter: s.filter, items: s.items.concat([{ id: s.items.length + 1, text: "Task " + (s.items.length + 1), done: false }]) };
    if (a.type === "TOGGLE_FIRST") return { count: s.count, filter: s.filter, items: s.items.map(function (it, i) { return i === 0 ? { id: it.id, text: it.text, done: !it.done } : it; }) };
    return s;
  }
  function mutatingReducer(s, a) {
    if (a.type === "INC") s.count += 1;
    else if (a.type === "TOGGLE_FILTER") s.filter = s.filter === "all" ? "done" : "all";
    else if (a.type === "ADD_ITEM") s.items.push({ id: s.items.length + 1, text: "Task " + (s.items.length + 1), done: false });
    else if (a.type === "TOGGLE_FIRST") s.items[0].done = !s.items[0].done;
    return s;
  }

  Sim.register("redux-flow", {
    title: "Redux Data Flow & Reference Equality",
    hint: "Mô hình thu nhỏ của store Redux thật (middleware logger, reducer, subscribe, selector so sánh bằng Object.is, selector memo kiểu reselect). Redux luôn gọi subscriber sau mỗi dispatch; việc view re-render hay không do selector quyết định. Bật reducer đột biến để thấy UI lệch store. Không có Immer: Redux Toolkit cho viết kiểu mutate an toàn nhờ Immer.",
    mount: function (root, ui) {
      var mutate = false, store, views, logLines;
      var log = ui.log();
      var bugChk = ui.checkbox("Reducer đột biến state (mutate, không Immer)", false, function (v) {
        mutate = v;
        log.add(v ? "Reducer sẽ sửa trực tiếp state và trả về CÙNG tham chiếu." : "Reducer trả về object mới (immutable update).", v ? "warn" : "ok");
      });
      var storePanel = ui.panel("Store (nguồn sự thật)");
      var viewPanel = ui.panel("View đăng ký qua selector (so sánh Object.is)");

      function createStore() {
        var state = initialState(), subs = [];
        function baseDispatch(action) {
          state = (mutate ? mutatingReducer : pureReducer)(state, action);
          subs.forEach(function (fn) { fn(); }); // Redux gọi mọi subscriber, không so sánh state
          return action;
        }
        var logger = function (api) { return function (next) { return function (action) {
          var prev = api.getState();
          log.add("1. dispatch(" + action.type + ") đi qua middleware logger; prev state " + refId(prev) + ", items " + refId(prev.items), "info");
          var r = next(action);
          var cur = api.getState();
          log.add("2. reducer xong; next state " + refId(cur) + ", items " + refId(cur.items) + " | Object.is(prev, next) = " + Object.is(prev, cur), Object.is(prev, cur) ? "error" : "ok");
          return r;
        }; }; };
        var api = { getState: function () { return state; }, subscribe: function (fn) { subs.push(fn); }, dispatch: null };
        api.dispatch = logger(api)(baseDispatch);
        return api;
      }

      // memo selector kiểu reselect: chỉ tính lại khi tham chiếu input đổi
      function memoSelector(input, compute) {
        var lastIn, lastOut, runs = 0, has = false;
        var f = function (s) { var i = input(s); if (!has || !Object.is(i, lastIn)) { lastIn = i; lastOut = compute(i); has = true; runs++; } return lastOut; };
        f.runs = function () { return runs; };
        return f;
      }

      function makeView(name, selectorText, selector, show) {
        var v = { name: name, selectorText: selectorText, selector: selector, show: show, renders: 0, last: undefined, shown: "", status: "mount" };
        v.run = function (first) {
          var sel = v.selector(store.getState());
          if (first || !Object.is(sel, v.last)) { v.last = sel; v.renders += 1; v.shown = v.show(sel); v.status = first ? "mount" : "RE-RENDER"; }
          else v.status = "SKIP (Object.is = true)";
        };
        return v;
      }

      function init() {
        mutate = false; bugChk.input.checked = false;
        store = createStore();
        views = [
          makeView("CounterView", "s => s.count", function (s) { return s.count; }, function (v) { return "count = " + v; }),
          makeView("FilterView", "s => s.filter", function (s) { return s.filter; }, function (v) { return "filter = " + v; }),
          makeView("TodoListView", "s => s.items", function (s) { return s.items; }, function (v) { return v.length + " item" + " (ref " + refId(v) + ")"; }),
          makeView("DoneCountView", "createSelector(s => s.items, đếm done)", memoSelector(function (s) { return s.items; }, function (items) { return items.filter(function (i) { return i.done; }).length; }), function (v) { return "done = " + v; })
        ];
        views.forEach(function (v) { v.run(true); store.subscribe(function () { v.run(false); render(); }); });
        log.clear();
        log.add("Sẵn sàng. Dispatch INC: chỉ CounterView re-render. Rồi bật reducer đột biến và dispatch ADD_ITEM.", "info");
        render();
      }

      function dispatch(type) { store.dispatch({ type: type }); render(); }

      function render() {
        var s = store.getState();
        storePanel.body.textContent = "";
        storePanel.body.appendChild(ui.el("div", { class: "sim-item " + (mutate ? "is-bad" : "is-ok") },
          ui.el("strong", { text: "state " + refId(s) + ": count=" + s.count + ", filter=" + s.filter + ", items=" + s.items.length + " (ref " + refId(s.items) + "), done=" + s.items.filter(function (i) { return i.done; }).length }),
          ui.el("div", { class: "is-muted", text: mutate ? "Chế độ đột biến: state giữ nguyên tham chiếu qua mọi action." : "Chế độ immutable: mỗi action tạo state mới, phần không đổi giữ nguyên tham chiếu." })));
        viewPanel.body.textContent = "";
        var truth = [s.count, s.filter, s.items.length, s.items.filter(function (i) { return i.done; }).length];
        views.forEach(function (v, i) {
          var shownTruth = [ "count = " + truth[0], "filter = " + truth[1], truth[2] + " item" + " (ref " + refId(s.items) + ")", "done = " + truth[3] ][i];
          var ok = v.shown === shownTruth;
          viewPanel.body.appendChild(ui.el("div", { class: "sim-item " + (ok ? (v.status === "RE-RENDER" ? "is-active" : "is-ok") : "is-bad") },
            ui.el("strong", { text: v.name + " [" + v.selectorText + "] renders=" + v.renders + " | " + v.status }),
            ui.el("div", { text: "UI hiện: " + v.shown + (ok ? "" : " | Store thật: " + shownTruth + " [UI LỆCH STORE]") })));
        });
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, bugChk));
      root.appendChild(ui.controls([
        { label: "Dispatch INC", kind: "primary", onClick: function () { dispatch("INC"); } },
        { label: "Dispatch TOGGLE_FILTER", kind: "ghost", onClick: function () { dispatch("TOGGLE_FILTER"); } },
        { label: "Dispatch ADD_ITEM", kind: "ghost", onClick: function () { dispatch("ADD_ITEM"); } },
        { label: "Dispatch TOGGLE_FIRST", kind: "ghost", onClick: function () { dispatch("TOGGLE_FIRST"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, storePanel.el, viewPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
