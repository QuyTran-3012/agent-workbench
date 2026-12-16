/* Global offline search modal (Ctrl+K or /) with Vietnamese diacritic-insensitive matching and keyboard navigation */
(function () {
  var GROUP_ORDER = ["lesson", "question", "case", "skill", "project", "term"];
  var GROUP_LABELS = {
    lesson: "Bài học",
    question: "Câu hỏi phỏng vấn",
    case: "Production Cases",
    skill: "Kỹ năng CV",
    project: "Dự án",
    term: "Thuật ngữ"
  };

  function stripVi(str) {
    return String(str || "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  window.FILNormalize = stripVi;

  var indexed = null;
  function getItems() {
    if (indexed) return indexed;
    var raw = (window.FIL_DATA && window.FIL_DATA.searchIndex) || [];
    indexed = new Array(raw.length);
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      indexed[i] = {
        k: item.k,
        t: item.t || "",
        s: item.s || "",
        u: item.u || "",
        b: item.b || "",
        _titleNorm: stripVi(item.t || ""),
        _allNorm: stripVi((item.t || "") + " " + (item.s || "") + " " + (item.kw || ""))
      };
    }
    return indexed;
  }

  function isEditable(el) {
    if (!el) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var modal = document.getElementById("search-modal");
    var openBtn = document.getElementById("search-open");
    var closeBtn = document.getElementById("search-close");
    var input = document.getElementById("search-input");
    var meta = document.getElementById("search-meta");
    var resultsEl = document.getElementById("search-results");
    if (!modal || !input || !resultsEl) return;

    var relRoot = document.documentElement.getAttribute("data-root") || "";
    var activeIdx = -1;
    var lastFocused = null;
    var flatLinks = [];

    function openModal() {
      if (!modal.hidden) return;
      lastFocused = document.activeElement;
      modal.hidden = false;
      input.value = "";
      renderQuery("");
      input.focus();
    }

    function closeModal() {
      if (modal.hidden) return;
      modal.hidden = true;
      input.blur();
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    }

    function updateSelection(nextIdx) {
      if (!flatLinks.length) {
        activeIdx = -1;
        return;
      }
      if (nextIdx < 0) nextIdx = flatLinks.length - 1;
      if (nextIdx >= flatLinks.length) nextIdx = 0;
      activeIdx = nextIdx;
      for (var i = 0; i < flatLinks.length; i++) {
        var sel = i === activeIdx;
        flatLinks[i].classList.toggle("is-selected", sel);
        flatLinks[i].setAttribute("aria-selected", sel ? "true" : "false");
        if (sel) flatLinks[i].scrollIntoView({ block: "nearest" });
      }
    }

    function renderQuery(rawQuery) {
      var q = stripVi(rawQuery).trim();
      var items = getItems();
      resultsEl.textContent = "";
      flatLinks = [];
      activeIdx = -1;

      if (!q) {
        meta.textContent = "Tổng " + items.length + " mục (bài học, câu hỏi, case, kỹ năng, dự án, thuật ngữ). Gõ để tìm...";
        // Show quick sample of lessons
        var initial = [];
        for (var i = 0; i < items.length && initial.length < 8; i++) {
          if (items[i].k === "lesson") initial.push(items[i]);
        }
        renderGroups({ lesson: initial }, 0);
        return;
      }

      var tokens = q.split(/\s+/).filter(Boolean);
      var grouped = {};
      for (var g = 0; g < GROUP_ORDER.length; g++) grouped[GROUP_ORDER[g]] = [];
      var totalMatches = 0;

      for (var j = 0; j < items.length; j++) {
        var it = items[j];
        var ok = true;
        for (var t = 0; t < tokens.length; t++) {
          if (it._allNorm.indexOf(tokens[t]) === -1) {
            ok = false;
            break;
          }
        }
        if (ok) {
          totalMatches += 1;
          var arr = grouped[it.k] || (grouped[it.k] = []);
          if (arr.length < 8) arr.push(it);
        }
      }

      meta.textContent = totalMatches
        ? "Tìm thấy " + totalMatches + " kết quả (hiển thị tối đa 8 mục mỗi nhóm)."
        : "Không tìm thấy kết quả phù hợp.";
      renderGroups(grouped, totalMatches);
    }

    function renderGroups(grouped) {
      var frag = document.createDocumentFragment();
      for (var g = 0; g < GROUP_ORDER.length; g++) {
        var kind = GROUP_ORDER[g];
        var list = grouped[kind];
        if (!list || !list.length) continue;

        var titleEl = document.createElement("div");
        titleEl.className = "search-group-title";
        titleEl.textContent = GROUP_LABELS[kind] || kind;
        frag.appendChild(titleEl);

        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          var a = document.createElement("a");
          a.className = "search-item";
          a.setAttribute("role", "option");
          a.setAttribute("aria-selected", "false");
          a.href = relRoot + item.u;

          var top = document.createElement("div");
          top.className = "search-item-top";

          var titleSpan = document.createElement("span");
          titleSpan.textContent = item.t;
          top.appendChild(titleSpan);

          if (item.b) {
            var badge = document.createElement("span");
            badge.className = "badge badge-neutral";
            badge.textContent = item.b;
            top.appendChild(badge);
          }

          var sub = document.createElement("div");
          sub.className = "search-item-sub";
          sub.textContent = item.s;

          a.appendChild(top);
          a.appendChild(sub);
          frag.appendChild(a);
          flatLinks.push(a);
        }
      }
      resultsEl.appendChild(frag);
      if (flatLinks.length) updateSelection(0);
    }

    if (openBtn) openBtn.addEventListener("click", openModal);
    if (closeBtn) closeBtn.addEventListener("click", closeModal);

    modal.addEventListener("click", function (e) {
      if (e.target === modal) {
        closeModal();
        return;
      }
      var link = e.target.closest("a.search-item");
      if (link) {
        closeModal();
        var hashIdx = link.href.indexOf("#");
        if (hashIdx !== -1 && link.href.slice(0, hashIdx) === window.location.href.split("#")[0]) {
          if (window.FILNav) window.FILNav.openTargetDetails(link.href.slice(hashIdx));
        }
      }
    });

    input.addEventListener("input", function () {
      renderQuery(input.value);
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        updateSelection(activeIdx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        updateSelection(activeIdx - 1);
      } else if (e.key === "Enter" && activeIdx >= 0 && flatLinks[activeIdx]) {
        e.preventDefault();
        flatLinks[activeIdx].click();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      }
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (modal.hidden) openModal();
        else closeModal();
      } else if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && modal.hidden && !isEditable(document.activeElement)) {
        e.preventDefault();
        openModal();
      } else if (e.key === "Escape" && !modal.hidden) {
        e.preventDefault();
        closeModal();
      }
    });
  });
})();
