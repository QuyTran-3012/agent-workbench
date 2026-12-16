/* Theme controller: auto (system), light, dark */
(function () {
  var ORDER = ["auto", "light", "dark"];
  var LABELS = {
    auto: "Giao diện: Tự động (theo hệ thống)",
    light: "Giao diện: Sáng",
    dark: "Giao diện: Tối"
  };
  var ICONS = {
    auto: "◐",
    light: "☀",
    dark: "☾"
  };

  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function resolve(pref) {
    if (pref === "light" || pref === "dark") return pref;
    return media && media.matches ? "dark" : "light";
  }

  function apply(pref) {
    var p = ORDER.indexOf(pref) >= 0 ? pref : "auto";
    var resolved = resolve(p);
    document.documentElement.setAttribute("data-theme", resolved);
    document.documentElement.setAttribute("data-theme-pref", p);

    var btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.textContent = ICONS[p];
      btn.setAttribute("aria-label", LABELS[p]);
      btn.setAttribute("title", LABELS[p] + " — bấm để đổi");
    }
  }

  function getPref() {
    if (window.FILProgress) return window.FILProgress.get().theme;
    return document.documentElement.getAttribute("data-theme-pref") || "auto";
  }

  function cycle() {
    var cur = getPref();
    var idx = ORDER.indexOf(cur);
    var next = ORDER[(idx + 1) % ORDER.length];
    if (window.FILProgress) {
      window.FILProgress.setTheme(next);
    }
    apply(next);
    return next;
  }

  document.addEventListener("DOMContentLoaded", function () {
    apply(getPref());
    var btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.addEventListener("click", cycle);
    }
    if (window.FILProgress) {
      window.FILProgress.onChange(function (st) {
        apply(st.theme);
      });
    }
  });

  if (media && typeof media.addEventListener === "function") {
    media.addEventListener("change", function () {
      if (getPref() === "auto") apply("auto");
    });
  }

  window.FILTheme = { apply: apply, cycle: cycle };
})();
