(function () {
  "use strict";
  var STAGES = [
    { id: "requirements", role: "Analyst agent", tools: ["read_docs", "write_spec"], evidence: "spec.md với acceptance criteria" },
    { id: "plan", role: "Planner agent", tools: ["read_repo", "write_plan"], evidence: "plan.md và danh sách rủi ro" },
    { id: "implement", role: "Developer agent", tools: ["read_repo", "edit_files", "run_shell"], evidence: "diff của branch" },
    { id: "test", role: "Tester agent", tools: ["read_repo", "run_tests"], evidence: "báo cáo test và coverage" },
    { id: "review", role: "Reviewer agent", tools: ["read_repo", "comment"], evidence: "review notes" },
    { id: "release", role: "Release agent", tools: ["read_repo", "tag", "deploy"], evidence: "checklist release và kế hoạch rollback" }
  ];
  var TOOLS = ["read_docs", "read_repo", "write_spec", "write_plan", "edit_files", "run_shell", "run_tests", "comment", "tag", "deploy"];

  Sim.register("adlc-gate", {
    title: "Agentic SDLC: quyền tool, evidence và human gate",
    hint: "Mô hình đơn giản hóa: 6 giai đoạn tuần tự, mỗi agent chỉ có danh sách tool của mình; không chuyển giai đoạn khi thiếu evidence hoặc chưa được người duyệt; từ chối đưa việc lùi một giai đoạn và xóa evidence/phê duyệt để làm lại. Agent không được tự duyệt.",
    mount: function (root, ui) {
      var s, log = ui.log(), tool = "read_docs";
      function init() { s = { i: 0, evidence: {}, approved: {}, rejects: 0, done: false }; }
      var sTool = ui.select("Tool agent muốn dùng", TOOLS.map(function (t) { return { value: t, label: t }; }), function (v) { tool = v; });
      var list = ui.panel("Pipeline");
      function cur() { return STAGES[s.i]; }
      function finished() { if (s.done) log.add("Pipeline đã hoàn tất.", "warn"); return s.done; }
      function render() {
        list.body.textContent = "";
        STAGES.forEach(function (st, i) {
          var state = s.done || i < s.i ? "XONG" : i === s.i ? "ĐANG LÀM" : "CHỜ";
          list.body.appendChild(ui.el("div", { class: "sim-item " + (state === "XONG" ? "is-ok" : state === "ĐANG LÀM" ? "is-active" : "is-muted") },
            ui.el("strong", { text: (i + 1) + ". " + st.id + " [" + state + "] " + st.role }),
            ui.el("div", { text: "Tool: " + st.tools.join(", ") + " | Evidence: " + st.evidence + " (" + (s.evidence[i] ? "đã đính kèm" : "chưa có") + ") | Human gate: " + (s.approved[i] ? "đã duyệt" : "chưa duyệt") })));
        });
        list.body.appendChild(ui.el("div", { text: "Số lần bị từ chối: " + s.rejects }));
      }
      function act(fn) { return function () { if (!finished()) fn(cur()); render(); }; }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sTool));
      root.appendChild(ui.controls([
        { label: "Agent thử tool", kind: "primary", onClick: act(function (st) {
          var ok = st.tools.indexOf(tool) >= 0;
          log.add(st.role + " gọi " + tool + " ở giai đoạn " + st.id + ": " + (ok ? "ĐƯỢC PHÉP" : "BỊ TỪ CHỐI, không nằm trong allowlist"), ok ? "ok" : "error");
        }) },
        { label: "Đính kèm evidence", kind: "ghost", onClick: act(function (st) { s.evidence[s.i] = true; log.add("Đính kèm evidence: " + st.evidence, "ok"); }) },
        { label: "Người duyệt: Approve", kind: "ghost", onClick: act(function (st) {
          if (!s.evidence[s.i]) return log.add("Không thể duyệt " + st.id + ": chưa có evidence.", "error");
          s.approved[s.i] = true; log.add("Người duyệt approve giai đoạn " + st.id, "ok");
        }) },
        { label: "Người duyệt: Reject", kind: "ghost", onClick: act(function (st) {
          s.rejects++; var back = Math.max(0, s.i - 1);
          [s.i, back].forEach(function (k) { delete s.evidence[k]; delete s.approved[k]; });
          s.i = back; log.add("Reject " + st.id + " -> việc quay lại " + STAGES[back].id + ", làm lại evidence và duyệt.", "warn");
        }) },
        { label: "Agent tự approve", kind: "ghost", onClick: act(function () { log.add("BỊ TỪ CHỐI: human gate chỉ người mới duyệt được.", "error"); }) },
        { label: "Chuyển giai đoạn", kind: "ghost", onClick: act(function (st) {
          if (!s.evidence[s.i]) return log.add("Chặn: " + st.id + " thiếu evidence.", "error");
          if (!s.approved[s.i]) return log.add("Chặn: " + st.id + " chưa được người duyệt.", "error");
          if (s.i === STAGES.length - 1) { s.done = true; return log.add("Release đã duyệt: pipeline hoàn tất.", "ok"); }
          s.i++; log.add("Sang giai đoạn " + cur().id + " (" + cur().role + ")", "info");
        }) }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, list.el, log.el));
      init(); render();
      return function () { init(); tool = "read_docs"; sTool.input.value = "read_docs"; log.clear(); render(); };
    }
  });
})();
