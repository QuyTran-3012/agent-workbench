/* Sidebar drawer with focus trap, sticky TOC highlight, hash target opening, code copy, and flow diagrams */
(function () {
  function getFocusable(root) {
    return Array.prototype.slice.call(
      root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
  }

  function setupDrawer() {
    var sidebar = document.getElementById("sidebar");
    var openBtn = document.getElementById("sidebar-open");
    var closeBtn = document.getElementById("sidebar-close");
    var backdrop = document.getElementById("sidebar-backdrop");
    if (!sidebar || !openBtn || !backdrop) return;

    var lastFocused = null;

    function openDrawer() {
      lastFocused = document.activeElement;
      sidebar.classList.add("is-open");
      backdrop.hidden = false;
      openBtn.setAttribute("aria-expanded", "true");
      if (closeBtn) closeBtn.focus();
    }

    function closeDrawer() {
      if (!sidebar.classList.contains("is-open")) return;
      sidebar.classList.remove("is-open");
      backdrop.hidden = true;
      openBtn.setAttribute("aria-expanded", "false");
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    }

    openBtn.addEventListener("click", openDrawer);
    if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
    backdrop.addEventListener("click", closeDrawer);

    document.addEventListener("keydown", function (e) {
      if (!sidebar.classList.contains("is-open")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer();
        return;
      }
      if (e.key === "Tab") {
        var focusable = getFocusable(sidebar);
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    document.addEventListener("focusin", function (e) {
      if (!sidebar.classList.contains("is-open") || sidebar.contains(e.target)) return;
      var focusable = getFocusable(sidebar);
      if (focusable.length) focusable[0].focus();
    });

    sidebar.addEventListener("click", function (e) {
      if (e.target.closest("a") && window.innerWidth < 768) {
        closeDrawer();
      }
    });
  }

  function openTargetDetails(hashStr) {
    var raw = (hashStr || window.location.hash || "").replace(/^#/, "");
    if (!raw) return;
    var id;
    try {
      id = decodeURIComponent(raw);
    } catch (e) {
      id = raw;
    }
    var target = document.getElementById(id);
    if (!target) return;

    var node = target;
    while (node && node !== document.body) {
      if (node.tagName === "DETAILS") {
        node.open = true;
      }
      node = node.parentElement;
    }

    target.classList.add("is-target-flash");
    setTimeout(function () {
      target.classList.remove("is-target-flash");
    }, 1600);

    requestAnimationFrame(function () {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function setupTocHighlight() {
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc [data-toc-link]"));
    if (!tocLinks.length) return;

    var sections = [];
    for (var i = 0; i < tocLinks.length; i++) {
      var id = tocLinks[i].getAttribute("data-toc-link");
      var sec = document.getElementById(id);
      if (sec) sections.push({ id: id, el: sec, link: tocLinks[i] });
    }
    if (!sections.length) return;

    function setActive(activeId) {
      for (var j = 0; j < sections.length; j++) {
        sections[j].link.classList.toggle("is-active", sections[j].id === activeId);
      }
    }

    var visible = new Set();
    function update() {
      var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom && window.scrollY > 0) return setActive(sections[sections.length - 1].id);
      for (var m = 0; m < sections.length; m++) {
        if (visible.has(sections[m].id)) return setActive(sections[m].id);
      }
    }
    if ("IntersectionObserver" in window) {
      var obs = new IntersectionObserver(
        function (entries) {
          for (var k = 0; k < entries.length; k++) {
            if (entries[k].isIntersecting) visible.add(entries[k].target.id);
            else visible.delete(entries[k].target.id);
          }
          update();
        },
        { rootMargin: "-76px 0px -65% 0px", threshold: 0.01 }
      );
      for (var s = 0; s < sections.length; s++) obs.observe(sections[s].el);
      window.addEventListener("scroll", update, { passive: true });
    }
    setActive(sections[0].id);
  }

  function setupCodeCopy() {
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-copy-code]");
      if (!btn) return;
      var wrap = btn.closest(".code");
      var codeEl = wrap && wrap.querySelector("pre code");
      if (!codeEl) return;
      var text = codeEl.textContent || "";

      function done() {
        var orig = btn.textContent;
        btn.textContent = "Đã chép ✓";
        setTimeout(function () {
          btn.textContent = orig;
        }, 1400);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          fallbackCopy(text, done);
        });
      } else {
        fallbackCopy(text, done);
      }
    });
  }

  function fallbackCopy(text, cb) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      cb();
    } catch (e) {
      // ignore
    }
    document.body.removeChild(ta);
  }

  function setupFlowDiagrams() {
    var flows = document.querySelectorAll('.diagram-flow[data-diagram="flow"]');
    for (var i = 0; i < flows.length; i++) {
      initOneFlow(flows[i]);
    }
  }

  function initOneFlow(fig) {
    var controls = fig.querySelector(".flow-controls");
    var panel = fig.querySelector(".flow-active-panel");
    var stepEls = Array.prototype.slice.call(fig.querySelectorAll(".flow-step"));
    var total = stepEls.length;
    if (!total) return;

    fig.classList.add("is-enhanced");
    if (controls) controls.hidden = false;
    if (panel) panel.hidden = false;

    var prevBtn = fig.querySelector('[data-flow-action="prev"]');
    var nextBtn = fig.querySelector('[data-flow-action="next"]');
    var resetBtn = fig.querySelector('[data-flow-action="reset"]');
    var counter = fig.querySelector("[data-flow-counter]");
    var activeTitle = fig.querySelector("[data-flow-active-title]");
    var activeDesc = fig.querySelector("[data-flow-active-desc]");

    var current = 0;

    function render(idx) {
      current = Math.max(0, Math.min(total - 1, idx));
      for (var j = 0; j < stepEls.length; j++) {
        var isAct = j === current;
        stepEls[j].classList.toggle("is-active", isAct);
        var btn = stepEls[j].querySelector(".flow-step-btn");
        if (btn) btn.setAttribute("aria-pressed", isAct ? "true" : "false");
      }
      var curEl = stepEls[current];
      var nameEl = curEl.querySelector(".flow-step-name");
      var descEl = curEl.querySelector(".flow-step-desc");
      var nameText = nameEl ? nameEl.textContent : "";
      var descText = descEl ? descEl.textContent : nameText;

      if (counter) counter.textContent = "Bước " + (current + 1) + " / " + total;
      if (activeTitle) activeTitle.textContent = "Bước " + (current + 1) + ": " + nameText;
      if (activeDesc) activeDesc.textContent = descText;
      if (prevBtn) prevBtn.disabled = current === 0;
      if (nextBtn) nextBtn.disabled = current >= total - 1;
    }

    if (prevBtn) prevBtn.addEventListener("click", function () { render(current - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { render(current + 1); });
    if (resetBtn) resetBtn.addEventListener("click", function () { render(0); });

    fig.addEventListener("click", function (e) {
      var gotoBtn = e.target.closest("[data-flow-goto]");
      if (gotoBtn) {
        render(Number(gotoBtn.getAttribute("data-flow-goto")) || 0);
      }
    });

    render(0);
  }

  function setupToggleAllDetails() {
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-toggle-all-qa]");
      if (!btn) return;
      var sel = btn.getAttribute("data-toggle-all-qa");
      var container = sel ? document.querySelector(sel) : null;
      if (!container) return;
      var items = container.querySelectorAll("details");
      if (!items.length) return;
      var anyClosed = false;
      for (var i = 0; i < items.length; i++) {
        if (!items[i].open) { anyClosed = true; break; }
      }
      for (var j = 0; j < items.length; j++) {
        items[j].open = anyClosed;
      }
      btn.textContent = anyClosed ? "Thu gọn tất cả" : "Mở tất cả đáp án";
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupDrawer();
    setupTocHighlight();
    setupCodeCopy();
    setupFlowDiagrams();
    setupToggleAllDetails();
    if (window.location.hash) {
      openTargetDetails(window.location.hash);
    }
  });

  // Print shows every answer: open all <details>, restore the closed ones afterwards.
  var openedForPrint = [];
  window.addEventListener("beforeprint", function () {
    document.querySelectorAll("details:not([open])").forEach(function (d) {
      d.open = true;
      openedForPrint.push(d);
    });
  });
  window.addEventListener("afterprint", function () {
    openedForPrint.forEach(function (d) { d.open = false; });
    openedForPrint = [];
  });

  window.addEventListener("hashchange", function () {
    openTargetDetails(window.location.hash);
  });

  window.FILNav = { openTargetDetails: openTargetDetails };
})();
