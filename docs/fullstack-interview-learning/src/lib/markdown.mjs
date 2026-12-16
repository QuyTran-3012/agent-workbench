// Safe Markdown -> HTML converter per CONTENT_STANDARD.md & UI_CONTRACT.md.
// Escapes all text (no raw HTML passthrough), generates unique Vietnamese heading IDs,
// wraps tables in .table-wrap, highlights code blocks, and renders flow/seq/graph diagrams.

import { escapeHtml, highlightCode } from "./highlight.mjs";
import { renderDiagram } from "./diagrams.mjs";

const DIAGRAMS = new Set(["flow", "seq", "graph"]);

/** Creates a page-scoped unique ID registry. */
export function createIdRegistry(reserved = []) {
  const used = new Set(reserved);
  return {
    used,
    slug(text) {
      const base =
        String(text ?? "")
          .replace(/đ/g, "d")
          .replace(/Đ/g, "D")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "section";
      let candidate = base;
      let n = 2;
      while (used.has(candidate)) {
        candidate = `${base}-${n}`;
        n += 1;
      }
      used.add(candidate);
      return candidate;
    }
  };
}

function sanitizeHref(url) {
  const trimmed = String(url ?? "").trim();
  if (!trimmed) return "#";
  if (/^(?:javascript|data|vbscript):/i.test(trimmed)) return "#";
  return trimmed;
}

/** Formats inline Markdown (`code`, **bold**, *italic*, [text](url)) with full HTML escaping. */
export function formatInline(text) {
  const src = String(text ?? "");
  let out = "";
  let i = 0;

  while (i < src.length) {
    // Inline code span
    if (src[i] === "`") {
      let ticks = 1;
      while (src[i + ticks] === "`") ticks++;
      const closeIdx = src.indexOf("`".repeat(ticks), i + ticks);
      if (closeIdx !== -1 && !src.slice(i + ticks, closeIdx).includes("\n")) {
        const inner = src.slice(i + ticks, closeIdx);
        out += `<code>${escapeHtml(inner)}</code>`;
        i = closeIdx + ticks;
        continue;
      }
    }

    // Link [label](url)
    if (src[i] === "[") {
      const closeBracket = src.indexOf("]", i + 1);
      if (closeBracket !== -1 && src[closeBracket + 1] === "(") {
        const closeParen = src.indexOf(")", closeBracket + 2);
        if (closeParen !== -1 && !src.slice(i, closeParen).includes("\n")) {
          const label = src.slice(i + 1, closeBracket);
          const url = sanitizeHref(src.slice(closeBracket + 2, closeParen));
          const ext = /^https?:\/\//i.test(url) ? ` target="_blank" rel="noopener noreferrer"` : "";
          out += `<a href="${escapeHtml(url)}"${ext}>${formatInline(label)}</a>`;
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold **...**
    if (src[i] === "*" && src[i + 1] === "*") {
      const end = src.indexOf("**", i + 2);
      if (end !== -1 && end > i + 2 && !src.slice(i + 2, end).includes("\n")) {
        out += `<strong>${formatInline(src.slice(i + 2, end))}</strong>`;
        i = end + 2;
        continue;
      }
    }

    // Italic *...*
    if (src[i] === "*" && src[i + 1] !== "*" && src[i + 1] && !/\s/.test(src[i + 1])) {
      let end = i + 1;
      while (end < src.length) {
        if (src[end] === "*" && src[end + 1] !== "*" && !/\s/.test(src[end - 1])) break;
        if (src[end] === "\n") {
          end = -1;
          break;
        }
        end++;
      }
      if (end !== -1 && end < src.length && end > i + 1) {
        out += `<em>${formatInline(src.slice(i + 1, end))}</em>`;
        i = end + 1;
        continue;
      }
    }

    // Backslash escape for common punctuation
    if (src[i] === "\\" && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!|]/.test(src[i + 1])) {
      out += escapeHtml(src[i + 1]);
      i += 2;
      continue;
    }

    out += escapeHtml(src[i]);
    i += 1;
  }

  return out;
}

/** Splits a Markdown table row into cells, respecting escaped pipes `\|`. */
export function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (s[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += s[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseAlignments(sepLine) {
  return splitTableRow(sepLine).map((c) => {
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    return "left";
  });
}

function renderCodeBlock(info, code) {
  const parts = info.trim().split(/\s+/).filter(Boolean);
  const lang = (parts[0] || "text").toLowerCase();
  if (DIAGRAMS.has(lang)) {
    return renderDiagram(lang, code);
  }
  const isRun = parts.includes("run");
  const isOutput = lang === "output";
  const labelText = isRun ? `${lang} (run)` : lang;
  const highlighted = highlightCode(code, lang);
  const copyBtn = isOutput
    ? ""
    : `<button type="button" class="code-copy" data-copy-code aria-label="Sao chép code">Sao chép</button>`;

  return (
    `<div class="code${isOutput ? " code-output" : ""}">` +
    `<div class="code-head">` +
    `<span class="code-lang">${escapeHtml(labelText)}</span>` +
    copyBtn +
    `</div>` +
    `<pre><code class="language-${escapeHtml(lang)}">${highlighted}</code></pre>` +
    `</div>`
  );
}

function listTypeOf(line) {
  const m = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
  if (!m) return null;
  return {
    indent: m[1].length,
    ordered: /^\d+\./.test(m[2]),
    text: m[3]
  };
}

function renderList(lines, startIndex) {
  const first = listTypeOf(lines[startIndex]);
  const tag = first.ordered ? "ol" : "ul";
  const baseIndent = first.indent;
  const items = [];
  let i = startIndex;

  while (i < lines.length) {
    const info = listTypeOf(lines[i]);
    if (!info) break;
    if (info.indent < baseIndent) break;
    if (info.indent === baseIndent && info.ordered !== first.ordered) break;

    if (info.indent > baseIndent) {
      // Nested list belongs to previous item
      const nested = renderList(lines, i);
      if (items.length) {
        items[items.length - 1].children += nested.html;
      } else {
        items.push({ text: "", children: nested.html });
      }
      i = nested.nextIndex;
      continue;
    }

    const parts = [info.text];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      if (!next.trim()) break;
      const nextInfo = listTypeOf(next);
      if (nextInfo) break;
      if (/^\s{2,}/.test(next) && !/^\s*(`{3,}|~{3,}|>)/.test(next)) {
        parts.push(next.trim());
        i++;
      } else {
        break;
      }
    }
    items.push({ text: parts.join(" "), children: "" });
    // Skip single blank line if list continues cleanly? Keep simple: stop on blank line unless followed by same list at same indent? Actually Markdown stops or continues; stopping on blank line prevents swallowing next paragraph.
  }

  const body = items.map((it) => `<li>${formatInline(it.text)}${it.children}</li>`).join("");
  return { html: `<${tag}>${body}</${tag}>`, nextIndex: i };
}

/**
 * Renders Markdown string to HTML.
 * Options:
 * - idRegistry: page-wide unique id generator
 * - onHeading: optional callback ({level, id, text})
 * - rowIdPrefix: optional prefix to add unique ids to table rows (e.g. "term" for vocabulary)
 */
export function renderMarkdown(md, options = {}) {
  const reg = options.idRegistry ?? createIdRegistry();
  const onHeading = options.onHeading ?? null;
  const rowIdPrefix = options.rowIdPrefix ?? null;

  const lines = String(md ?? "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code / diagram block
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const info = fenceMatch[2].trim();
      const codeLines = [];
      i++;
      while (i < lines.length) {
        const cur = lines[i];
        const closeMatch = cur.match(/^\s*(`{3,}|~{3,})\s*$/);
        if (closeMatch && closeMatch[1][0] === fence[0] && closeMatch[1].length >= fence.length) {
          i++;
          break;
        }
        codeLines.push(cur);
        i++;
      }
      out.push(renderCodeBlock(info, codeLines.join("\n")));
      continue;
    }

    // Heading (# through ######)
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const id = reg.slug(text);
      if (onHeading) onHeading({ level, id, text });
      out.push(`<h${level} id="${id}">${formatInline(text)}</h${level}>`);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:---|\*\*\*|___)\s*$/.test(line)) {
      out.push("<hr>");
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      const inner = renderMarkdown(quoteLines.join("\n"), { idRegistry: reg });
      out.push(`<blockquote>${inner}</blockquote>`);
      continue;
    }

    // Table (header row + separator row)
    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      const aligns = parseAlignments(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }

      const thead = `<thead><tr>${headers
        .map((h, idx) => {
          const align = aligns[idx] && aligns[idx] !== "left" ? ` style="text-align:${aligns[idx]}"` : "";
          return `<th${align}>${formatInline(h)}</th>`;
        })
        .join("")}</tr></thead>`;

      const tbody = `<tbody>${rows
        .map((r) => {
          let rowAttr = "";
          if (rowIdPrefix && r[0]) {
            rowAttr = ` id="${reg.slug(`${rowIdPrefix}-${r[0]}`)}"`;
          }
          const cells = headers
            .map((_, idx) => {
              const align = aligns[idx] && aligns[idx] !== "left" ? ` style="text-align:${aligns[idx]}"` : "";
              return `<td${align}>${formatInline(r[idx] ?? "")}</td>`;
            })
            .join("");
          return `<tr${rowAttr}>${cells}</tr>`;
        })
        .join("")}</tbody>`;

      out.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // List
    if (listTypeOf(line)) {
      const res = renderList(lines, i);
      out.push(res.html);
      i = res.nextIndex;
      continue;
    }

    // Paragraph (consume until blank or block starter)
    const para = [line.trim()];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      if (!next.trim()) break;
      if (
        /^\s*(`{3,}|~{3,})/.test(next) ||
        /^#{1,6}\s+/.test(next) ||
        next.startsWith(">") ||
        listTypeOf(next) ||
        (next.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      para.push(next.trim());
      i++;
    }
    out.push(`<p>${formatInline(para.join(" "))}</p>`);
  }

  return out.join("\n");
}
