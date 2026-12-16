(function () {
  "use strict";
  var DOCS = ["The quick brown fox jumps over the lazy dog", "Quick foxes are running and jumping in the garden", "Cà phê sữa đá rất ngon, quán cà phê này đông khách", "The Dog runs after the foxes"];
  var STOP = ["the", "a", "an", "and", "are", "in", "over", "after", "this", "và", "của", "là", "này", "rất"];
  var K1 = 1.2, B = 0.75;

  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (/(x|ch|sh|ss)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 5 && /ing$/.test(w)) { w = w.slice(0, -3); return /(.)\1$/.test(w) ? w.slice(0, -1) : w; }
    if (w.length > 4 && /ed$/.test(w)) { w = w.slice(0, -2); return /(.)\1$/.test(w) ? w.slice(0, -1) : w; }
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function foldText(t) { return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D"); }
  function analyze(text, o) {
    var stops = o.fold ? STOP.map(foldText) : STOP;
    var toks = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return toks.map(function (t) {
      if (o.lower) t = t.toLowerCase();
      if (o.fold) t = foldText(t);
      return t;
    }).filter(function (t) { return !(o.stop && stops.indexOf(t) >= 0); }).map(function (t) { return o.stem ? stem(t) : t; });
  }
  function build(docs, o) {
    var dict = {}, lens = docs.map(function (d, i) {
      var toks = analyze(d, o);
      toks.forEach(function (t) { dict[t] = dict[t] || {}; dict[t][i] = (dict[t][i] || 0) + 1; });
      return toks.length;
    });
    return { dict: dict, lens: lens, avg: lens.reduce(function (a, b) { return a + b; }, 0) / (lens.length || 1) };
  }
  function search(ix, n, terms, mode) {
    var uniq = terms.filter(function (t, i) { return terms.indexOf(t) === i; }), res = [];
    for (var d = 0; d < n; d++) {
      var parts = [], score = 0, hit = 0;
      uniq.forEach(function (t) {
        var p = ix.dict[t], tf = p ? (p[d] || 0) : 0;
        if (!tf) return;
        var df = Object.keys(p).length, idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        var part = idf * tf * (K1 + 1) / (tf + K1 * (1 - B + B * ix.lens[d] / ix.avg));
        parts.push(t + ": tf=" + tf + ", df=" + df + ", idf=" + idf.toFixed(3) + ", điểm=" + part.toFixed(3));
        score += part; hit++;
      });
      if (hit && (mode !== "and" || hit === uniq.length)) res.push({ d: d, score: score, parts: parts });
    }
    return res.sort(function (a, b) { return b.score - a.score; });
  }

  Sim.register("inverted-index", {
    title: "Inverted Index, Analyzer và BM25",
    hint: "Mô hình đơn giản hóa: tokenizer tách theo ký tự không phải chữ/số, stemmer tiếng Anh chỉ vài luật suffix (không phải Porter đầy đủ), stopword là danh sách ngắn. BM25 cổ điển (k1 = 1.2, b = 0.75) với idf kiểu Lucene ln(1 + (N - df + 0.5)/(df + 0.5)); Lucene 8+ bỏ thừa số (k1 + 1) nên số tuyệt đối nhỏ hơn 2,2 lần, thứ tự không đổi. Điểm tính trên toàn bộ tài liệu như một shard duy nhất. Truy vấn term không qua analyzer nên phải khớp đúng token trong từ điển.",
    mount: function (root, ui) {
      var docs = DOCS.slice(), o = { lower: true, fold: false, stop: true, stem: true }, q = "running foxes", mode = "or";
      var chks = [["lower", "Lowercase"], ["fold", "Bỏ dấu (strip diacritics)"], ["stop", "Stopwords"], ["stem", "Stemming tiếng Anh đơn giản"]].map(function (a) {
        return ui.checkbox(a[1], o[a[0]], function (v) { o[a[0]] = v; render(); });
      });
      var qIn = ui.el("input", { type: "text", value: q, "aria-label": "Truy vấn", oninput: function (e) { q = e.target.value; render(); } });
      var sMode = ui.select("Kiểu truy vấn", [{ value: "or", label: "match (OR)" }, { value: "and", label: "match (AND)" }, { value: "term", label: "term (không analyze)" }], function (v) { mode = v; render(); });
      var docBox = ui.el("div", { class: "sim-controls" });
      var pTok = ui.panel("Token sau analyzer"), pDict = ui.panel("Term dictionary và postings (doc:tf)"), pRes = ui.panel("Kết quả xếp hạng BM25");
      function drawDocs() {
        docBox.textContent = "";
        docs.forEach(function (d, i) {
          docBox.appendChild(ui.el("label", { class: "sim-control-field" }, ui.el("span", { text: "Doc " + (i + 1) }), ui.el("textarea", { rows: 2, value: d, "aria-label": "Tài liệu " + (i + 1), oninput: function (e) { docs[i] = e.target.value; render(); } })));
        });
      }
      function render() {
        var ix = build(docs, o), n = docs.length;
        [pTok, pDict, pRes].forEach(function (p) { p.body.textContent = ""; });
        docs.forEach(function (d, i) { pTok.body.appendChild(ui.el("div", { class: "sim-item", text: "Doc " + (i + 1) + " (" + ix.lens[i] + " token): " + analyze(d, o).join(" | ") })); });
        pTok.body.appendChild(ui.el("div", { class: "is-muted", text: "Độ dài trung bình avgdl = " + ix.avg.toFixed(2) }));
        Object.keys(ix.dict).sort().forEach(function (t) {
          var p = ix.dict[t];
          pDict.body.appendChild(ui.el("div", { class: "sim-item is-muted", text: t + " (df=" + Object.keys(p).length + ") -> " + Object.keys(p).map(function (d) { return (+d + 1) + ":" + p[d]; }).join(", ") }));
        });
        var terms = mode === "term" ? [q.trim()] : analyze(q, o);
        pRes.body.appendChild(ui.el("div", { text: (mode === "term" ? "term (giữ nguyên, không analyze): " : "Query sau analyzer: ") + (terms.filter(Boolean).join(" ") || "(rỗng)") }));
        var res = terms.filter(Boolean).length ? search(ix, n, terms.filter(Boolean), mode) : [];
        if (!res.length) pRes.body.appendChild(ui.el("div", { class: "sim-item is-bad", text: "Không có tài liệu nào khớp." + (mode === "term" ? " Term phải trùng khít token trong dictionary (đúng hoa/thường, dấu, dạng đã stem)." : "") }));
        res.forEach(function (r, k) {
          pRes.body.appendChild(ui.el("div", { class: "sim-item " + (k === 0 ? "is-ok" : "is-muted"), text: "#" + (k + 1) + " Doc " + (r.d + 1) + ": score " + r.score.toFixed(3) + " | " + r.parts.join(" ; ") }));
        });
      }
      root.appendChild(ui.el("div", { class: "sim-controls" }, chks[0], chks[1], chks[2], chks[3]));
      root.appendChild(docBox);
      root.appendChild(ui.el("div", { class: "sim-controls" }, ui.el("label", { class: "sim-control-field" }, ui.el("span", { text: "Truy vấn" }), qIn), sMode));
      root.appendChild(ui.controls([
        { label: "Thêm tài liệu", kind: "ghost", onClick: function () { if (docs.length < 5) { docs.push("Tài liệu mới về fox và dog"); drawDocs(); render(); } } },
        { label: "Bớt tài liệu", kind: "ghost", onClick: function () { if (docs.length > 3) { docs.pop(); drawDocs(); render(); } } }
      ]));
      root.appendChild(ui.el("div", { class: "sim-grid" }, pTok.el, pDict.el, pRes.el));
      drawDocs(); render();
      return function () {
        docs = DOCS.slice(); o = { lower: true, fold: false, stop: true, stem: true }; q = "running foxes"; mode = "or";
        chks[0].input.checked = true; chks[1].input.checked = false; chks[2].input.checked = true; chks[3].input.checked = true;
        qIn.value = q; sMode.input.value = "or"; drawDocs(); render();
      };
    }
  });
})();
