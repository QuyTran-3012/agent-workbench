(function () {
  "use strict";

  var BUNDLE_MS = 320;
  var HYDRATE_MS = 120;

  // net = 1 RTT (ms), srv = thời gian server/DB cho dữ liệu trang. Bỏ qua TCP/TLS, CSS, ảnh.
  function computeTimeline(strategy, net, srv) {
    var htmlAt, visibleAt, interactiveAt, note;
    var jsReady = function (htmlTime) { return htmlTime + net + BUNDLE_MS; }; // trình duyệt thấy <script> trong HTML rồi mới tải JS
    if (strategy === "CSR") {
      htmlAt = net;
      var jsAt = jsReady(htmlAt);
      visibleAt = jsAt + net + srv; // JS chạy xong mới gọi API: thêm 1 RTT + thời gian server
      interactiveAt = visibleAt;
      note = "HTML rỗng đến sớm nhưng người dùng thấy trắng/spinner: JS tải xong (+1 RTT) rồi mới gọi API (+1 RTT + server). Render xong là tương tác được ngay.";
    } else if (strategy === "SSR") {
      htmlAt = net + srv;
      visibleAt = htmlAt;
      interactiveAt = jsReady(htmlAt) + HYDRATE_MS;
      note = "Server chờ dữ liệu + render rồi mới gửi HTML đầy đủ; nhìn thấy ngay khi HTML đến nhưng chỉ tương tác sau khi tải JS và hydrate.";
    } else if (strategy === "SSG" || strategy === "ISR") {
      htmlAt = net;
      visibleAt = htmlAt;
      interactiveAt = jsReady(htmlAt) + HYDRATE_MS;
      note = strategy === "SSG"
        ? "HTML build sẵn trên CDN: không tốn thời gian server mỗi request (mô hình này coi CDN trả về sau 1 RTT)."
        : "Lần trúng cache (HIT/STALE) giống SSG; chỉ lần MISS đầu tiên tốn thêm thời gian server như SSR (xem bảng cache bên dưới).";
    } else {
      htmlAt = net;
      visibleAt = net + srv; // phần dữ liệu chậm được stream đến sau shell
      interactiveAt = Math.max(visibleAt, jsReady(htmlAt)) + HYDRATE_MS;
      note = "Streaming RSC: shell + Suspense fallback đến sau 1 RTT (thấy fallback ngay), phần chậm stream về sau " + srv + "ms. Hydrate chạy khi có đủ JS; đoạn đến muộn hydrate chọn lọc sau đó (mô hình đơn giản hóa: gộp thành một mốc).";
    }
    return { htmlAt: htmlAt, visibleAt: visibleAt, interactiveAt: interactiveAt, note: note };
  }

  Sim.register("render-strategy", {
    title: "Render Strategies & ISR Stale-While-Revalidate",
    hint: "Điều chỉnh Network RTT, thời gian Server và ISR revalidate (giây) để tính timeline TTFB / nội dung dữ liệu / TTI (FCP của fallback hay spinner có thể sớm hơn mốc nội dung) và gửi các request ISR liên tiếp. Mô hình đơn giản hóa: JS bundle=320ms, hydrate=120ms, CDN trả về sau 1 RTT, bỏ qua TCP/TLS/CSS/ảnh. Request ISR kế tiếp cách nhau số giây bạn chọn.",
    mount: function (root, ui) {
      var strategy = "ISR";
      var netMs = 120;
      var srvMs = 450;
      var revalSec = 5;

      // ISR Cache state (in seconds timeline)
      var nowSec = 0;
      var cacheCreatedAt = null;
      var regenFinishAt = null;
      var cacheGen = 0;
      var reqCount = 0;

      var stratSel = ui.select("Chiến lược:", [
        { value: "CSR", label: "CSR (Client-Side Rendering)" },
        { value: "SSR", label: "SSR (Server-Side Rendering)" },
        { value: "SSG", label: "SSG (Static Site Generation)" },
        { value: "ISR", label: "ISR (Incremental Static Regeneration)" },
        { value: "RSC", label: "Streaming RSC (React Server Components)" }
      ], function (v) { strategy = v; renderTimeline(); });

      var netRange = ui.range("Network (ms):", { min: 40, max: 600, step: 20, value: 120 }, function (v) { netMs = v; renderTimeline(); });
      var srvRange = ui.range("Server time (ms):", { min: 50, max: 1200, step: 50, value: 450 }, function (v) { srvMs = v; renderTimeline(); });
      var revRange = ui.range("ISR revalidate (giây):", { min: 2, max: 20, step: 1, value: 5 }, function (v) { revalSec = v; renderIsrStatus(); });

      var gapSec = 3;
      var gapRange = ui.range("Request kế tiếp sau (giây):", { min: 0, max: 15, step: 1, value: 3 }, function (v) { gapSec = v; });
      var timePanel = ui.panel("Timeline ước tính (ms)");
      var isrPanel = ui.panel("Trạng thái Cache ISR (Stale-While-Revalidate)");
      var log = ui.log();

      function barRow(label, ms, maxMs, cls) {
        var pct = Math.min(100, Math.round((ms / maxMs) * 100));
        var blocks = Math.max(1, Math.round(pct / 10));
        var ascii = "";
        for (var i = 0; i < blocks; i++) ascii += "█";
        return ui.el("div", {
          class: "sim-item " + cls,
          text: label + ": " + ms + " ms (" + pct + "%) " + ascii
        });
      }

      function renderTimeline() {
        var tl = computeTimeline(strategy, netMs, srvMs);
        var maxMs = Math.max(tl.interactiveAt, 1000);
        timePanel.body.textContent = "";
        timePanel.body.appendChild(barRow("1. HTML đến (TTFB)", tl.htmlAt, maxMs, "is-ok"));
        timePanel.body.appendChild(barRow("2. Nội dung dữ liệu thấy được", tl.visibleAt, maxMs, "is-active"));
        timePanel.body.appendChild(barRow("3. Tương tác được (TTI)", tl.interactiveAt, maxMs, "is-muted"));
        timePanel.body.appendChild(ui.el("div", { class: "sim-item", text: tl.note }));
        renderIsrStatus();
      }

      function sendIsrRequest(dtSec) {
        nowSec += dtSec;
        reqCount += 1;
        if (regenFinishAt !== null && nowSec >= regenFinishAt) {
          cacheCreatedAt = regenFinishAt;
          cacheGen += 1;
          regenFinishAt = null;
          log.add("t=" + nowSec.toFixed(1) + "s: Background rebuild xong -> Cache nâng lên v" + cacheGen + ".", "ok");
        }

        var state = "";
        var ttfb = netMs;
        var kind = "ok";
        if (cacheCreatedAt === null) {
          cacheGen = 1;
          cacheCreatedAt = nowSec;
          ttfb = netMs + srvMs;
          state = "MISS -> POPULATE (v1)";
          kind = "warn";
        } else {
          var age = nowSec - cacheCreatedAt;
          if (age <= revalSec) {
            state = "HIT [FRESH] (v" + cacheGen + ", age=" + age.toFixed(1) + "s <= " + revalSec + "s)";
            kind = "ok";
          } else {
            state = "STALE [SWR] (trả v" + cacheGen + " cũ ngay, age=" + age.toFixed(1) + "s > " + revalSec + "s)";
            kind = "warn";
            if (regenFinishAt === null) {
              regenFinishAt = nowSec + srvMs / 1000;
              log.add("Kích hoạt rebuild nền (mất " + (srvMs / 1000).toFixed(2) + "s, xong lúc t=" + regenFinishAt.toFixed(2) + "s).", "info");
            }
          }
        }
        log.add("Req #" + reqCount + " lúc t=" + nowSec.toFixed(1) + "s -> " + state + " | TTFB=" + ttfb + "ms", kind);
        renderIsrStatus();
      }

      function renderIsrStatus() {
        isrPanel.body.textContent = "";
        var age = cacheCreatedAt === null ? 0 : (nowSec - cacheCreatedAt);
        var stateTxt = cacheCreatedAt === null ? "TRỐNG (chưa có request)" : (age <= revalSec ? "FRESH" : "STALE (hết hạn revalidate)");
        isrPanel.body.appendChild(ui.el("div", {
          class: "sim-item " + (cacheCreatedAt === null ? "is-muted" : (age <= revalSec ? "is-ok" : "is-bad")),
          text: "Đồng hồ t=" + nowSec.toFixed(1) + "s | Cache: v" + cacheGen + " | Trạng thái: " + stateTxt
        }));
        isrPanel.body.appendChild(ui.el("div", {
          class: "sim-item is-muted",
          text: regenFinishAt !== null ? ("Đang rebuild nền, hoàn tất lúc t=" + regenFinishAt.toFixed(2) + "s") : "Không có job rebuild nền đang chạy"
        }));
      }

      function init() {
        strategy = "ISR";
        netMs = 120;
        srvMs = 450;
        revalSec = 5;
        nowSec = 0;
        cacheCreatedAt = null;
        regenFinishAt = null;
        cacheGen = 0;
        reqCount = 0;
        stratSel.input.value = "ISR";
        netRange.sync(120);
        srvRange.sync(450);
        revRange.sync(5);
        gapSec = 3;
        gapRange.sync(3);
        log.clear();
        log.add("Gửi request ISR đầu tiên (MISS), rồi chỉnh khoảng cách để thấy HIT -> STALE -> HIT.", "info");
        renderTimeline();
      }

      root.appendChild(ui.el("div", { class: "sim-controls" }, stratSel, netRange, srvRange, revRange));
      root.appendChild(ui.el("div", { class: "sim-controls" }, gapRange));
      root.appendChild(ui.controls([
        { label: "Gửi request ISR (sau khoảng đã chọn)", kind: "primary", onClick: function () { sendIsrRequest(gapSec); } },
        { label: "Gửi request ngay (+0s)", kind: "ghost", onClick: function () { sendIsrRequest(0); } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, timePanel.el, isrPanel.el));
      root.appendChild(log.el);
      init();

      return init;
    }
  });
})();
