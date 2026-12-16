/* Progress store for fil.v1 with file:// memory fallback and strict JSON import validation */
(function () {
  var STORAGE_KEY = "fil.v1";
  var VALID_THEMES = { light: true, dark: true, auto: true };

  function defaultState() {
    return { done: {}, last: null, theme: "auto" };
  }

  function getCurriculum() {
    return (window.FIL_DATA && window.FIL_DATA.curriculum) || { parts: [], lessons: [] };
  }

  function getValidLessonIds() {
    var cur = getCurriculum();
    var map = Object.create(null);
    for (var i = 0; i < cur.lessons.length; i++) {
      map[cur.lessons[i].id] = cur.lessons[i];
    }
    return map;
  }

  function sanitizeState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
    var validIds = getValidLessonIds();
    var hasCurriculum = Object.keys(validIds).length > 0;

    if (raw.done && typeof raw.done === "object" && !Array.isArray(raw.done)) {
      var keys = Object.keys(raw.done);
      for (var i = 0; i < keys.length; i++) {
        var id = keys[i];
        if ((!hasCurriculum || validIds[id]) && typeof raw.done[id] === "string") {
          base.done[id] = raw.done[id];
        }
      }
    }
    if (typeof raw.last === "string" && (!hasCurriculum || validIds[raw.last])) {
      base.last = raw.last;
    }
    if (typeof raw.theme === "string" && VALID_THEMES[raw.theme]) {
      base.theme = raw.theme;
    }
    return base;
  }

  var memoryOnly = false;
  var memoryState = null;
  var listeners = [];

  function showStorageNotice() {
    var el = document.getElementById("storage-notice");
    if (!el) return;
    el.textContent = "Trình duyệt đang hạn chế LocalStorage: tiến độ chỉ lưu tạm trong phiên này. Hãy dùng Xuất JSON để sao lưu.";
    el.hidden = false;
  }

  function readStorage() {
    if (memoryOnly) return memoryState || defaultState();
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (err) {
      memoryOnly = true;
      memoryState = memoryState || defaultState();
      showStorageNotice();
      return memoryState;
    }
  }

  function writeStorage(state) {
    var clean = sanitizeState(state);
    if (memoryOnly) {
      memoryState = clean;
      return clean;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return clean;
    } catch (err) {
      memoryOnly = true;
      memoryState = clean;
      showStorageNotice();
      return clean;
    }
  }

  var currentState = readStorage();

  function notify() {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](get());
      } catch (e) {
        // Isolate subscriber errors
      }
    }
  }

  function get() {
    return {
      done: Object.assign({}, currentState.done),
      last: currentState.last,
      theme: currentState.theme
    };
  }

  function set(next) {
    currentState = writeStorage(next);
    notify();
    return get();
  }

  function toggleDone(lessonId) {
    var valid = getValidLessonIds();
    if (Object.keys(valid).length && !valid[lessonId]) return false;
    var next = get();
    var nowDone = !next.done[lessonId];
    if (nowDone) {
      next.done[lessonId] = new Date().toISOString();
    } else {
      delete next.done[lessonId];
    }
    set(next);
    return nowDone;
  }

  function isDone(lessonId) {
    return Boolean(currentState.done && currentState.done[lessonId]);
  }

  function partStats(partId) {
    var lessons = getCurriculum().lessons || [];
    var total = 0;
    var available = 0;
    var done = 0;
    var minutesTotal = 0;
    var minutesDone = 0;
    for (var i = 0; i < lessons.length; i++) {
      var l = lessons[i];
      if (String(l.part) !== String(partId)) continue;
      total += 1;
      minutesTotal += Number(l.minutes) || 0;
      if (l.available) available += 1;
      if (isDone(l.id)) {
        done += 1;
        minutesDone += Number(l.minutes) || 0;
      }
    }
    return {
      total: total,
      available: available,
      done: done,
      minutesTotal: minutesTotal,
      minutesDone: minutesDone,
      percent: total ? Math.round((done / total) * 100) : 0
    };
  }

  function totals() {
    var lessons = getCurriculum().lessons || [];
    var total = lessons.length;
    var available = 0;
    var done = 0;
    var minutesTotal = 0;
    var minutesDone = 0;
    for (var i = 0; i < lessons.length; i++) {
      var l = lessons[i];
      minutesTotal += Number(l.minutes) || 0;
      if (l.available) available += 1;
      if (isDone(l.id)) {
        done += 1;
        minutesDone += Number(l.minutes) || 0;
      }
    }
    return {
      total: total,
      available: available,
      done: done,
      minutesTotal: minutesTotal,
      minutesDone: minutesDone,
      percent: total ? Math.round((done / total) * 100) : 0
    };
  }

  function exportJson() {
    return JSON.stringify(get(), null, 2);
  }

  function importJson(text) {
    var parsed;
    try {
      parsed = JSON.parse(String(text || ""));
    } catch (err) {
      return { ok: false, error: "File JSON không hợp lệ." };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "Cấu trúc JSON phải là một object." };
    }
    if (!parsed.done || typeof parsed.done !== "object" || Array.isArray(parsed.done)) {
      return { ok: false, error: "Thiếu trường 'done' hợp lệ." };
    }

    var valid = getValidLessonIds();
    var doneKeys = Object.keys(parsed.done);
    var cleanDone = {};
    for (var i = 0; i < doneKeys.length; i++) {
      var id = doneKeys[i];
      if (!valid[id]) {
        return { ok: false, error: "Mã bài học không tồn tại: " + id };
      }
      if (typeof parsed.done[id] !== "string" || !parsed.done[id].trim()) {
        return { ok: false, error: "Giá trị ngày hoàn thành không hợp lệ ở bài " + id };
      }
      cleanDone[id] = parsed.done[id];
    }

    var cleanLast = null;
    if (parsed.last !== undefined && parsed.last !== null && parsed.last !== "") {
      if (typeof parsed.last !== "string" || !valid[parsed.last]) {
        return { ok: false, error: "Trường 'last' không hợp lệ." };
      }
      cleanLast = parsed.last;
    }

    var cleanTheme = currentState.theme;
    if (parsed.theme !== undefined) {
      if (typeof parsed.theme !== "string" || !VALID_THEMES[parsed.theme]) {
        return { ok: false, error: "Trường 'theme' không hợp lệ." };
      }
      cleanTheme = parsed.theme;
    }

    set({ done: cleanDone, last: cleanLast, theme: cleanTheme });
    return { ok: true, count: doneKeys.length };
  }

  function reset() {
    var next = { done: {}, last: null, theme: currentState.theme || "auto" };
    set(next);
    return get();
  }

  function setLast(lessonId) {
    var valid = getValidLessonIds();
    if (!valid[lessonId]) return;
    if (currentState.last === lessonId) return;
    var next = get();
    next.last = lessonId;
    set(next);
  }

  function setTheme(theme) {
    if (!VALID_THEMES[theme]) return;
    var next = get();
    next.theme = theme;
    set(next);
  }

  function onChange(fn) {
    if (typeof fn === "function") listeners.push(fn);
  }

  window.FILProgress = {
    get: get,
    set: set,
    toggleDone: toggleDone,
    isDone: isDone,
    partStats: partStats,
    totals: totals,
    exportJson: exportJson,
    importJson: importJson,
    reset: reset,
    setLast: setLast,
    setTheme: setTheme,
    onChange: onChange,
    isMemoryOnly: function () { return memoryOnly; }
  };

  if (memoryOnly) {
    document.addEventListener("DOMContentLoaded", showStorageNotice);
  }
})();
