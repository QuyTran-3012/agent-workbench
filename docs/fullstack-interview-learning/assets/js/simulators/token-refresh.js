(function () {
  "use strict";
  Sim.register("token-refresh", {
    title: "Access token, Refresh rotation và Reuse detection",
    hint: "Mô hình đơn giản hóa: đồng hồ bấm tay, access token là JWT stateless (server API chỉ kiểm tra hạn), refresh token xoay mỗi lần dùng và token đã dùng mà xuất hiện lại sẽ thu hồi cả family. 3 request chạy gần như đồng thời nên đều mang cùng refresh token. Không mô hình hóa grace period (nhiều IdP cho phép vài giây).",
    mount: function (root, ui) {
      var ttl = 5, single = false, s, log = ui.log();
      function issue() { s.atN++; s.at = { id: "at" + s.atN, exp: s.t + ttl }; }
      function init() { s = { t: 0, atN: 0, rtN: 1, at: null, rt: "rt1", tokens: [{ id: "rt1", status: "current" }], revoked: false, loggedIn: true, refreshCalls: 0 }; issue(); }
      function say(m, k) { log.add("t=" + s.t + "s | " + m, k || "info"); }
      function refresh(presented, who) {
        s.refreshCalls++;
        if (s.revoked) { say(who + ": POST /token (" + presented + ") -> invalid_grant, family đã bị thu hồi", "error"); return false; }
        var rec = s.tokens.filter(function (x) { return x.id === presented; })[0];
        if (!rec || rec.status !== "current") {
          s.revoked = true; s.tokens.forEach(function (x) { x.status = "revoked"; });
          say(who + ": dùng lại " + presented + " đã xoay -> REUSE DETECTED, thu hồi toàn bộ token family", "error"); return false;
        }
        rec.status = "used"; s.rtN++; var nid = "rt" + s.rtN; s.tokens.push({ id: nid, status: "current" });
        s.rt = nid; issue(); say(who + ": POST /token (" + presented + ") -> cấp " + s.at.id + " + " + nid + " (" + presented + " bị đánh dấu đã dùng)", "ok");
        return true;
      }
      function logout(why) { s.loggedIn = false; say("Client xóa phiên, người dùng bị đăng xuất: " + why, "warn"); }
      function burst() {
        if (!s.loggedIn) return say("Đã đăng xuất, hãy đăng nhập lại.", "warn");
        var reqs = ["r1", "r2", "r3"];
        if (s.t < s.at.exp) return reqs.forEach(function (r) { say(r + " GET /api (" + s.at.id + ") -> 200", "ok"); });
        reqs.forEach(function (r) { say(r + " GET /api (" + s.at.id + " đã hết hạn) -> 401", "warn"); });
        if (single) {
          say("Single-flight: r1 mở 1 promise refresh, r2 và r3 chờ chung promise đó", "info");
          if (!refresh(s.rt, "single-flight")) return logout("refresh thất bại");
          reqs.forEach(function (r) { say(r + " gửi lại với " + s.at.id + " -> 200", "ok"); });
        } else {
          var captured = s.rt, failed = 0;
          reqs.forEach(function (r) { if (refresh(captured, r)) say(r + " gửi lại -> 200", "ok"); else failed++; });
          if (failed) logout(failed + " request refresh bị từ chối do refresh trùng");
        }
      }
      var rTtl = ui.range("TTL access token (giây)", { min: 1, max: 30, step: 1, value: 5 }, function (v) { ttl = v; say("TTL mới áp dụng cho access token cấp sau: " + v + "s"); render(); });
      var cSingle = ui.checkbox("Single-flight refresh (gộp refresh đồng thời)", false, function (v) { single = v; });
      var pc = ui.panel("Client"), ps = ui.panel("Authorization server");
      function render() {
        pc.body.textContent = ""; ps.body.textContent = "";
        var exp = s.t >= s.at.exp;
        pc.body.appendChild(ui.el("div", { class: "sim-item " + (s.loggedIn ? "is-ok" : "is-bad"), text: s.loggedIn ? "Đang đăng nhập" : "Đã đăng xuất" }));
        pc.body.appendChild(ui.el("div", { class: "sim-item " + (exp ? "is-bad" : "is-ok"), text: "Đồng hồ " + s.t + "s | " + s.at.id + " " + (exp ? "ĐÃ HẾT HẠN" : "còn " + (s.at.exp - s.t) + "s") + " | refresh token: " + s.rt }));
        ps.body.appendChild(ui.el("div", { class: "sim-item " + (s.revoked ? "is-bad" : "is-ok"), text: "Token family: " + (s.revoked ? "ĐÃ THU HỒI" : "đang hoạt động") + " | lượt gọi /token: " + s.refreshCalls }));
        s.tokens.forEach(function (x) { ps.body.appendChild(ui.el("div", { class: "sim-item " + (x.status === "current" ? "is-ok" : "is-muted"), text: x.id + ": " + (x.status === "current" ? "đang dùng" : x.status === "used" ? "đã dùng (đã xoay)" : "đã thu hồi") })); });
      }
      function tick(n) { s.t += n; render(); }
      root.appendChild(ui.el("div", { class: "sim-controls" }, rTtl, cSingle));
      root.appendChild(ui.controls([
        { label: "Gửi 3 request song song", kind: "primary", onClick: function () { burst(); render(); } },
        { label: "Tua +1s", kind: "ghost", onClick: function () { tick(1); } },
        { label: "Tua tới khi access token hết hạn", kind: "ghost", onClick: function () { tick(Math.max(0, s.at.exp - s.t)); } },
        { label: "Kẻ trộm dùng refresh token cũ", kind: "ghost", onClick: function () {
          var old = s.tokens.filter(function (x) { return x.id !== s.rt; })[0];
          if (!old) say("Chưa có refresh token cũ nào: cần ít nhất một lần refresh trước.", "warn"); else refresh(old.id, "Kẻ trộm");
          render();
        } },
        { label: "Đăng nhập lại", kind: "ghost", onClick: function () { var t = s.t; init(); s.t = t; issue(); say("Đăng nhập lại: family mới", "ok"); render(); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pc.el, ps.el));
      root.appendChild(log.el);
      init(); render();
      return function () { ttl = 5; single = false; rTtl.sync(5); cSingle.input.checked = false; init(); log.clear(); render(); };
    }
  });
})();
