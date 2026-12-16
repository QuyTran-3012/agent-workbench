// Build-time syntax highlighter producing <span class="tk-*"> tokens.
// Always escapes HTML entities so no raw HTML can leak from code blocks.

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const JS_KEYWORDS = new Set([
  "abstract", "as", "async", "await", "break", "case", "catch", "class",
  "const", "continue", "debugger", "declare", "default", "delete", "do",
  "else", "enum", "export", "extends", "false", "finally", "for", "from",
  "function", "get", "if", "implements", "import", "in", "infer",
  "instanceof", "interface", "is", "keyof", "let", "module", "namespace",
  "never", "new", "null", "of", "override", "package", "private",
  "protected", "public", "readonly", "return", "satisfies", "set", "static",
  "super", "switch", "this", "throw", "true", "try", "type", "typeof",
  "undefined", "unknown", "var", "void", "while", "with", "yield"
]);

const JS_TYPES = new Set([
  "any", "Array", "bigint", "boolean", "Boolean", "Date", "Error", "Function",
  "Map", "never", "number", "Number", "Object", "object", "Omit", "Partial",
  "Pick", "Promise", "Readonly", "Record", "RegExp", "Required", "Set",
  "string", "String", "symbol", "Symbol", "unknown", "WeakMap", "WeakSet"
]);

const SQL_KEYWORDS = new Set([
  "ADD", "ALL", "ALTER", "ANALYZE", "AND", "AS", "ASC", "BEGIN", "BETWEEN",
  "BY", "CASCADE", "CASE", "CHECK", "COLUMN", "COMMIT", "CONFLICT",
  "CONSTRAINT", "CREATE", "CROSS", "CURRENT", "DATABASE", "DEFAULT", "DELETE",
  "DESC", "DISTINCT", "DO", "DROP", "ELSE", "END", "EXCEPT", "EXISTS",
  "EXPLAIN", "FALSE", "FETCH", "FOR", "FOREIGN", "FROM", "FULL", "GROUP",
  "HAVING", "IF", "IN", "INDEX", "INNER", "INSERT", "INTERSECT", "INTO", "IS",
  "ISOLATION", "JOIN", "KEY", "LEFT", "LEVEL", "LIKE", "ILIKE", "LIMIT",
  "LOCK", "NOT", "NULL", "OFFSET", "ON", "OR", "ORDER", "OUTER", "PRIMARY",
  "REFERENCES", "REPEATABLE", "RETURNING", "RIGHT", "ROLLBACK", "ROW", "ROWS",
  "SELECT", "SERIALIZABLE", "SET", "SHARE", "SHOW", "TABLE", "THEN", "TO",
  "TRANSACTION", "TRIGGER", "TRUE", "UNION", "UNIQUE", "UPDATE", "USING",
  "VALUES", "VIEW", "WHEN", "WHERE", "WITH"
]);

const BASH_KEYWORDS = new Set([
  "if", "then", "else", "elif", "fi", "for", "in", "do", "done", "while",
  "case", "esac", "function", "return", "export", "local", "readonly", "set",
  "unset", "exit", "echo", "cd", "ls", "cat", "grep", "curl", "npm", "pnpm",
  "node", "npx", "git", "docker", "docker-compose", "FROM", "RUN", "WORKDIR",
  "COPY", "ADD", "ENV", "EXPOSE", "CMD", "ENTRYPOINT", "ARG", "AS", "USER",
  "HEALTHCHECK"
]);

function span(cls, text) {
  return `<span class="${cls}">${escapeHtml(text)}</span>`;
}

function scanTokens(code, regex, classify) {
  let out = "";
  let last = 0;
  regex.lastIndex = 0;
  let m;
  while ((m = regex.exec(code)) !== null) {
    if (m.index > last) {
      out += escapeHtml(code.slice(last, m.index));
    }
    const cls = classify(m);
    out += cls ? span(cls, m[0]) : escapeHtml(m[0]);
    last = m.index + m[0].length;
    if (m[0].length === 0) {
      regex.lastIndex++;
    }
  }
  if (last < code.length) {
    out += escapeHtml(code.slice(last));
  }
  return out;
}

function highlightJsLike(code) {
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|@[A-Za-z_$][\w$]*|\b0[xXbBoO][\da-fA-F_]+n?\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?n?\b|\b[A-Za-z_$][\w$]*(?=\s*\()|\b[A-Za-z_$][\w$]*/g;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    if (t.startsWith("//") || t.startsWith("/*")) return "tk-cmt";
    if (t.startsWith('"') || t.startsWith("'") || t.startsWith("`")) return "tk-str";
    if (t.startsWith("@")) return "tk-prop";
    if (/^\d/.test(t)) return "tk-num";
    if (JS_KEYWORDS.has(t)) return "tk-kw";
    if (JS_TYPES.has(t)) return "tk-type";
    // Peek if followed by '(' via match length vs raw slice? Re already has lookahead group or matched identifier:
    const after = code[m.index + t.length];
    if (after === "(") return "tk-fn";
    if (/^[A-Z]/.test(t) && /[a-z]/.test(t)) return "tk-type";
    return null;
  });
}

function highlightJson(code) {
  const re = /"(?:\\[\s\S]|[^"\\])*"(?=\s*:)|"(?:\\[\s\S]|[^"\\])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/g;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    if (t.startsWith('"')) {
      const rest = code.slice(m.index + t.length);
      return /^\s*:/.test(rest) ? "tk-prop" : "tk-str";
    }
    if (t === "true" || t === "false" || t === "null") return "tk-kw";
    return "tk-num";
  });
}

function highlightSql(code) {
  const re = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][\w$]*/g;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    if (t.startsWith("--") || t.startsWith("/*")) return "tk-cmt";
    if (t.startsWith("'") || t.startsWith('"')) return "tk-str";
    if (/^\d/.test(t)) return "tk-num";
    if (SQL_KEYWORDS.has(t.toUpperCase())) return "tk-kw";
    return null;
  });
}

function highlightBash(code) {
  const re = /#[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\$\{?[\w@*#?-]+\}?|\s--?[A-Za-z0-9-]+|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][\w.-]*/g;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    if (t.startsWith("#")) return "tk-cmt";
    if (t.startsWith('"') || t.startsWith("'")) return "tk-str";
    if (t.startsWith("$")) return "tk-prop";
    if (t.trim().startsWith("-")) return "tk-prop";
    if (/^\d/.test(t)) return "tk-num";
    if (BASH_KEYWORDS.has(t)) return "tk-kw";
    return null;
  });
}

function highlightYaml(code) {
  const re = /#[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|^[ \t-]*[A-Za-z0-9_.-]+(?=\s*:)|\b(?:true|false|null|yes|no)\b|\b\d+(?:\.\d+)?\b/gm;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    const trimmed = t.trim();
    if (trimmed.startsWith("#")) return "tk-cmt";
    if (trimmed.startsWith('"') || trimmed.startsWith("'")) return "tk-str";
    if (trimmed === "true" || trimmed === "false" || trimmed === "null" || trimmed === "yes" || trimmed === "no") return "tk-kw";
    if (/^\d/.test(trimmed)) return "tk-num";
    return "tk-prop";
  });
}

function highlightHtmlCss(code, isCss) {
  if (isCss) {
    const re = /\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|@[a-z-]+|#[0-9a-fA-F]{3,8}\b|[a-z-]+(?=\s*:)|-?\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms|ch|fr)?\b/g;
    return scanTokens(code, re, (m) => {
      const t = m[0];
      if (t.startsWith("/*")) return "tk-cmt";
      if (t.startsWith('"') || t.startsWith("'")) return "tk-str";
      if (t.startsWith("@")) return "tk-kw";
      if (t.startsWith("#") || /^-?\d/.test(t)) return "tk-num";
      return "tk-prop";
    });
  }
  const re = /<!--[\s\S]*?-->|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|<\/?[A-Za-z][\w.-]*|\b[a-zA-Z_:][\w:.-]*(?=\s*=)/g;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    if (t.startsWith("<!--")) return "tk-cmt";
    if (t.startsWith('"') || t.startsWith("'")) return "tk-str";
    if (t.startsWith("<")) return "tk-tag";
    return "tk-prop";
  });
}

function highlightHttp(code) {
  const re = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|\bHTTP\/[\d.]+\b|\b[1-5]\d\d\b|^[A-Za-z-]+(?=:)/gm;
  return scanTokens(code, re, (m) => {
    const t = m[0];
    if (/^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|HTTP)/.test(t)) return "tk-kw";
    if (/^[1-5]\d\d$/.test(t)) return "tk-num";
    return "tk-prop";
  });
}

export function highlightCode(code, lang = "text") {
  const norm = String(lang || "text").toLowerCase().trim();
  const clean = String(code ?? "").replace(/\r\n/g, "\n").replace(/\n$/, "");
  switch (norm) {
    case "js":
    case "javascript":
    case "ts":
    case "typescript":
    case "jsx":
    case "tsx":
    case "vue":
      return highlightJsLike(clean);
    case "json":
      return highlightJson(clean);
    case "sql":
      return highlightSql(clean);
    case "bash":
    case "sh":
    case "shell":
    case "zsh":
    case "dockerfile":
      return highlightBash(clean);
    case "yaml":
    case "yml":
      return highlightYaml(clean);
    case "html":
    case "xml":
    case "svg":
      return highlightHtmlCss(clean, false);
    case "css":
    case "scss":
      return highlightHtmlCss(clean, true);
    case "http":
      return highlightHttp(clean);
    default:
      return escapeHtml(clean);
  }
}
