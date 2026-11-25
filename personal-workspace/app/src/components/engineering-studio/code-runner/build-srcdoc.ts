export function buildSrcdoc(code: string, runId: string): string {
  const safeRunId = JSON.stringify(runId)
  // Escape < to \u003c so </script> cannot break out of the HTML script element
  const safeCode = JSON.stringify(code).replace(/</g, "\\u003c")

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'">
</head>
<body>
<script>
(function() {
  const RUN_ID = ${safeRunId};
  const USER_CODE = ${safeCode};
  const startTime = performance.now();
  let seq = 0;
  let phase = "sync";

  function inspect(val, depth, seen) {
    if (depth === undefined) depth = 0;
    if (!seen) seen = new WeakSet();

    if (val === null) return "null";
    if (val === undefined) return "undefined";
    if (typeof val === "string") return depth === 0 ? val : JSON.stringify(val);
    if (typeof val === "number" || typeof val === "boolean") return String(val);
    if (typeof val === "bigint") return val.toString() + "n";
    if (typeof val === "symbol") return val.toString();
    if (typeof val === "function") return "[Function" + (val.name ? ": " + val.name : "") + "]";
    if (val instanceof Error) return (val.name || "Error") + ": " + (val.message || "");

    if (typeof val === "object") {
      if (seen.has(val)) return "[Circular]";
      if (depth >= 2) return Array.isArray(val) ? "[Array]" : "[Object]";
      seen.add(val);

      try {
        if (Array.isArray(val)) {
          const items = val.map(function(item) {
            return inspect(item, depth + 1, seen);
          });
          return "[" + items.join(", ") + "]";
        }

        const keys = Object.keys(val);
        const entries = keys.map(function(key) {
          let v;
          try {
            v = inspect(val[key], depth + 1, seen);
          } catch (e) {
            v = "[Error reading property]";
          }
          return key + ": " + v;
        });
        return "{ " + entries.join(", ") + " }";
      } catch (e) {
        return "[Object]";
      }
    }

    return String(val);
  }

  function formatArgs(args) {
    if (!args || args.length === 0) return "";
    return args.map(function(arg) {
      return inspect(arg, 0, new WeakSet());
    }).join(" ");
  }

  function sendLine(level, args) {
    seq++;
    const ms = Math.round(performance.now() - startTime);
    let line = "";
    try {
      line = formatArgs(args);
    } catch (e) {
      line = "[Format Error: " + (e && e.message ? e.message : String(e)) + "]";
    }
    if (line.length > 2000) {
      line = line.slice(0, 2000);
    }
    window.parent.postMessage({
      source: "es-runner",
      runId: RUN_ID,
      type: "line",
      line: line,
      level: level,
      seq: seq,
      ms: ms,
      phase: phase
    }, "*");
  }

  console.log = function() { sendLine("log", Array.prototype.slice.call(arguments)); };
  console.info = function() { sendLine("info", Array.prototype.slice.call(arguments)); };
  console.warn = function() { sendLine("warn", Array.prototype.slice.call(arguments)); };
  console.error = function() { sendLine("error", Array.prototype.slice.call(arguments)); };
  console.debug = function() { sendLine("debug", Array.prototype.slice.call(arguments)); };

  window.onerror = function(message, source, lineno, colno, error) {
    const errMsg = error && error.message ? ((error.name || "Error") + ": " + error.message) : String(message);
    sendLine("error", [errMsg]);
    window.parent.postMessage({
      source: "es-runner",
      runId: RUN_ID,
      type: "error",
      error: errMsg,
      seq: seq,
      ms: Math.round(performance.now() - startTime),
      phase: phase
    }, "*");
    return true;
  };

  window.addEventListener("unhandledrejection", function(event) {
    const reason = event.reason;
    const errMsg = reason instanceof Error
      ? (reason.name + ": " + reason.message)
      : (reason && reason.message ? String(reason.message) : String(reason));
    sendLine("error", ["Unhandled Promise Rejection: " + errMsg]);
    window.parent.postMessage({
      source: "es-runner",
      runId: RUN_ID,
      type: "error",
      error: errMsg,
      seq: seq,
      ms: Math.round(performance.now() - startTime),
      phase: phase
    }, "*");
  });

  try {
    const userFn = new Function(USER_CODE);
    userFn();
  } catch (err) {
    const errMsg = err && err.message ? ((err.name || "Error") + ": " + err.message) : String(err);
    sendLine("error", [errMsg]);
    window.parent.postMessage({
      source: "es-runner",
      runId: RUN_ID,
      type: "error",
      error: errMsg,
      seq: seq,
      ms: Math.round(performance.now() - startTime),
      phase: phase
    }, "*");
  } finally {
    phase = "async";
    window.parent.postMessage({
      source: "es-runner",
      runId: RUN_ID,
      type: "sync-done",
      ms: Math.round(performance.now() - startTime)
    }, "*");
  }
})();
</script>
</body>
</html>`
}
