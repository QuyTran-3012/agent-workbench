/* Page orchestration: progress sync, home controls, CV mapping filters, question bank, production cases */
(function () {
  var PROJECT_LABELS = {
    "-": "Chung",
    "smart-hub": "Smart Hub",
    pim: "PIM",
    "smart-exchange": "Smart Exchange",
    "dna-explorer": "DNA Explorer",
    attainia: "Attainia",
    kardsys: "Kardsys"
  };

  var TYPE_LABELS = {
    fundamental: "Cơ bản",
    mechanism: "Cơ chế",
    practical: "Thực hành",
    production: "Production",
    "follow-up": "Follow-up"
  };

  function norm(s) {
    if (window.FILNormalize) return window.FILNormalize(s);
    return String(s || "").toLowerCase();
  }

  function toast(msg, kind) {
    var region = document.getElementById("toast-region");
    if (!region) return;
    var el = document.createElement("div");
    el.className = "toast" + (kind ? " is-" + kind : "");
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3200);
  }
  window.FILToast = toast;

  function syncUrlParams(params) {
    try {
      var qs = params.toString();
      var nextUrl = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
      window.history.replaceState(null, "", nextUrl);
    } catch (e) {
      // Ignore if file:// restricts replaceState
    }
  }

  function readQueryParams() {
    try {
      return new URLSearchParams(window.location.search);
    } catch (e) {
      return new URLSearchParams();
    }
  }

  function syncProgressUI() {
    var prog = window.FILProgress;
    var cur = window.FIL_DATA && window.FIL_DATA.curriculum;
    if (!prog || !cur) return;

    var totals = prog.totals();
    var headerProg = document.getElementById("header-progress");
    if (headerProg) {
      headerProg.textContent = totals.done + "/" + totals.total;
    }

    var totalTexts = document.querySelectorAll("[data-total-progress-text]");
    for (var i = 0; i < totalTexts.length; i++) {
      totalTexts[i].textContent = totals.done + "/" + totals.total + " bài (" + totals.percent + "%)";
    }

    var totalBars = document.querySelectorAll("[data-total-progress-bar]");
    for (var j = 0; j < totalBars.length; j++) {
      totalBars[j].style.width = totals.percent + "%";
    }

    for (var p = 0; p < cur.parts.length; p++) {
      var part = cur.parts[p];
      var st = prog.partStats(part.id);

      var partCounts = document.querySelectorAll('[data-part-count="' + part.id + '"]');
      for (var c = 0; c < partCounts.length; c++) {
        partCounts[c].textContent = st.done + "/" + st.total;
      }

      var partTexts = document.querySelectorAll('[data-part-progress-text="' + part.id + '"]');
      for (var t = 0; t < partTexts.length; t++) {
        partTexts[t].textContent = st.done + "/" + st.total + " (" + st.percent + "%)";
      }

      var partBars = document.querySelectorAll('[data-part-progress-bar="' + part.id + '"]');
      for (var b = 0; b < partBars.length; b++) {
        partBars[b].style.width = st.percent + "%";
      }
    }

    var statusEls = document.querySelectorAll("[data-lesson-status]");
    for (var s = 0; s < statusEls.length; s++) {
      var lid = statusEls[s].getAttribute("data-lesson-status");
      statusEls[s].classList.toggle("is-done", prog.isDone(lid));
    }

    var badgeEls = document.querySelectorAll("[data-lesson-badge]");
    for (var k = 0; k < badgeEls.length; k++) {
      var bid = badgeEls[k].getAttribute("data-lesson-badge");
      var done = prog.isDone(bid);
      badgeEls[k].textContent = done ? "Đã xong" : "Chưa học";
      badgeEls[k].className = "lesson-row-status badge " + (done ? "badge-ok" : "badge-muted");
    }

    var doneBtns = document.querySelectorAll("[data-toggle-done]");
    for (var d = 0; d < doneBtns.length; d++) {
      var btnId = doneBtns[d].getAttribute("data-toggle-done");
      var isDone = prog.isDone(btnId);
      doneBtns[d].setAttribute("aria-pressed", isDone ? "true" : "false");
      doneBtns[d].classList.toggle("is-done", isDone);
      doneBtns[d].textContent = isDone ? "Đã hoàn thành ✓" : "Đánh dấu hoàn thành";
    }

    var pageLessonId = document.body.getAttribute("data-lesson");
    var statusText = document.getElementById("lesson-status-text");
    if (pageLessonId && statusText) {
      statusText.textContent = prog.isDone(pageLessonId) ? "Đã hoàn thành" : "Chưa hoàn thành";
    }
  }

  function setupHomePage() {
    var prog = window.FILProgress;
    var cur = window.FIL_DATA && window.FIL_DATA.curriculum;
    if (!prog || !cur) return;

    var continueBtn = document.getElementById("continue-btn");
    if (continueBtn) {
      var state = prog.get();
      var lessons = cur.lessons || [];
      var target = null;
      if (state.last) {
        target = lessons.find(function (l) { return l.id === state.last && l.available; }) || null;
      }
      if (!target) {
        target = lessons.find(function (l) { return l.available && l.priority === "P0" && !prog.isDone(l.id); }) ||
                 lessons.find(function (l) { return l.available && !prog.isDone(l.id); }) ||
                 lessons.find(function (l) { return l.available; });
      }
      if (target) {
        continueBtn.href = target.href;
        continueBtn.textContent = (state.last ? "Tiếp tục: " : "Bắt đầu: ") + target.id + " " + target.title;
      } else {
        continueBtn.classList.add("is-disabled");
        continueBtn.setAttribute("aria-disabled", "true");
        continueBtn.textContent = "Chưa có bài học khả dụng";
        continueBtn.removeAttribute("href");
      }
    }

    var exportBtn = document.getElementById("btn-export-progress");
    if (exportBtn) {
      exportBtn.addEventListener("click", function () {
        var json = prog.exportJson();
        var blob = new Blob([json], { type: "application/json;charset=utf-8" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "fil-progress-" + new Date().toISOString().slice(0, 10) + ".json";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast("Đã xuất tiến độ JSON.", "ok");
      });
    }

    var importInput = document.getElementById("input-import-progress");
    if (importInput) {
      importInput.addEventListener("change", function () {
        var file = importInput.files && importInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var res = prog.importJson(String(reader.result || ""));
          if (res.ok) {
            toast("Đã nhập tiến độ (" + res.count + " bài đã xong).", "ok");
          } else {
            toast("Lỗi nhập JSON: " + res.error, "bad");
          }
          importInput.value = "";
        };
        reader.onerror = function () {
          toast("Không đọc được file đã chọn.", "bad");
          importInput.value = "";
        };
        reader.readAsText(file, "utf-8");
      });
    }

    var resetBtn = document.getElementById("btn-reset-progress");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        if (window.confirm("Bạn có chắc muốn xóa toàn bộ tiến độ học tập đã lưu không?")) {
          prog.reset();
          toast("Đã đặt lại tiến độ.", "ok");
        }
      });
    }
  }

  function setupCvMappingPage() {
    var rows = Array.prototype.slice.call(document.querySelectorAll("#skills-table tbody tr[data-skill-row]"));
    if (!rows.length) return;

    var qInput = document.getElementById("cv-q");
    var catSel = document.getElementById("cv-category");
    var prioSel = document.getElementById("cv-priority");
    var levelSel = document.getElementById("cv-level");
    var projSel = document.getElementById("cv-project");
    var covSel = document.getElementById("cv-coverage");
    var countEl = document.getElementById("cv-count");
    var resetBtn = document.getElementById("cv-reset");

    var params = readQueryParams();
    var skillFilter = params.get("skill") || "";
    if (params.get("q") && qInput) qInput.value = params.get("q");
    if (params.get("category") && catSel) catSel.value = params.get("category");
    if (params.get("priority") && prioSel) prioSel.value = params.get("priority");
    if (params.get("level") && levelSel) levelSel.value = params.get("level");
    if (params.get("project") && projSel) projSel.value = params.get("project");
    if (params.get("coverage") && covSel) covSel.value = params.get("coverage");

    function applyFilter() {
      var q = norm(qInput ? qInput.value : "").trim();
      var cat = catSel ? catSel.value : "";
      var prio = prioSel ? prioSel.value : "";
      var level = levelSel ? levelSel.value : "";
      var proj = projSel ? projSel.value : "";
      var cov = covSel ? covSel.value : "";

      var visible = 0;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var ok = true;
        if (skillFilter && r.getAttribute("data-skill") !== skillFilter) ok = false;
        if (ok && cat && r.getAttribute("data-category") !== cat) ok = false;
        if (ok && prio && r.getAttribute("data-priority") !== prio) ok = false;
        if (ok && level && r.getAttribute("data-level") !== level) ok = false;
        if (ok && cov && r.getAttribute("data-coverage") !== cov) ok = false;
        if (ok && proj) {
          var projs = (r.getAttribute("data-projects") || "").split(",");
          if (projs.indexOf(proj) === -1) ok = false;
        }
        if (ok && q) {
          var hay = norm(r.getAttribute("data-search") || "");
          if (hay.indexOf(q) === -1) ok = false;
        }
        r.hidden = !ok;
        if (ok) visible++;
      }

      if (countEl) countEl.textContent = "Hiển thị " + visible + " / " + rows.length + " kỹ năng";

      var nextParams = new URLSearchParams();
      if (skillFilter) nextParams.set("skill", skillFilter);
      if (qInput && qInput.value.trim()) nextParams.set("q", qInput.value.trim());
      if (cat) nextParams.set("category", cat);
      if (prio) nextParams.set("priority", prio);
      if (level) nextParams.set("level", level);
      if (proj) nextParams.set("project", proj);
      if (cov) nextParams.set("coverage", cov);
      syncUrlParams(nextParams);
    }

    var controls = [qInput, catSel, prioSel, levelSel, projSel, covSel];
    for (var j = 0; j < controls.length; j++) {
      if (!controls[j]) continue;
      controls[j].addEventListener(controls[j].tagName === "INPUT" ? "input" : "change", function () {
        skillFilter = "";
        applyFilter();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        skillFilter = "";
        if (qInput) qInput.value = "";
        if (catSel) catSel.value = "";
        if (prioSel) prioSel.value = "";
        if (levelSel) levelSel.value = "";
        if (projSel) projSel.value = "";
        if (covSel) covSel.value = "";
        applyFilter();
      });
    }

    applyFilter();
  }

  function makeBadge(text, cls) {
    var span = document.createElement("span");
    span.className = "badge " + cls;
    span.textContent = text;
    return span;
  }

  function prioClass(p) {
    if (p === "P0") return "badge-p0";
    if (p === "P1") return "badge-p1";
    return "badge-p2";
  }

  function setupQuestionsBankPage() {
    var data = (window.FIL_DATA && window.FIL_DATA.interviewQuestions) || [];
    var listEl = document.getElementById("qf-list");
    var countEl = document.getElementById("qf-count");
    var moreWrap = document.getElementById("qf-more-wrap");
    var moreBtn = document.getElementById("qf-more");
    var allBtn = document.getElementById("qf-all");
    var toggleAllBtn = document.getElementById("qf-toggle-all");
    if (!listEl) return;

    var qInput = document.getElementById("qf-q");
    var skillSel = document.getElementById("qf-skill");
    var typeSel = document.getElementById("qf-type");
    var diffSel = document.getElementById("qf-difficulty");
    var prioSel = document.getElementById("qf-priority");
    var projSel = document.getElementById("qf-project");
    var resetBtn = document.getElementById("qf-reset");

    // Precompute normalized search text once
    var prepared = data.map(function (item) {
      return {
        raw: item,
        normText: norm(item.title + " " + item.lessonId + " " + item.lessonTitle + " " + (item.shortHtml + " " + item.deepHtml).replace(/<[^>]+>/g, " "))
      };
    });

    var params = readQueryParams();
    if (params.get("q") && qInput) qInput.value = params.get("q");
    if (params.get("skill") && skillSel) skillSel.value = params.get("skill");
    if (params.get("type") && typeSel) typeSel.value = params.get("type");
    if (params.get("difficulty") && diffSel) diffSel.value = params.get("difficulty");
    if (params.get("priority") && prioSel) prioSel.value = params.get("priority");
    if (params.get("project") && projSel) projSel.value = params.get("project");

    var filtered = [];
    var renderedCount = 0;
    var allOpen = false;
    var PAGE_SIZE = 50;

    function buildQuestionNode(q, idx) {
      var details = document.createElement("details");
      details.className = "qa";
      details.open = allOpen;

      var summary = document.createElement("summary");
      summary.className = "qa-summary";

      var num = document.createElement("span");
      num.className = "qa-num";
      num.textContent = q.lessonId + " #" + (idx + 1);

      var title = document.createElement("span");
      title.className = "qa-title";
      title.textContent = q.title;

      var badges = document.createElement("span");
      badges.className = "qa-badges";
      badges.appendChild(makeBadge(q.priority || "P2", prioClass(q.priority)));
      badges.appendChild(makeBadge(TYPE_LABELS[q.type] || q.type, "badge-neutral"));
      badges.appendChild(makeBadge(q.difficulty || "middle", "badge-neutral"));
      if (q.project && q.project !== "-") {
        badges.appendChild(makeBadge(PROJECT_LABELS[q.project] || q.project, "badge-project"));
      }

      summary.appendChild(num);
      summary.appendChild(title);
      summary.appendChild(badges);
      details.appendChild(summary);

      var body = document.createElement("div");
      body.className = "qa-body";

      if (q.skills && q.skills.length) {
        var skList = document.createElement("div");
        skList.className = "chip-list qa-skills";
        for (var s = 0; s < q.skills.length; s++) {
          var ch = document.createElement("span");
          ch.className = "chip chip-sm";
          ch.textContent = q.skills[s];
          skList.appendChild(ch);
        }
        body.appendChild(skList);
      }

      var shortBox = document.createElement("div");
      shortBox.className = "qa-answer-short";
      var shortLbl = document.createElement("div");
      shortLbl.className = "qa-label";
      shortLbl.textContent = "Trả lời ngắn";
      var shortP = document.createElement("div");
      shortP.innerHTML = q.shortHtml || ""; // build-time rendered, already escaped
      shortBox.appendChild(shortLbl);
      shortBox.appendChild(shortP);
      body.appendChild(shortBox);

      var deepBox = document.createElement("div");
      deepBox.className = "qa-answer-deep";
      var deepLbl = document.createElement("div");
      deepLbl.className = "qa-label";
      deepLbl.textContent = "Giải thích sâu";
      var deepP = document.createElement("div");
      deepP.innerHTML = q.deepHtml || "";
      deepBox.appendChild(deepLbl);
      deepBox.appendChild(deepP);
      body.appendChild(deepBox);

      var metaLink = document.createElement("div");
      metaLink.className = "qa-meta-link";
      var a = document.createElement("a");
      a.href = q.href;
      a.textContent = "Xem trong bài " + q.lessonId + ": " + q.lessonTitle + " →";
      metaLink.appendChild(a);
      body.appendChild(metaLink);

      details.appendChild(body);
      return details;
    }

    function appendBatch(limit) {
      var target = Math.min(filtered.length, renderedCount + limit);
      var frag = document.createDocumentFragment();
      for (var i = renderedCount; i < target; i++) {
        frag.appendChild(buildQuestionNode(filtered[i].raw, i));
      }
      listEl.appendChild(frag);
      renderedCount = target;
      if (moreWrap) moreWrap.hidden = renderedCount >= filtered.length;
      if (moreBtn && renderedCount < filtered.length) {
        var rem = filtered.length - renderedCount;
        moreBtn.textContent = "Hiện thêm " + Math.min(PAGE_SIZE, rem) + " câu (còn " + rem + ")";
      }
    }

    function applyFilter() {
      var q = norm(qInput ? qInput.value : "").trim();
      var skill = skillSel ? skillSel.value : "";
      var type = typeSel ? typeSel.value : "";
      var diff = diffSel ? diffSel.value : "";
      var prio = prioSel ? prioSel.value : "";
      var proj = projSel ? projSel.value : "";

      filtered = [];
      for (var i = 0; i < prepared.length; i++) {
        var item = prepared[i];
        var r = item.raw;
        if (skill && (!r.skills || r.skills.indexOf(skill) === -1)) continue;
        if (type && r.type !== type) continue;
        if (diff && r.difficulty !== diff) continue;
        if (prio && r.priority !== prio) continue;
        if (proj && r.project !== proj) continue;
        if (q && item.normText.indexOf(q) === -1) continue;
        filtered.push(item);
      }

      listEl.textContent = "";
      renderedCount = 0;

      if (!filtered.length) {
        var empty = document.createElement("p");
        empty.className = "muted card";
        empty.textContent = data.length
          ? "Không có câu hỏi nào khớp bộ lọc hiện tại."
          : "Chưa có câu hỏi nào được build (hãy chạy build sau khi có bài học).";
        listEl.appendChild(empty);
        if (moreWrap) moreWrap.hidden = true;
      } else {
        appendBatch(PAGE_SIZE);
      }

      if (countEl) {
        countEl.textContent = "Tìm thấy " + filtered.length + " / " + data.length + " câu hỏi";
      }

      var nextParams = new URLSearchParams();
      if (qInput && qInput.value.trim()) nextParams.set("q", qInput.value.trim());
      if (skill) nextParams.set("skill", skill);
      if (type) nextParams.set("type", type);
      if (diff) nextParams.set("difficulty", diff);
      if (prio) nextParams.set("priority", prio);
      if (proj) nextParams.set("project", proj);
      syncUrlParams(nextParams);
    }

    var controls = [qInput, skillSel, typeSel, diffSel, prioSel, projSel];
    for (var k = 0; k < controls.length; k++) {
      if (!controls[k]) continue;
      controls[k].addEventListener(controls[k].tagName === "INPUT" ? "input" : "change", applyFilter);
    }

    if (moreBtn) moreBtn.addEventListener("click", function () { appendBatch(PAGE_SIZE); });
    if (allBtn) allBtn.addEventListener("click", function () { appendBatch(filtered.length); });

    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", function () {
        allOpen = !allOpen;
        var items = listEl.querySelectorAll("details.qa");
        for (var i = 0; i < items.length; i++) items[i].open = allOpen;
        toggleAllBtn.textContent = allOpen ? "Thu gọn tất cả" : "Mở tất cả đáp án";
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        if (qInput) qInput.value = "";
        if (skillSel) skillSel.value = "";
        if (typeSel) typeSel.value = "";
        if (diffSel) diffSel.value = "";
        if (prioSel) prioSel.value = "";
        if (projSel) projSel.value = "";
        applyFilter();
      });
    }

    applyFilter();
  }

  function setupCasesBankPage() {
    var data = (window.FIL_DATA && window.FIL_DATA.productionCases) || [];
    var listEl = document.getElementById("cf-list");
    var countEl = document.getElementById("cf-count");
    var moreWrap = document.getElementById("cf-more-wrap");
    var moreBtn = document.getElementById("cf-more");
    var allBtn = document.getElementById("cf-all");
    if (!listEl) return;

    var qInput = document.getElementById("cf-q");
    var techSel = document.getElementById("cf-tech");
    var groupSel = document.getElementById("cf-group");
    var projSel = document.getElementById("cf-project");
    var prioSel = document.getElementById("cf-priority");
    var resetBtn = document.getElementById("cf-reset");

    var prepared = data.map(function (c) {
      return {
        raw: c,
        normText: norm(c.title + " " + c.lessonId + " " + c.lessonTitle + " " + c.scenario + " " + c.rootCause + " " + c.solution)
      };
    });

    var params = readQueryParams();
    if (params.get("q") && qInput) qInput.value = params.get("q");
    if (params.get("tech") && techSel) techSel.value = params.get("tech");
    if (params.get("group") && groupSel) groupSel.value = params.get("group");
    if (params.get("project") && projSel) projSel.value = params.get("project");
    if (params.get("priority") && prioSel) prioSel.value = params.get("priority");

    var filtered = [];
    var renderedCount = 0;
    var PAGE_SIZE = 30;

    function addField(parent, label, text) {
      if (!text) return;
      var box = document.createElement("div");
      box.className = "case-field";
      var h = document.createElement("h4");
      h.textContent = label;
      var p = document.createElement("p");
      p.textContent = text;
      box.appendChild(h);
      box.appendChild(p);
      parent.appendChild(box);
    }

    function buildCaseNode(c) {
      var art = document.createElement("article");
      art.className = "case card";

      var head = document.createElement("div");
      head.className = "case-head";

      var h3 = document.createElement("h3");
      var link = document.createElement("a");
      link.href = c.href;
      link.textContent = "[" + c.lessonId + "] " + c.title;
      h3.appendChild(link);

      var badges = document.createElement("div");
      badges.className = "case-badges";
      badges.appendChild(makeBadge(c.priority || "P2", prioClass(c.priority)));
      badges.appendChild(makeBadge(c.group, "badge-neutral"));
      if (c.project && c.project !== "-") {
        badges.appendChild(makeBadge(PROJECT_LABELS[c.project] || c.project, "badge-project"));
      }
      if (c.tech) {
        for (var i = 0; i < c.tech.length; i++) {
          var chip = document.createElement("span");
          chip.className = "chip chip-sm";
          chip.textContent = c.tech[i];
          badges.appendChild(chip);
        }
      }

      head.appendChild(h3);
      head.appendChild(badges);
      art.appendChild(head);

      var body = document.createElement("div");
      body.className = "case-body";
      addField(body, "Scenario", c.scenario);
      addField(body, "Symptom", c.symptom);
      addField(body, "Root Cause", c.rootCause);
      addField(body, "Solution", c.solution);
      addField(body, "Interview Answer", c.interviewAnswer);

      var foot = document.createElement("div");
      foot.className = "qa-meta-link";
      var fullLink = document.createElement("a");
      fullLink.href = c.href;
      fullLink.textContent = "Xem đầy đủ 12 trường & Code Before/After (Bài " + c.lessonId + ") →";
      foot.appendChild(fullLink);
      body.appendChild(foot);

      art.appendChild(body);
      return art;
    }

    function appendBatch(limit) {
      var target = Math.min(filtered.length, renderedCount + limit);
      var frag = document.createDocumentFragment();
      for (var i = renderedCount; i < target; i++) {
        frag.appendChild(buildCaseNode(filtered[i].raw));
      }
      listEl.appendChild(frag);
      renderedCount = target;
      if (moreWrap) moreWrap.hidden = renderedCount >= filtered.length;
      if (moreBtn && renderedCount < filtered.length) {
        var rem = filtered.length - renderedCount;
        moreBtn.textContent = "Hiện thêm " + Math.min(PAGE_SIZE, rem) + " case (còn " + rem + ")";
      }
    }

    function applyFilter() {
      var q = norm(qInput ? qInput.value : "").trim();
      var tech = techSel ? techSel.value : "";
      var group = groupSel ? groupSel.value : "";
      var proj = projSel ? projSel.value : "";
      var prio = prioSel ? prioSel.value : "";

      filtered = [];
      for (var i = 0; i < prepared.length; i++) {
        var item = prepared[i];
        var c = item.raw;
        if (tech && (!c.tech || c.tech.indexOf(tech) === -1)) continue;
        if (group && c.group !== group) continue;
        if (proj && c.project !== proj) continue;
        if (prio && c.priority !== prio) continue;
        if (q && item.normText.indexOf(q) === -1) continue;
        filtered.push(item);
      }

      listEl.textContent = "";
      renderedCount = 0;

      if (!filtered.length) {
        var empty = document.createElement("p");
        empty.className = "muted card";
        empty.textContent = data.length
          ? "Không có case nào khớp bộ lọc hiện tại."
          : "Chưa có Production Case nào được build.";
        listEl.appendChild(empty);
        if (moreWrap) moreWrap.hidden = true;
      } else {
        appendBatch(PAGE_SIZE);
      }

      if (countEl) {
        countEl.textContent = "Tìm thấy " + filtered.length + " / " + data.length + " case";
      }

      var nextParams = new URLSearchParams();
      if (qInput && qInput.value.trim()) nextParams.set("q", qInput.value.trim());
      if (tech) nextParams.set("tech", tech);
      if (group) nextParams.set("group", group);
      if (proj) nextParams.set("project", proj);
      if (prio) nextParams.set("priority", prio);
      syncUrlParams(nextParams);
    }

    var controls = [qInput, techSel, groupSel, projSel, prioSel];
    for (var k = 0; k < controls.length; k++) {
      if (!controls[k]) continue;
      controls[k].addEventListener(controls[k].tagName === "INPUT" ? "input" : "change", applyFilter);
    }

    if (moreBtn) moreBtn.addEventListener("click", function () { appendBatch(PAGE_SIZE); });
    if (allBtn) allBtn.addEventListener("click", function () { appendBatch(filtered.length); });

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        if (qInput) qInput.value = "";
        if (techSel) techSel.value = "";
        if (groupSel) groupSel.value = "";
        if (projSel) projSel.value = "";
        if (prioSel) prioSel.value = "";
        applyFilter();
      });
    }

    applyFilter();
  }

  document.addEventListener("DOMContentLoaded", function () {
    var page = document.body.getAttribute("data-page");
    var lessonId = document.body.getAttribute("data-lesson");

    if (window.FILProgress) {
      if (page === "lesson" && lessonId) {
        window.FILProgress.setLast(lessonId);
      }
      window.FILProgress.onChange(syncProgressUI);
    }

    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-toggle-done]");
      if (!btn || !window.FILProgress) return;
      var id = btn.getAttribute("data-toggle-done");
      var done = window.FILProgress.toggleDone(id);
      toast(done ? "Đã đánh dấu hoàn thành bài " + id : "Đã bỏ đánh dấu bài " + id, "ok");
    });

    syncProgressUI();

    if (page === "home") setupHomePage();
    else if (page === "cv-mapping") setupCvMappingPage();
    else if (page === "questions") setupQuestionsBankPage();
    else if (page === "cases") setupCasesBankPage();
  });
})();
