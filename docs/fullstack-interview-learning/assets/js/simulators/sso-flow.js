(function () {
  "use strict";
  // Hash minh họa thay cho SHA-256 (PKCE thật: BASE64URL(SHA256(verifier))).
  function s256(v) { var h = 2166136261; for (var i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 16777619); } return "ch_" + (h >>> 0).toString(36); }

  Sim.register("sso-flow", {
    title: "SSO: Authorization Code + PKCE",
    hint: "Mô hình đơn giản hóa 4 bên: browser, app A, app B, IdP. Hàm S256 được thay bằng hash minh họa, chữ ký id_token không được kiểm thật, logout theo kiểu OIDC RP-initiated + back-channel. Bật các lỗi rồi bấm Bước kế để xem dừng ở đâu.",
    mount: function (root, ui) {
      var opt, s, queue, log = ui.log();
      function init() {
        opt = { badState: false, replay: false, badVerifier: false, backchannel: true };
        s = { n: 0, idp: null, apps: { A: null, B: null }, codes: {}, flow: null, failed: null, step: 0 };
        queue = [];
      }
      function rnd(p) { s.n++; return p + "_" + (s.n * 7919 % 9973).toString(36); }
      function fail(why) { s.failed = why; queue = []; log.add("Bước " + s.step + " THẤT BẠI: " + why, "error"); }
      function ok(m) { log.add("Bước " + s.step + ": " + m, "ok"); }
      function loginSteps(app) {
        var f = s.flow = { app: app };
        return [
          function () { f.state = rnd("st"); f.nonce = rnd("nc"); f.verifier = rnd("verifier"); f.challenge = s256(f.verifier); ok("App " + app + " tạo state, nonce, code_verifier; code_challenge = S256(verifier), lưu theo phiên trình duyệt."); },
          function () { ok("Browser được 302 tới IdP /authorize?response_type=code&scope=openid&client_id=app-" + app + "&state=" + f.state + "&nonce=" + f.nonce + "&code_challenge=" + f.challenge + "&code_challenge_method=S256."); },
          function () {
            if (s.idp) ok("IdP thấy session cookie còn hiệu lực -> KHÔNG hỏi mật khẩu (đây là SSO).");
            else { s.idp = { user: "alice", sid: rnd("sid") }; ok("IdP chưa có session -> hiện form đăng nhập, người dùng xác thực, IdP đặt session cookie " + s.idp.sid + "."); }
          },
          function () { f.code = rnd("code"); s.codes[f.code] = { challenge: f.challenge, nonce: f.nonce, used: false }; f.returned = opt.badState ? "st_attacker" : f.state; ok("IdP 302 về redirect_uri?code=" + f.code + "&state=" + f.returned + "."); },
          function () { if (f.returned !== f.state) return fail("state trả về (" + f.returned + ") khác state đã lưu (" + f.state + ") -> App " + app + " từ chối (chống CSRF), không đổi code."); ok("App " + app + " so khớp state: đúng."); },
          function () {
            var sent = opt.badVerifier ? f.verifier + "_x" : f.verifier, c = s.codes[f.code];
            if (c.used) return fail("invalid_grant: code đã dùng.");
            if (s256(sent) !== c.challenge) return fail("invalid_grant: S256(code_verifier) = " + s256(sent) + " không khớp code_challenge " + c.challenge + " (PKCE).");
            c.used = true; f.idToken = { iss: "idp", aud: "app-" + app, sub: s.idp.user, nonce: c.nonce, sid: s.idp.sid }; ok("POST /token (code + code_verifier, kênh server-to-server) -> access_token, refresh_token, id_token.");
          },
          function () { if (f.idToken.nonce !== f.nonce || f.idToken.aud !== "app-" + app) return fail("id_token sai nonce/aud."); s.apps[app] = { sid: f.idToken.sid }; ok("App " + app + " kiểm chữ ký, iss, aud, exp và nonce của id_token -> tạo session riêng của app."); }
        ].concat(opt.replay ? [function () {
          if (s.codes[f.code].used) return fail("Code bị gửi lại lần hai -> IdP trả invalid_grant và (RFC 6749 §4.1.2) nên thu hồi token đã cấp từ code này.");
        }] : []);
      }
      function logoutSteps(app) {
        return [
          function () { ok("App " + app + " xóa session của mình và 302 tới IdP end_session?id_token_hint=..."); s.apps[app] = null; },
          function () { s.idp = null; ok("IdP hủy session SSO."); },
          function () {
            var other = app === "A" ? "B" : "A";
            if (!opt.backchannel) return ok("Không bật back-channel logout: App " + other + (s.apps[other] ? " VẪN CÒN session (đăng xuất không đồng bộ)." : " chưa có session."));
            s.apps[other] = null; ok("IdP gửi logout_token (back-channel) tới app còn lại -> App " + other + " xóa session theo sid.");
          }
        ];
      }
      function start(steps, title) { queue = steps; s.failed = null; s.step = 0; log.add("Bắt đầu: " + title + ". Bấm Bước kế.", "info"); render(); }
      function next() {
        if (!queue.length) { log.add("Không còn bước nào. Chọn đăng nhập hoặc đăng xuất.", "warn"); return; }
        s.step++; queue.shift()(); render();
      }
      var chks = [["badState", "Lỗi: state bị sửa trên đường về"], ["replay", "Lỗi: code bị gửi lại (replay)"], ["badVerifier", "Lỗi: sai code_verifier"], ["backchannel", "Back-channel logout"]];
      var boxes, state = ui.panel("Trạng thái session và giá trị của flow");
      function render() {
        state.body.textContent = "";
        function row(t, good) { state.body.appendChild(ui.el("div", { class: "sim-item " + (good ? "is-ok" : "is-muted"), text: t })); }
        row("IdP session: " + (s.idp ? s.idp.user + " (" + s.idp.sid + ")" : "không có"), s.idp);
        ["A", "B"].forEach(function (a) { row("App " + a + " session: " + (s.apps[a] ? "đã đăng nhập (sid " + s.apps[a].sid + ")" : "chưa đăng nhập"), s.apps[a]); });
        if (s.flow && s.flow.state) row("Flow app " + s.flow.app + ": state=" + s.flow.state + " | nonce=" + s.flow.nonce + " | verifier=" + s.flow.verifier + " | challenge=" + s.flow.challenge + (s.flow.code ? " | code=" + s.flow.code : ""), false);
        state.body.appendChild(ui.el("div", { text: s.failed ? "Kết quả: dừng ở bước " + s.step : queue.length ? "Còn " + queue.length + " bước" : "Không có bước đang chờ" }));
      }
      init();
      boxes = chks.map(function (c) { return ui.checkbox(c[1], opt[c[0]], function (v) { opt[c[0]] = v; }); });
      root.appendChild(ui.el("div", { class: "sim-controls" }, boxes[0], boxes[1], boxes[2], boxes[3]));
      root.appendChild(ui.controls([
        { label: "Đăng nhập App A", kind: "ghost", onClick: function () { start(loginSteps("A"), "đăng nhập App A"); } },
        { label: "Đăng nhập App B", kind: "ghost", onClick: function () { start(loginSteps("B"), "đăng nhập App B"); } },
        { label: "Đăng xuất từ App A", kind: "ghost", onClick: function () { start(logoutSteps("A"), "đăng xuất toàn cục"); } },
        { label: "Bước kế", kind: "primary", onClick: next }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, state.el, log.el));
      render();
      return function () { init(); boxes.forEach(function (b, i) { b.input.checked = opt[chks[i][0]]; }); log.clear(); render(); };
    }
  });
})();
