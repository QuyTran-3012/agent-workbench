(function () {
  "use strict";
  var USERS = {
    alice: { role: "manager", dept: "sales", projects: ["p1"] },
    bob: { role: "employee", dept: "sales", projects: ["p1", "p2"] },
    carol: { role: "employee", dept: "hr", projects: ["p3"] },
    dave: { role: "admin", dept: "it", projects: [] }
  };
  var RES = {
    "invoice-1": { dept: "sales", project: "p1", secret: false },
    "report-2": { dept: "sales", project: "p2", secret: false },
    "salary-3": { dept: "hr", project: "p3", secret: true }
  };
  var RULES = [
    { id: "R1", effect: "deny", text: "Tài liệu hr-confidential chỉ phòng hr", match: function (u, a, r) { return r.secret && u.dept !== "hr"; } },
    { id: "R2", effect: "deny", text: "Chỉ admin được delete", match: function (u, a) { return a === "delete" && u.role !== "admin"; } },
    { id: "R3", effect: "allow", text: "admin: mọi hành động", match: function (u) { return u.role === "admin"; } },
    { id: "R4", effect: "allow", text: "manager: read/update/approve trong phòng ban của mình", match: function (u, a, r) { return u.role === "manager" && ["read", "update", "approve"].indexOf(a) >= 0 && r.dept === u.dept; } },
    { id: "R5", effect: "allow", text: "employee: read/update tài liệu thuộc project được gán", match: function (u, a, r) { return u.role === "employee" && (a === "read" || a === "update") && u.projects.indexOf(r.project) >= 0; } }
  ];
  function evaluate(u, a, r) {
    var trace = RULES.map(function (rule) { return { rule: rule, hit: rule.match(u, a, r) }; });
    var deny = trace.filter(function (t) { return t.hit && t.rule.effect === "deny"; })[0];
    var allow = trace.filter(function (t) { return t.hit && t.rule.effect === "allow"; })[0];
    return { trace: trace, allow: !deny && !!allow, why: deny ? "bị từ chối bởi " + deny.rule.id + " (deny thắng allow)" : allow ? "được phép bởi " + allow.rule.id : "không rule nào khớp -> deny by default" };
  }

  Sim.register("rbac", {
    title: "RBAC với phạm vi phòng ban và project",
    hint: "Mô hình đơn giản hóa: 4 user, 3 tài nguyên, 5 rule được xét theo thứ tự; chính sách là deny thắng allow, không khớp thì từ chối. Thật ra kiểm tra quyền phải nằm ở server (và ở tầng dữ liệu); ẩn nút trên UI chỉ là trải nghiệm.",
    mount: function (root, ui) {
      var user = "bob", action = "read", res = "invoice-1", apiCheck = true, called = null;
      function opts(o) { return Object.keys(o).map(function (k) { return { value: k, label: k + (o[k].role ? " (" + o[k].role + ", " + o[k].dept + ")" : " (" + o[k].dept + ", " + o[k].project + ")") }; }); }
      function change(f) { return function (v) { f(v); called = null; render(); }; }
      var sU = ui.select("User", opts(USERS), change(function (v) { user = v; }));
      var sA = ui.select("Action", ["read", "update", "delete", "approve"].map(function (a) { return { value: a, label: a }; }), change(function (v) { action = v; }));
      var sR = ui.select("Resource", opts(RES), change(function (v) { res = v; }));
      var cApi = ui.checkbox("API kiểm tra quyền (bỏ chọn: chỉ ẩn nút trên UI)", true, change(function (v) { apiCheck = v; }));
      var pRules = ui.panel("Xét từng rule"), pOut = ui.panel("Quyết định");
      function render() {
        var r = evaluate(USERS[user], action, RES[res]);
        pRules.body.textContent = ""; pOut.body.textContent = "";
        r.trace.forEach(function (t) {
          pRules.body.appendChild(ui.el("div", { class: "sim-item " + (t.hit ? (t.rule.effect === "allow" ? "is-ok" : "is-bad") : "is-muted"), text: t.rule.id + " [" + t.rule.effect.toUpperCase() + "] " + t.rule.text + ": " + (t.hit ? "KHỚP" : "không khớp") }));
        });
        pOut.body.appendChild(ui.el("div", { class: "sim-item " + (r.allow ? "is-ok" : "is-bad"), text: (r.allow ? "ALLOW" : "DENY") + ": " + r.why }));
        pOut.body.appendChild(ui.el("div", { text: "UI: nút '" + action + "' " + (r.allow ? "hiển thị" : "bị ẩn") + "." }));
        if (called !== null) pOut.body.appendChild(ui.el("div", { class: "sim-item " + (called.leak ? "is-bad" : called.status === 200 ? "is-ok" : "is-muted"), text: called.text }));
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, sU, sA, sR, cApi));
      root.appendChild(ui.controls([{ label: "Gọi API trực tiếp (bỏ qua UI)", kind: "primary", onClick: function () {
        var r = evaluate(USERS[user], action, RES[res]), status = apiCheck && !r.allow ? 403 : 200, leak = status === 200 && !r.allow;
        called = { status: status, leak: leak, text: "curl -X " + action.toUpperCase() + " /api/" + res + " (user " + user + ") -> " + status + (leak ? " | LỘ QUYỀN: policy từ chối nhưng API vẫn thực hiện" : status === 403 ? " Forbidden: server chặn đúng" : " OK") };
        render();
      } }]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pRules.el, pOut.el));
      sU.input.value = "bob"; render();
      return function () { user = "bob"; action = "read"; res = "invoice-1"; apiCheck = true; called = null; sU.input.value = user; sA.input.value = action; sR.input.value = res; cApi.input.checked = true; render(); };
    }
  });
})();
