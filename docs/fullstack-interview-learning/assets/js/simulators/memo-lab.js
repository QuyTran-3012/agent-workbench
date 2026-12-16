(function () {
  "use strict";

  Sim.register("memo-lab", {
    title: "React.memo + useMemo + useCallback Lab",
    hint: "Đổi state không liên quan trên Parent để kiểm tra Object.is trên từng prop của Child. Chỉ cần 1 prop đổi tham chiếu, React.memo sẽ không thể bỏ qua render.",
    mount: function (root, ui) {
      var count = 0;
      var noteCount = 0;
      var useMemoOn = false;
      var useCallbackOn = false;
      var reactMemoOn = true;

      var parentRenders = 0;
      var childRenders = 0;
      var memoSkips = 0;

      var prevConfig = null;
      var prevOnAction = null;
      var prevCount = null;
      var memoizedConfig = null;
      var memoizedConfigDep = null;
      var memoizedCallback = null;

      var memoChk = ui.checkbox("React.memo(Child)", true, function (v) { reactMemoOn = v; renderUI(null); });
      var useMemoChk = ui.checkbox("useMemo(config, [count])", false, function (v) { useMemoOn = v; renderUI(null); });
      var useCbChk = ui.checkbox("useCallback(onAction, [])", false, function (v) { useCallbackOn = v; renderUI(null); });

      var statsPanel = ui.panel("Số lần Render & Memo Hit");
      var propsPanel = ui.panel("Kiểm tra Object.is(prevProp, nextProp)");
      var log = ui.log();

      function runParentRender(reason) {
        parentRenders += 1;

        var nextConfig;
        if (useMemoOn && memoizedConfig && memoizedConfigDep === count) {
          nextConfig = memoizedConfig;
        } else {
          nextConfig = { limit: count };
          memoizedConfig = nextConfig;
          memoizedConfigDep = count;
        }

        var nextOnAction;
        if (useCallbackOn && memoizedCallback) {
          nextOnAction = memoizedCallback;
        } else {
          nextOnAction = function () { return count; };
          memoizedCallback = nextOnAction;
        }

        var eqCount = prevCount !== null ? Object.is(prevCount, count) : false;
        var eqConfig = prevConfig !== null ? Object.is(prevConfig, nextConfig) : false;
        var eqCb = prevOnAction !== null ? Object.is(prevOnAction, nextOnAction) : false;
        var allEqual = parentRenders > 1 && eqCount && eqConfig && eqCb;

        var skipped = reactMemoOn && allEqual;
        if (skipped) {
          memoSkips += 1;
          log.add("Parent render (" + reason + ") -> React.memo HIT! Child SKIP render (cả 3 prop Object.is === true).", "ok");
        } else {
          childRenders += 1;
          var why = parentRenders === 1 ? "Mount đầu" : (!reactMemoOn ? "Child không bọc React.memo" : "Có prop Object.is === false");
          log.add("Parent render (" + reason + ") -> Child RE-RENDER #" + childRenders + " (" + why + ").", parentRenders === 1 ? "info" : "warn");
        }

        prevCount = count;
        prevConfig = nextConfig;
        prevOnAction = nextOnAction;

        renderUI({
          eqCount: eqCount,
          eqConfig: eqConfig,
          eqCb: eqCb,
          skipped: skipped,
          isMount: parentRenders === 1
        });
      }

      function renderUI(last) {
        statsPanel.body.textContent = "";
        statsPanel.body.appendChild(ui.el("div", { class: "sim-item", text: "Parent state: count=" + count + ", unrelatedNote=" + noteCount }));
        statsPanel.body.appendChild(ui.el("div", { class: "sim-item is-active", text: "Parent renders: " + parentRenders }));
        statsPanel.body.appendChild(ui.el("div", { class: "sim-item " + (last && !last.skipped && !last.isMount ? "is-bad" : "is-ok"), text: "Child renders: " + childRenders + " | Memo skips: " + memoSkips }));

        propsPanel.body.textContent = "";
        if (!last) { // chỉ xảy ra khi vừa bật/tắt một checkbox
          propsPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Đã đổi cấu hình. Nhấn một nút bên dưới để render và so sánh props." }));
          return;
        }
        if (last.isMount) {
          propsPanel.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: "Mount lần đầu — nhấn 'Đổi unrelatedNote' để thử tối ưu memo." }));
          return;
        }
        var checks = [
          { name: "count (primitive)", eq: last.eqCount },
          { name: "config (object { limit })", eq: last.eqConfig },
          { name: "onAction (callback)", eq: last.eqCb }
        ];
        for (var i = 0; i < checks.length; i++) {
          var c = checks[i];
          propsPanel.body.appendChild(ui.el("div", {
            class: "sim-item " + (c.eq ? "is-ok" : "is-bad"),
            text: c.name + ": Object.is = " + String(c.eq) + (c.eq ? " [BẰNG NHAU]" : " [THAM CHIẾU MỚI]")
          }));
        }
      }

      function init() {
        count = 0;
        noteCount = 0;
        useMemoOn = false;
        useCallbackOn = false;
        reactMemoOn = true;
        parentRenders = 0;
        childRenders = 0;
        memoSkips = 0;
        prevConfig = null;
        prevOnAction = null;
        prevCount = null;
        memoizedConfig = null;
        memoizedConfigDep = null;
        memoizedCallback = null;
        memoChk.input.checked = true;
        useMemoChk.input.checked = false;
        useCbChk.input.checked = false;
        log.clear();
        runParentRender("Mount");
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, memoChk, useMemoChk, useCbChk));
      root.appendChild(ui.controls([
        { label: "Đổi unrelatedNote (Child không dùng)", kind: "primary", onClick: function () { noteCount += 1; runParentRender("đổi unrelatedNote"); } },
        { label: "Tăng count (Child có dùng)", kind: "ghost", onClick: function () { count += 1; runParentRender("tăng count"); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, statsPanel.el, propsPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
