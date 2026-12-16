(function (global) {
  "use strict";

  var registry = Object.create(null);

  function appendChildren(parent, items) {
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item === null || item === undefined || item === false) continue;
      if (Array.isArray(item)) {
        appendChildren(parent, item);
      } else if (typeof item === "string" || typeof item === "number") {
        parent.appendChild(document.createTextNode(String(item)));
      } else {
        parent.appendChild(item);
      }
    }
  }

  function createUI(onError) {
    function wrapHandler(fn) {
      return function (ev) {
        try {
          return fn.call(this, ev);
        } catch (err) {
          onError(err);
        }
      };
    }

    function el(tag, attrs) {
      var node = document.createElement(tag);
      var children = Array.prototype.slice.call(arguments, 2);
      if (attrs) {
        var keys = Object.keys(attrs);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var v = attrs[k];
          if (v === null || v === undefined || v === false) continue;
          if (k === "class") {
            node.className = String(v);
          } else if (k === "text") {
            node.textContent = String(v);
          } else if (k === "value") {
            node.value = String(v);
          } else if (k === "checked" || k === "disabled" || k === "selected") {
            node[k] = Boolean(v);
          } else if (k.indexOf("on") === 0 && typeof v === "function") {
            node.addEventListener(k.slice(2).toLowerCase(), wrapHandler(v));
          } else {
            node.setAttribute(k, v === true ? "" : String(v));
          }
        }
      }
      if (tag === "button" && (!attrs || !attrs.type)) {
        node.setAttribute("type", "button");
      }
      if (tag === "button" && (!attrs || !attrs.class)) {
        node.className = "btn btn-sm btn-ghost";
      }
      appendChildren(node, children);
      return node;
    }

    function controls(buttons) {
      var bar = el("div", { class: "sim-controls" });
      for (var i = 0; i < buttons.length; i++) {
        var b = buttons[i];
        var cls = "btn btn-sm " + (b.kind === "primary" ? "btn-primary" : "btn-ghost");
        var btn = el("button", {
          type: "button",
          class: cls,
          "data-kind": b.kind || "ghost",
          text: b.label,
          onclick: b.onClick
        });
        bar.appendChild(btn);
      }
      return bar;
    }

    function select(labelText, options, onChange) {
      var sel = el("select");
      for (var i = 0; i < options.length; i++) {
        var opt = options[i];
        var val = typeof opt === "object" ? opt.value : opt;
        var lbl = typeof opt === "object" ? opt.label : opt;
        sel.appendChild(el("option", { value: val, text: lbl }));
      }
      sel.addEventListener("change", wrapHandler(function () {
        if (onChange) onChange(sel.value);
      }));
      var wrap = el("label", { class: "sim-control-field" }, el("span", { text: labelText + " " }), sel);
      wrap.input = sel;
      return wrap;
    }

    function range(labelText, opts, onChange) {
      var min = opts.min !== undefined ? opts.min : 0;
      var max = opts.max !== undefined ? opts.max : 100;
      var step = opts.step !== undefined ? opts.step : 1;
      var value = opts.value !== undefined ? opts.value : min;
      var readout = el("span", { class: "chip chip-sm", text: String(value) });
      var inp = el("input", {
        type: "range",
        min: min,
        max: max,
        step: step,
        value: value
      });
      var lastSent = String(value);
      function emit() {
        readout.textContent = String(inp.value);
        if (onChange && String(inp.value) !== lastSent) {
          lastSent = String(inp.value);
          onChange(Number(inp.value));
        }
      }
      inp.addEventListener("input", wrapHandler(emit));
      inp.addEventListener("change", wrapHandler(emit));
      var wrap = el("label", { class: "sim-control-field" },
        el("span", { text: labelText + " " }),
        readout,
        inp
      );
      wrap.input = inp;
      wrap.sync = function (v) {
        inp.value = String(v);
        lastSent = String(v);
        readout.textContent = String(v);
      };
      return wrap;
    }

    function checkbox(labelText, checked, onChange) {
      var inp = el("input", { type: "checkbox", checked: Boolean(checked) });
      inp.addEventListener("change", wrapHandler(function () {
        if (onChange) onChange(Boolean(inp.checked));
      }));
      var wrap = el("label", { class: "sim-control-field" }, inp, el("span", { text: " " + labelText }));
      wrap.input = inp;
      return wrap;
    }

    function panel(title) {
      var body = el("div");
      var box = el("section", { class: "sim-panel" },
        el("div", { class: "sim-panel-title", text: title }),
        body
      );
      return { el: box, body: body };
    }

    function code(lines) {
      var list = Array.isArray(lines) ? lines : String(lines).split("\n");
      var box = el("div", { class: "sim-code" });
      var rows = [];
      for (var i = 0; i < list.length; i++) {
        var row = el("div", {
          class: "sim-code-line",
          "data-line": String(i),
          text: "  " + (i + 1) + " | " + list[i]
        });
        rows.push(row);
        box.appendChild(row);
      }
      function highlight(index) {
        for (var j = 0; j < rows.length; j++) {
          var active = j === index;
          rows[j].className = active ? "sim-code-line is-active" : "sim-code-line";
          rows[j].textContent = (active ? "▶ " : "  ") + (j + 1) + " | " + list[j];
          if (active) {
            rows[j].setAttribute("aria-current", "step");
          } else {
            rows[j].removeAttribute("aria-current");
          }
        }
      }
      return { el: box, highlight: highlight };
    }

    function log() {
      var box = el("div", { class: "sim-log", "aria-live": "polite", role: "log" });
      var prefixMap = { ok: "[OK] ", warn: "[LƯU Ý] ", error: "[LỖI] ", info: "[•] " };
      var classMap = { ok: "sim-log-entry is-ok", warn: "sim-log-entry is-warn", error: "sim-log-entry is-bad", info: "sim-log-entry" };
      function add(text, kind) {
        var k = kind || "info";
        var item = el("div", {
          class: classMap[k] || "sim-log-entry",
          "data-kind": k,
          text: (prefixMap[k] || "[•] ") + String(text)
        });
        box.appendChild(item);
        if (typeof box.scrollTop === "number" && typeof box.scrollHeight === "number") {
          box.scrollTop = box.scrollHeight;
        }
        return item;
      }
      function clear() {
        box.textContent = "";
      }
      return { el: box, add: add, clear: clear };
    }

    function chip(text, kind) {
      var cls = "chip";
      if (kind === "ok") cls += " is-ok";
      else if (kind === "bad" || kind === "error" || kind === "warn") cls += " is-bad";
      else if (kind === "muted") cls += " is-muted";
      else if (kind === "active") cls += " is-active";
      return el("span", { class: cls, "data-kind": kind || "info", text: text });
    }

    return {
      el: el,
      controls: controls,
      select: select,
      range: range,
      checkbox: checkbox,
      panel: panel,
      code: code,
      log: log,
      chip: chip
    };
  }

  function mountOne(container) {
    if (!container || container.getAttribute("data-sim-mounted") === "1") return;
    var id = container.getAttribute("data-sim");
    if (!container.className || container.className.indexOf("sim") === -1) {
      container.className = container.className ? container.className + " sim" : "sim";
    }
    container.textContent = "";
    var def = registry[id];
    if (!def) {
      container.appendChild(document.createTextNode("Simulator chưa sẵn sàng: " + String(id)));
      return;
    }

    var errorBox = document.createElement("div");
    errorBox.className = "sim-item is-bad";
    errorBox.setAttribute("role", "alert");
    errorBox.style.display = "none";

    function showError(err) {
      var msg = err && err.message ? err.message : String(err);
      errorBox.textContent = "[LỖI SIMULATOR] " + msg;
      errorBox.style.display = "block";
    }

    function clearError() {
      errorBox.textContent = "";
      errorBox.style.display = "none";
    }

    var ui = createUI(showError);
    var resetFn = null;

    var resetBtn = ui.el("button", {
      type: "button",
      class: "btn btn-sm btn-ghost",
      "data-sim-reset": "1",
      text: "Reset",
      onclick: function () {
        clearError();
        if (typeof resetFn === "function") {
          resetFn();
        } else {
          mountBody();
        }
      }
    });

    var header = ui.el("div", { class: "sim-head" },
      ui.el("h3", { class: "sim-title", text: def.title || id }),
      resetBtn
    );
    var hintEl = def.hint ? ui.el("p", { class: "sim-hint", text: def.hint }) : null;
    var body = ui.el("div");

    container.appendChild(header);
    if (hintEl) container.appendChild(hintEl);
    container.appendChild(errorBox);
    container.appendChild(body);

    function mountBody() {
      body.textContent = "";
      try {
        resetFn = def.mount(body, ui);
      } catch (err) {
        showError(err);
      }
    }

    mountBody();
    container.setAttribute("data-sim-mounted", "1");
  }

  function mountAll() {
    if (typeof document === "undefined") return;
    var nodes = document.querySelectorAll("[data-sim]");
    for (var i = 0; i < nodes.length; i++) {
      mountOne(nodes[i]);
    }
  }

  function register(id, def) {
    registry[id] = def;
  }

  var Sim = {
    register: register,
    mountAll: mountAll,
    mountOne: mountOne,
    _registry: registry
  };

  global.Sim = Sim;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mountAll);
    } else {
      setTimeout(mountAll, 0);
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
