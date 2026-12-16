// Renders flow (interactive HTML + no-JS readable), seq (SVG), and graph (SVG) diagrams.
import { escapeHtml } from "./highlight.mjs";

let diagramSeq = 0;
function nextTitleId(prefix) {
  diagramSeq += 1;
  return `diag-title-${prefix}-${diagramSeq}`;
}

/** Word-wraps a label into lines of at most `maxChars` characters. */
export function wrapText(text, maxChars = 22) {
  const raw = String(text ?? "").trim();
  if (!raw) return [""];
  const words = raw.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      if (w.length <= maxChars) {
        cur = w;
      } else {
        for (let i = 0; i < w.length; i += maxChars) {
          const chunk = w.slice(i, i + maxChars);
          if (i + maxChars < w.length) lines.push(chunk);
          else cur = chunk;
        }
      }
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      if (w.length <= maxChars) {
        cur = w;
      } else {
        cur = "";
        for (let i = 0; i < w.length; i += maxChars) {
          const chunk = w.slice(i, i + maxChars);
          if (i + maxChars < w.length) lines.push(chunk);
          else cur = chunk;
        }
      }
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function estimateLineWidth(line, charPx = 7.6) {
  let width = 0;
  for (const ch of line) {
    if (/[WMĐQG@%&]/.test(ch)) width += charPx * 1.2;
    else if (/[ilI1.,:;|!'"`]/.test(ch)) width += charPx * 0.55;
    else if (/[A-Z]/.test(ch)) width += charPx * 1.08;
    else width += charPx;
  }
  return Math.ceil(width);
}

function maxLinesWidth(lines, charPx = 7.6) {
  return Math.max(0, ...lines.map((l) => estimateLineWidth(l, charPx)));
}

function renderSvgText(lines, x, startY, lineHeight, cls, anchor = "middle") {
  return `<text x="${x}" y="${startY}" text-anchor="${anchor}" class="${cls}">${lines
    .map((line, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : lineHeight}">${escapeHtml(line)}</tspan>`)
    .join("")}</text>`;
}

export function renderFlowDiagram(body) {
  const lines = String(body ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  let title = "Sơ đồ luồng";
  const stepLines = [];
  for (const l of lines) {
    if (l.startsWith("title:") && stepLines.length === 0) {
      title = l.slice(6).trim() || title;
    } else {
      stepLines.push(l);
    }
  }

  const steps = stepLines.map((l, idx) => {
    const pipe = l.indexOf("|");
    if (pipe === -1) {
      return { num: idx + 1, name: l, desc: "" };
    }
    return {
      num: idx + 1,
      name: l.slice(0, pipe).trim(),
      desc: l.slice(pipe + 1).trim()
    };
  });

  const stepsHtml = steps
    .map(
      (s, i) =>
        `<li class="flow-step" data-step-index="${i}">` +
        `<button type="button" class="flow-step-btn" data-flow-goto="${i}" aria-pressed="${i === 0 ? "true" : "false"}">` +
        `<span class="flow-step-num">${s.num}</span>` +
        `<span class="flow-step-name">${escapeHtml(s.name)}</span>` +
        `</button>` +
        (s.desc ? `<p class="flow-step-desc">${escapeHtml(s.desc)}</p>` : "") +
        `</li>`
    )
    .join("");

  const first = steps[0] ?? { num: 1, name: "", desc: "" };
  const total = steps.length;

  return (
    `<figure class="diagram diagram-flow" data-diagram="flow" data-total="${total}">` +
    `<div class="diagram-head">` +
    `<figcaption class="diagram-title">${escapeHtml(title)}</figcaption>` +
    `<div class="flow-controls" hidden>` +
    `<button type="button" class="btn btn-sm btn-ghost" data-flow-action="prev" disabled>Trước</button>` +
    `<span class="flow-counter" data-flow-counter>Bước 1 / ${total}</span>` +
    `<button type="button" class="btn btn-sm btn-primary" data-flow-action="next"${total <= 1 ? " disabled" : ""}>Tiếp</button>` +
    `<button type="button" class="btn btn-sm btn-ghost" data-flow-action="reset">Đặt lại</button>` +
    `</div>` +
    `</div>` +
    `<ol class="flow-steps">${stepsHtml}</ol>` +
    `<div class="flow-active-panel" hidden aria-live="polite">` +
    `<div class="flow-active-title" data-flow-active-title>Bước ${first.num}: ${escapeHtml(first.name)}</div>` +
    `<p class="flow-active-desc" data-flow-active-desc>${escapeHtml(first.desc || first.name)}</p>` +
    `</div>` +
    `</figure>`
  );
}

export function renderSeqDiagram(body) {
  const lines = String(body ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  let title = "Sơ đồ tuần tự";
  let actors = [];
  const events = [];

  for (const l of lines) {
    if (l.startsWith("title:") && actors.length === 0 && events.length === 0) {
      title = l.slice(6).trim() || title;
    } else if (l.startsWith("actors:")) {
      actors = l.slice(7).split("|").map((s) => s.trim()).filter(Boolean);
    } else if (l.startsWith("note:")) {
      events.push({ kind: "note", text: l.slice(5).trim() });
    } else {
      const m = l.match(/^(.+?)\s*(-->|->)\s*(.+?):\s*(.+)$/);
      if (m) {
        events.push({
          kind: "msg",
          from: m[1].trim(),
          dashed: m[2] === "-->",
          to: m[3].trim(),
          label: m[4].trim()
        });
      }
    }
  }

  if (actors.length === 0) {
    actors = ["Client", "Server"];
  }

  const actorIndex = new Map(actors.map((a, i) => [a, i]));
  const actorBoxes = actors.map((name) => {
    const wrapped = wrapText(name, 16);
    const w = Math.max(108, maxLinesWidth(wrapped, 8.2) + 28);
    const h = 20 + wrapped.length * 18;
    return { name, lines: wrapped, w, h };
  });

  const actorBoxH = Math.max(...actorBoxes.map((b) => b.h));

  // Pre-wrap messages and compute minimum column spacing so adjacent labels never clip or overlap
  const preparedEvents = events.map((ev) => {
    if (ev.kind === "note") {
      const nLines = wrapText(ev.text, 44);
      const nw = Math.max(180, maxLinesWidth(nLines, 7.4) + 28);
      const nh = 16 + nLines.length * 17;
      return { ...ev, lines: nLines, w: nw, h: nh };
    }
    const fi = actorIndex.get(ev.from) ?? 0;
    const ti = actorIndex.get(ev.to) ?? 0;
    const span = Math.abs(ti - fi);
    const maxChars = span <= 1 ? 24 : Math.min(40, 22 * span);
    const mLines = wrapText(ev.label, maxChars);
    const lw = maxLinesWidth(mLines, 7.4) + 18;
    return { ...ev, fi, ti, span, lines: mLines, labelW: lw };
  });

  // Compute actor X centers
  const centers = new Array(actors.length).fill(0);
  const padX = 28;
  centers[0] = padX + actorBoxes[0].w / 2;

  for (let i = 1; i < actors.length; i++) {
    const minBoxDist = actorBoxes[i - 1].w / 2 + actorBoxes[i].w / 2 + 28;
    let minLabelDist = 170;
    for (const ev of preparedEvents) {
      if (ev.kind === "msg" && ev.span === 1 && ((ev.fi === i - 1 && ev.ti === i) || (ev.fi === i && ev.ti === i - 1))) {
        minLabelDist = Math.max(minLabelDist, ev.labelW + 34);
      }
    }
    centers[i] = centers[i - 1] + Math.max(minBoxDist, minLabelDist);
  }

  // Ensure multi-span messages and notes also fit
  let rightExtra = 0;
  for (const ev of preparedEvents) {
    if (ev.kind === "msg" && ev.fi === ev.ti) {
      rightExtra = Math.max(rightExtra, 46 + ev.labelW + 16 - (centers.at(-1) - centers[ev.fi] + actorBoxes.at(-1).w / 2));
    }
  }

  let totalW = Math.ceil(centers.at(-1) + actorBoxes.at(-1).w / 2 + padX + Math.max(0, rightExtra));
  for (const ev of preparedEvents) {
    if (ev.kind === "note") {
      totalW = Math.max(totalW, ev.w + padX * 2);
    }
  }

  // Center actors if note expanded totalW
  const spanWidth = centers.at(-1) - centers[0] + actorBoxes[0].w / 2 + actorBoxes.at(-1).w / 2;
  if (totalW > spanWidth + padX * 2 + Math.max(0, rightExtra)) {
    const shift = (totalW - (spanWidth + padX * 2 + Math.max(0, rightExtra))) / 2;
    for (let i = 0; i < centers.length; i++) centers[i] += shift;
  }

  const topY = 16;
  let curY = topY + actorBoxH + 22;
  const titleId = nextTitleId("seq");
  const markerId = `seq-arrow-${diagramSeq}`;

  const eventParts = [];
  for (const ev of preparedEvents) {
    if (ev.kind === "note") {
      const nx = Math.round((totalW - ev.w) / 2);
      const ny = curY;
      eventParts.push(
        `<g class="seq-note">` +
        `<rect x="${nx}" y="${ny}" width="${ev.w}" height="${ev.h}" rx="6" class="diag-note-box"/>` +
        renderSvgText(ev.lines, totalW / 2, ny + 18, 17, "diag-note-text") +
        `</g>`
      );
      curY += ev.h + 18;
      continue;
    }

    const x1 = centers[ev.fi];
    const x2 = centers[ev.ti];
    const labelH = ev.lines.length * 16;

    if (ev.fi === ev.ti) {
      // Self message loop
      const loopW = 38;
      const loopH = Math.max(24, labelH + 6);
      const yTop = curY + 8;
      const yBot = yTop + loopH;
      const tx = x1 + loopW + 10;
      const pillW = ev.labelW;
      eventParts.push(
        `<g class="seq-msg">` +
        `<path d="M ${x1} ${yTop} L ${x1 + loopW} ${yTop} L ${x1 + loopW} ${yBot} L ${x1 + 3} ${yBot}" fill="none" class="diag-arrow${ev.dashed ? " is-dashed" : ""}" marker-end="url(#${markerId})"/>` +
        `<rect x="${tx - 4}" y="${yTop - 2}" width="${pillW}" height="${labelH + 6}" rx="4" class="diag-label-bg"/>` +
        renderSvgText(ev.lines, tx + 2, yTop + 13, 16, "diag-edge-text", "start") +
        `</g>`
      );
      curY = yBot + 18;
    } else {
      const arrowY = curY + labelH + 10;
      const midX = (x1 + x2) / 2;
      const pillW = Math.min(Math.abs(x2 - x1) - 14, ev.labelW);
      const dir = x2 > x1 ? 1 : -1;
      const xEnd = x2 - dir * 4;
      eventParts.push(
        `<g class="seq-msg">` +
        `<line x1="${x1}" y1="${arrowY}" x2="${xEnd}" y2="${arrowY}" class="diag-arrow${ev.dashed ? " is-dashed" : ""}" marker-end="url(#${markerId})"/>` +
        `<rect x="${midX - pillW / 2}" y="${curY}" width="${pillW}" height="${labelH + 4}" rx="4" class="diag-label-bg"/>` +
        renderSvgText(ev.lines, midX, curY + 13, 16, "diag-edge-text") +
        `</g>`
      );
      curY = arrowY + 22;
    }
  }

  const botY = curY + 6;
  const totalH = botY + actorBoxH + 16;

  const lifelines = centers
    .map((cx) => `<line x1="${cx}" y1="${topY + actorBoxH}" x2="${cx}" y2="${botY}" class="diag-lifeline"/>`)
    .join("");

  const drawActors = (y) =>
    actorBoxes
      .map((b, i) => {
        const cx = centers[i];
        const bx = cx - b.w / 2;
        const textY = y + (actorBoxH - (b.lines.length - 1) * 18) / 2 + 5;
        return (
          `<g class="seq-actor">` +
          `<rect x="${bx}" y="${y}" width="${b.w}" height="${actorBoxH}" rx="8" class="diag-node-box"/>` +
          renderSvgText(b.lines, cx, textY, 18, "diag-node-text") +
          `</g>`
        );
      })
      .join("");

  const svg =
    `<svg role="img" aria-labelledby="${titleId}" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" class="diagram-svg diagram-seq">` +
    `<title id="${titleId}">${escapeHtml(title)}</title>` +
    `<defs>` +
    `<marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
    `<path d="M 0 1.5 L 8.5 5 L 0 8.5 z" class="diag-arrowhead"/>` +
    `</marker>` +
    `</defs>` +
    lifelines +
    drawActors(topY) +
    eventParts.join("") +
    drawActors(botY) +
    `</svg>`;

  return (
    `<figure class="diagram diagram-seq" data-diagram="seq">` +
    `<figcaption class="diagram-title">${escapeHtml(title)}</figcaption>` +
    `<div class="diagram-scroll">${svg}</div>` +
    `</figure>`
  );
}

export function renderGraphDiagram(body) {
  const lines = String(body ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  let title = "Sơ đồ kiến trúc";
  const rows = [];
  const edges = [];

  for (const l of lines) {
    if (l.startsWith("title:") && rows.length === 0 && edges.length === 0) {
      title = l.slice(6).trim() || title;
    } else if (l.startsWith("row:")) {
      const nodes = [];
      for (const part of l.slice(4).split("|")) {
        const m = part.trim().match(/^([a-z0-9_]+)\[(.+)\]$/i);
        if (m) {
          const wrapped = wrapText(m[2].trim(), 18);
          const w = Math.max(122, maxLinesWidth(wrapped, 8.0) + 28);
          const h = 22 + wrapped.length * 18;
          nodes.push({ id: m[1], label: m[2].trim(), lines: wrapped, w, h });
        }
      }
      if (nodes.length) rows.push(nodes);
    } else {
      const m = l.match(/^(\w+)\s*->\s*(\w+)(?::\s*(.+))?$/);
      if (m) {
        edges.push({
          from: m[1],
          to: m[2],
          label: m[3] ? m[3].trim() : ""
        });
      }
    }
  }

  if (rows.length === 0) {
    return `<figure class="diagram diagram-graph"><figcaption class="diagram-title">${escapeHtml(title)}</figcaption></figure>`;
  }

  const nodeGap = 32;
  const padX = 36;
  const padY = 20;
  const hasEdgeLabels = edges.some((e) => e.label);
  const rowGap = hasEdgeLabels ? 74 : 54;

  const rowWidths = rows.map((r) => r.reduce((s, n) => s + n.w, 0) + Math.max(0, r.length - 1) * nodeGap);
  const rowHeights = rows.map((r) => Math.max(...r.map((n) => n.h)));

  // Check if any edge jumps rows and needs side lane clearance
  const nodeRow = new Map();
  rows.forEach((r, ri) => r.forEach((n) => nodeRow.set(n.id, ri)));

  let skipLanes = 0;
  for (const e of edges) {
    const r1 = nodeRow.get(e.from);
    const r2 = nodeRow.get(e.to);
    if (r1 !== undefined && r2 !== undefined && Math.abs(r2 - r1) > 1) {
      skipLanes += 1;
    }
  }
  const sideMargin = skipLanes > 0 ? padX + Math.min(4, skipLanes) * 38 : padX;

  let canvasW = Math.max(...rowWidths) + sideMargin * 2;
  // Also account for edge labels between same-row or narrow columns
  const nodeMap = new Map();
  let curY = padY;
  rows.forEach((r, ri) => {
    const rw = rowWidths[ri];
    const rh = rowHeights[ri];
    let x = (canvasW - rw) / 2;
    for (const n of r) {
      nodeMap.set(n.id, {
        ...n,
        row: ri,
        x,
        y: curY + (rh - n.h) / 2,
        cx: x + n.w / 2,
        cy: curY + rh / 2
      });
      x += n.w + nodeGap;
    }
    curY += rh + (ri < rows.length - 1 ? rowGap : 0);
  });

  const totalH = curY + padY + (edges.some((e) => nodeMap.get(e.from)?.row === nodeMap.get(e.to)?.row) ? 20 : 0);

  // Track edge ports per node to spread parallel connections cleanly
  const outCounts = new Map();
  const inCounts = new Map();
  for (const e of edges) {
    outCounts.set(e.from, (outCounts.get(e.from) || 0) + 1);
    inCounts.set(e.to, (inCounts.get(e.to) || 0) + 1);
  }
  const outSeen = new Map();
  const inSeen = new Map();

  const titleId = nextTitleId("graph");
  const markerId = `graph-arrow-${diagramSeq}`;
  let skipLaneIdx = 0;
  const labelPositions = [];
  const edgeSvg = [];

  for (const e of edges) {
    const src = nodeMap.get(e.from);
    const dst = nodeMap.get(e.to);
    if (!src || !dst) continue;

    const oi = outSeen.get(e.from) || 0;
    outSeen.set(e.from, oi + 1);
    const ii = inSeen.get(e.to) || 0;
    inSeen.set(e.to, ii + 1);

    const outTotal = outCounts.get(e.from) || 1;
    const inTotal = inCounts.get(e.to) || 1;
    const x1Off = outTotal > 1 ? (oi - (outTotal - 1) / 2) * Math.min(20, (src.w - 30) / outTotal) : 0;
    const x2Off = inTotal > 1 ? (ii - (inTotal - 1) / 2) * Math.min(20, (dst.w - 30) / inTotal) : 0;

    let pathD = "";
    let lx = 0;
    let ly = 0;

    if (src.row === dst.row) {
      // Same row: arc underneath
      const sx = src.cx + x1Off;
      const sy = src.y + src.h;
      const dx = dst.cx + x2Off;
      const dy = dst.y + dst.h + 4;
      const arcY = Math.max(sy, dy) + 34;
      pathD = `M ${sx} ${sy} C ${sx} ${arcY}, ${dx} ${arcY}, ${dx} ${dy}`;
      lx = (sx + dx) / 2;
      ly = arcY - 6;
    } else if (Math.abs(dst.row - src.row) > 1) {
      // Skip intermediate rows: route cleanly via outer margin lane
      const goingDown = dst.row > src.row;
      const sx = src.cx + x1Off;
      const sy = goingDown ? src.y + src.h : src.y;
      const dx = dst.cx + x2Off;
      const dy = goingDown ? dst.y - 4 : dst.y + dst.h + 4;
      const useRight = (src.cx + dst.cx) / 2 >= canvasW / 2;
      const laneOffset = 22 + (skipLaneIdx % 3) * 24;
      skipLaneIdx += 1;
      const edgeX = useRight ? canvasW - sideMargin + laneOffset : Math.max(16, sideMargin - laneOffset);
      pathD = `M ${sx} ${sy} C ${edgeX} ${sy}, ${edgeX} ${dy}, ${dx} ${dy}`;
      lx = 0.125 * sx + 0.75 * edgeX + 0.125 * dx;
      ly = (sy + dy) / 2;
    } else {
      const goingDown = dst.row > src.row;
      const sx = src.cx + x1Off;
      const sy = goingDown ? src.y + src.h : src.y;
      const dx = dst.cx + x2Off;
      const dy = goingDown ? dst.y - 4 : dst.y + dst.h + 4;
      const midY = (sy + dy) / 2;
      pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${dx} ${midY}, ${dx} ${dy}`;
      lx = (sx + dx) / 2;
      ly = midY;
    }

    edgeSvg.push(`<path d="${pathD}" fill="none" class="diag-edge" marker-end="url(#${markerId})"/>`);

    if (e.label) {
      const lLines = wrapText(e.label, 20);
      const lw = maxLinesWidth(lLines, 7.2) + 14;
      const lh = lLines.length * 15 + 6;
      // Move the label along the edge (alternating down/up) until it clears every node and earlier label
      const hits = (x, y) =>
        [...nodeMap.values()].some((n) => Math.abs(x - n.cx) < (lw + n.w) / 2 + 2 && Math.abs(y - (n.y + n.h / 2)) < (lh + n.h) / 2 + 2) ||
        labelPositions.some((q) => Math.abs(x - q.x) < (lw + q.w) / 2 + 2 && Math.abs(y - q.y) < (lh + q.h) / 2 + 2);
      const baseY = ly;
      for (let step = 1; hits(Math.max(lw / 2 + 8, lx), ly) && step <= 16; step++) {
        ly = baseY + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 10;
      }
      lx = Math.max(lw / 2 + 8, lx);
      labelPositions.push({ x: lx, y: ly, w: lw, h: lh });
      // Expand canvasW if side-routed label overflows
      canvasW = Math.max(canvasW, Math.ceil(lx + lw / 2 + 12));
      edgeSvg.push(
        `<g class="graph-edge-label">` +
        `<rect x="${lx - lw / 2}" y="${ly - lh / 2}" width="${lw}" height="${lh}" rx="4" class="diag-label-bg"/>` +
        renderSvgText(lLines, lx, ly - lh / 2 + 14, 15, "diag-edge-text") +
        `</g>`
      );
    }
  }

  const nodeSvg = [...nodeMap.values()]
    .map((n) => {
      const textY = n.y + (n.h - (n.lines.length - 1) * 18) / 2 + 5;
      return (
        `<g class="graph-node">` +
        `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" class="diag-node-box"/>` +
        renderSvgText(n.lines, n.cx, textY, 18, "diag-node-text") +
        `</g>`
      );
    })
    .join("");

  const svg =
    `<svg role="img" aria-labelledby="${titleId}" viewBox="0 0 ${canvasW} ${totalH}" width="${canvasW}" height="${totalH}" class="diagram-svg diagram-graph">` +
    `<title id="${titleId}">${escapeHtml(title)}</title>` +
    `<defs>` +
    `<marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">` +
    `<path d="M 0 1.5 L 8.5 5 L 0 8.5 z" class="diag-arrowhead"/>` +
    `</marker>` +
    `</defs>` +
    edgeSvg.join("") +
    nodeSvg +
    `</svg>`;

  return (
    `<figure class="diagram diagram-graph" data-diagram="graph">` +
    `<figcaption class="diagram-title">${escapeHtml(title)}</figcaption>` +
    `<div class="diagram-scroll">${svg}</div>` +
    `</figure>`
  );
}

export function renderDiagram(kind, body) {
  if (kind === "flow") return renderFlowDiagram(body);
  if (kind === "seq") return renderSeqDiagram(body);
  if (kind === "graph") return renderGraphDiagram(body);
  return `<pre class="code"><code>${escapeHtml(body)}</code></pre>`;
}
