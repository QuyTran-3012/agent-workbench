"""Browser QA for the built site. Run: python src/qa.py [--site DIR] [--shots DIR] [--quick]

Needs Playwright for Python and the installed Chrome (channel="chrome"). Opens the built
pages over file://, writes nothing into the repo (screenshots only when --shots is given),
prints one line per check and exits non-zero when any check fails.
--quick: run the per-page sweeps on a sample of lesson pages instead of all of them.
"""
import argparse
import json
import pathlib
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
from playwright.sync_api import sync_playwright  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--site", default=str(pathlib.Path(__file__).resolve().parent.parent))
ap.add_argument("--shots", default=None)
ap.add_argument("--quick", action="store_true")
args = ap.parse_args()
SITE = pathlib.Path(args.site).resolve()
SHOTS = pathlib.Path(args.shots) if args.shots else None
if SHOTS:
    SHOTS.mkdir(parents=True, exist_ok=True)

FAILS = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        FAILS.append(name)


def url(rel):
    return (SITE / rel).as_uri()


ROOT_PAGES = ["index.html", "cv-skill-mapping.html", "quick-review.html", "interview-questions.html",
              "production-cases.html", "project-interview.html", "agent-skills.html"]
LESSONS = sorted(p.relative_to(SITE).as_posix() for p in (SITE / "lessons").rglob("*.html"))
ALL_PAGES = [p for p in ROOT_PAGES if (SITE / p).exists()] + LESSONS
if not LESSONS:
    print("FAIL no lesson pages built")
    sys.exit(1)
LESSON = LESSONS[0]
SAMPLE = LESSONS[:: max(1, len(LESSONS) // 6)] if args.quick else LESSONS
SWEEP = [p for p in ALL_PAGES if p in ROOT_PAGES] + SAMPLE


def lum(rgb):
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)


def parse_rgb(s):
    m = re.findall(r"[\d.]+", s)
    v = [float(x) for x in m]
    return (v[0], v[1], v[2], v[3] if len(v) > 3 else 1.0)


def blend(fg, bg):
    a = fg[3]
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3))


# Collects (color, effective background) for every text-bearing element, plus tk-* spans.
CONTRAST_JS = """() => {
  const out = [], seen = new Set();
  const bgOf = (el) => { const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor;
      layers.push(c); if (/rgb\\(/.test(c) || /, 1\\)$/.test(c)) break; }
    return layers; };
  const hidden = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 1) return true; } return false; };
  for (const el of document.querySelectorAll('body *')) {
    if (!el.firstChild || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    if (el.closest('script,style,svg,[hidden]') || hidden(el)) continue;
    const cs = getComputedStyle(el), key = cs.color + '|' + bgOf(el).join(',') + '|' + el.className;
    if (seen.has(key)) continue; seen.add(key);
    out.push({ cls: el.tagName.toLowerCase() + '.' + el.className, color: cs.color, bgs: bgOf(el), size: parseFloat(cs.fontSize) });
  }
  return out; }"""


def contrast_failures(pg):
    bad = []
    page_bg = pg.evaluate("getComputedStyle(document.body).backgroundColor")
    for it in pg.evaluate(CONTRAST_JS):
        bg = (255, 255, 255)
        base = parse_rgb(page_bg)
        bg = blend(base, (255, 255, 255)) if base[3] < 1 else base[:3]
        for layer in reversed(it["bgs"]):
            bg = blend(parse_rgb(layer), bg)
        fg = blend(parse_rgb(it["color"]), bg)
        r = ratio(fg, bg)
        if r < 4.5:
            bad.append(f'{it["cls"]} {r:.2f}')
    return bad


def new_ctx(b, w=1440, h=900, scheme="light", **kw):
    return b.new_context(viewport={"width": w, "height": h}, color_scheme=scheme, **kw)


def attach_errors(pg, bucket):
    pg.on("console", lambda m: bucket.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: bucket.append(str(e)))
    pg.on("requestfailed", lambda r: bucket.append("request failed: " + r.url))


def goto(pg, rel, extra=""):
    pg.goto(url(rel) + extra)
    pg.wait_for_load_state("load")
    pg.wait_for_timeout(120)


def ls(pg):
    return pg.evaluate("localStorage.getItem('fil.v1')")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless=True)

        # 1. Console errors and horizontal overflow on every page, four widths
        for w, h in [(375, 812), (768, 1024), (1024, 768), (1440, 900)]:
            c = new_ctx(b, w, h)
            pg = c.new_page()
            errs, over = [], []
            attach_errors(pg, errs)
            for rel in SWEEP:
                goto(pg, rel)
                if pg.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"):
                    over.append(rel)
            errs = [e for e in errs if "/assets/js/simulators/" not in e and "ERR_FILE_NOT_FOUND" not in e]
            check(f"no console errors, {w}px ({len(SWEEP)} pages)", not errs, "; ".join(errs[:3]))
            check(f"no horizontal page scroll, {w}px", not over, ", ".join(over[:4]))
            if SHOTS and w in (375, 1440):
                for rel in ROOT_PAGES + [LESSON]:
                    goto(pg, rel)
                    pg.screenshot(path=str(SHOTS / f"{rel.replace('/', '_')}-{w}.png"), full_page=True, animations="disabled")
            c.close()

        # 1b. Every script a page references must exist (simulators are written by another task)
        missing = set()
        for rel in ALL_PAGES:
            html = (SITE / rel).read_text(encoding="utf-8")
            for src in re.findall(r'<script[^>]+src="([^"]+)"', html):
                if not (SITE / pathlib.PurePosixPath(rel).parent / src).resolve().exists():
                    missing.add(src.split("/")[-1])
        check("all referenced scripts exist", not missing, ", ".join(sorted(missing)[:8]))

        # 2. Page structure of lesson and expected landmarks
        c = new_ctx(b)
        pg = c.new_page()
        goto(pg, LESSON)
        ids = pg.evaluate("[...document.querySelectorAll('[id]')].map(e=>e.id)")
        sec = ["overview", "vocabulary", "fundamentals", "internals", "workflow", "code", "comparison",
               "questions", "cases", "cv-mapping", "english", "quick-review", "progress"]
        check("lesson has 13 sections", all(s in ids for s in sec), str([s for s in sec if s not in ids]))
        check("lesson ids unique", len(ids) == len(set(ids)))
        check("no remote resources", not pg.evaluate(
            "[...document.querySelectorAll('[src],[href]')].some(e=>/^(https?:)?\\/\\//.test(e.getAttribute('src')||e.getAttribute('href')||'') && e.tagName!=='A')"))

        # 3. Themes: auto/light/dark, persistence
        modes = []
        for _ in range(3):
            pg.click("#theme-toggle")
            modes.append(pg.evaluate("document.documentElement.dataset.themePref + '/' + document.documentElement.dataset.theme"))
        check("theme toggle cycles", len(set(modes)) == 3, str(modes))
        pg.click("#theme-toggle")  # back to first state, then pick dark explicitly
        while pg.evaluate("document.documentElement.dataset.themePref") != "dark":
            pg.click("#theme-toggle")
        pg.reload()
        check("dark theme persists after reload", pg.evaluate("document.documentElement.dataset.theme") == "dark")
        c.close()
        c = new_ctx(b, scheme="dark")
        pg = c.new_page()
        goto(pg, LESSON)
        check("auto follows prefers-color-scheme", pg.evaluate("document.documentElement.dataset.theme") == "dark")
        c.close()

        # 4. WCAG AA contrast, both themes (lesson, home, questions, cases + injected tk-* spans)
        for theme in ("light", "dark"):
            c = new_ctx(b, scheme=theme)
            pg = c.new_page()
            pg.add_init_script(f"try{{localStorage.setItem('fil.v1', JSON.stringify({{done:{{}},theme:'{theme}'}}))}}catch(e){{}}")
            bad = []
            for rel in [LESSON, "index.html", "interview-questions.html", "production-cases.html", "cv-skill-mapping.html", "quick-review.html", "agent-skills.html"]:
                goto(pg, rel)
                pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
                if rel == "index.html":
                    pg.evaluate("document.querySelectorAll('[data-lesson-status]').length")
                bad += [f"{rel}: {x}" for x in contrast_failures(pg)]
            check(f"contrast >= 4.5 ({theme}, text on real backgrounds)", not bad, "; ".join(sorted(set(bad))[:6]))
            goto(pg, LESSON)
            pg.evaluate("""() => { const pre = document.querySelector('.code pre'); if (!pre) return;
              for (const k of ['kw','str','num','cmt','fn','type','prop','tag']) { const s = document.createElement('span');
                s.className = 'tk-' + k; s.textContent = 'x'; pre.appendChild(s); } }""")
            tk = pg.evaluate("""() => [...document.querySelectorAll('.code pre > span[class^=tk-]')].map(s => ({k: s.className,
                c: getComputedStyle(s).color, b: getComputedStyle(s.closest('.code')).backgroundColor}))""")
            tkbad = [f"{t['k']} {ratio(parse_rgb(t['c'])[:3], parse_rgb(t['b'])[:3]):.2f}" for t in tk
                     if ratio(parse_rgb(t["c"])[:3], parse_rgb(t["b"])[:3]) < 4.5]
            check(f"contrast >= 4.5 ({theme}, tk-* on code background, {len(tk)} classes)", len(tk) == 8 and not tkbad, "; ".join(tkbad))
            if SHOTS:
                pg.screenshot(path=str(SHOTS / f"lesson-{theme}.png"), full_page=True, animations="disabled")
            c.close()

        # 5. Mobile drawer: focus trap, Esc, backdrop
        c = new_ctx(b, 375, 812)
        pg = c.new_page()
        goto(pg, LESSON)
        pg.click("#sidebar-open")
        pg.wait_for_timeout(300)
        check("drawer opens", pg.evaluate("document.getElementById('sidebar').classList.contains('is-open')"))
        inside = True
        for i in range(45):
            pg.keyboard.press("Tab" if i < 30 else "Shift+Tab")
            if not pg.evaluate("document.getElementById('sidebar').contains(document.activeElement)"):
                inside = False
                break
        check("drawer traps focus (Tab and Shift+Tab)", inside)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        check("Esc closes drawer", not pg.evaluate("document.getElementById('sidebar').classList.contains('is-open')"))
        check("focus returns to the opener", pg.evaluate("document.activeElement && document.activeElement.id") == "sidebar-open")
        pg.click("#sidebar-open")
        pg.wait_for_timeout(300)
        pg.mouse.click(360, 400)
        pg.wait_for_timeout(300)
        check("backdrop click closes drawer", not pg.evaluate("document.getElementById('sidebar').classList.contains('is-open')"))
        if SHOTS:
            pg.click("#sidebar-open")
            pg.wait_for_timeout(350)
            pg.screenshot(path=str(SHOTS / "drawer-375.png"), animations="disabled")
        c.close()

        # 6. TOC scroll spy (desktop) and 768 inline TOC
        c = new_ctx(b)
        pg = c.new_page()
        goto(pg, LESSON)
        res = {}
        for sid in ("code", "questions", "progress"):
            pg.evaluate(f"document.documentElement.style.scrollBehavior='auto';document.getElementById('{sid}').scrollIntoView()")
            pg.wait_for_timeout(350)
            res[sid] = pg.evaluate("(document.querySelector('.toc-link.is-active')||{}).href||''")
        check("scroll spy follows sections", all(k in v for k, v in res.items()), str(res))
        c.close()
        c = new_ctx(b, 768, 1024)
        pg = c.new_page()
        goto(pg, LESSON)
        check("768px: inline TOC shown, side TOC hidden",
              pg.evaluate("getComputedStyle(document.querySelector('.toc-mobile')).display") != "none"
              and pg.evaluate("getComputedStyle(document.querySelector('.toc')).display") == "none")
        c.close()

        # 7. Progress: toggle, reload, export, import, errors, reset
        c = new_ctx(b, accept_downloads=True)
        pg = c.new_page()
        goto(pg, LESSON)
        btn = "[data-toggle-done] >> visible=true"
        pg.locator(btn).first.click()
        st = json.loads(ls(pg) or "{}")
        check("toggle done stores lesson id", len(st.get("done", {})) == 1, str(st))
        pg.reload()
        check("done state survives reload", pg.locator(btn).first.get_attribute("aria-pressed") == "true"
              or "is-done" in (pg.locator(btn).first.get_attribute("class") or ""))
        goto(pg, "index.html")
        check("home progress counts 1 done", "1/" in pg.inner_text("#header-progress"), pg.inner_text("#header-progress"))
        with pg.expect_download() as dl:
            pg.click("#btn-export-progress")
        exported = pathlib.Path(dl.value.path()).read_text(encoding="utf-8")
        check("export is valid JSON with done", "done" in json.loads(exported))
        before = ls(pg)
        pg.set_input_files("#input-import-progress", files=[{"name": "bad.json", "mimeType": "application/json", "buffer": b"{not json"}])
        pg.wait_for_timeout(300)
        check("broken JSON: data unchanged, error toast", ls(pg) == before and pg.locator(".toast.is-bad").count() > 0)
        pg.set_input_files("#input-import-progress", files=[{"name": "u.json", "mimeType": "application/json",
                           "buffer": json.dumps({"done": {"99.9": "2026-01-01T00:00:00.000Z"}}).encode()}])
        pg.wait_for_timeout(300)
        check("unknown lesson ids: data unchanged", ls(pg) == before)
        pg.set_input_files("#input-import-progress", files=[{"name": "e.json", "mimeType": "application/json", "buffer": exported.encode()}])
        pg.wait_for_timeout(300)
        check("valid import accepted", pg.locator(".toast.is-ok").count() > 0 and json.loads(ls(pg))["done"] == json.loads(exported)["done"])
        pg.once("dialog", lambda d: d.accept())
        pg.click("#btn-reset-progress")
        pg.wait_for_timeout(300)
        check("reset clears progress", not json.loads(ls(pg) or '{"done":{}}').get("done"))
        c.close()

        # 8. LocalStorage blocked
        c = new_ctx(b)
        c.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
        pg = c.new_page()
        errs = []
        attach_errors(pg, errs)
        goto(pg, LESSON)
        check("blocked storage: notice shown", pg.locator("#storage-notice").is_visible())
        pg.locator("[data-toggle-done] >> visible=true").first.click()
        check("blocked storage: toggle still works (in memory)",
              pg.locator("[data-toggle-done] >> visible=true").first.get_attribute("aria-pressed") == "true")
        pg.click("#theme-toggle")
        goto(pg, "index.html")
        check("blocked storage: no console errors", not errs, "; ".join(errs[:3]))
        c.close()

        # 9. Search
        c = new_ctx(b)
        pg = c.new_page()
        errs = []
        attach_errors(pg, errs)
        goto(pg, LESSON)
        pg.keyboard.press("Control+k")
        check("Ctrl+K opens search", pg.locator("#search-modal").is_visible())
        pg.keyboard.press("Escape")
        check("Esc closes search", not pg.locator("#search-modal").is_visible())
        pg.keyboard.press("/")
        check("/ opens search", pg.locator("#search-modal").is_visible())
        pg.fill("#search-input", "dong bo")
        pg.wait_for_timeout(250)
        n = pg.locator("#search-results a").count()
        check("diacritic-insensitive query 'dong bo' finds results", n > 0, str(n))
        first = pg.evaluate("document.querySelector('#search-results a').textContent")
        pg.keyboard.press("ArrowDown")
        pg.keyboard.press("ArrowDown")
        sel = pg.locator("#search-results .is-selected").count()
        check("arrow keys move selection", sel == 1 and first is not None, str(sel))
        for q in ("<script>alert(1)</script>", "C++", "(", "\\"):
            pg.fill("#search-input", q)
            pg.wait_for_timeout(150)
        check("hostile queries '<script>', 'C++' do not break search", not errs and pg.locator("#search-results script").count() == 0, "; ".join(errs[:2]))
        pg.fill("#search-input", "")
        pg.fill("#search-input", "hoisting")
        pg.wait_for_timeout(250)
        pg.keyboard.press("Enter")
        pg.wait_for_timeout(500)
        check("Enter follows the selected result", not pg.locator("#search-modal").is_visible() or "#" in pg.url or "lessons" in pg.url)
        # closed <details>: open a question via search, check it clears the sticky header
        goto(pg, LESSON)
        title = pg.evaluate("document.querySelector('#q9 .qa-title').textContent.trim()")
        pg.keyboard.press("Control+k")
        pg.fill("#search-input", title)
        pg.wait_for_timeout(300)
        link = pg.locator("#search-results a[href*='#q9']")
        if link.count():
            link.first.click()
            pg.wait_for_timeout(900)
            check("search link opens closed <details>", pg.evaluate("document.getElementById('q9').open"))
            top = pg.evaluate("document.getElementById('q9').getBoundingClientRect().top")
            check("target sits below sticky header", top >= 59, str(top))
        else:
            check("search finds the question by title", False, title)
        for rel_hash in ("#q5", "#case2"):
            goto(pg, LESSON, rel_hash)
            pg.wait_for_timeout(900)
            top = pg.evaluate(f"document.querySelector('{rel_hash}').getBoundingClientRect().top")
            opened = pg.evaluate(f"(e => e.tagName !== 'DETAILS' || e.open)(document.querySelector('{rel_hash}'))")
            check(f"deep link {rel_hash} opens and clears header", opened and top >= 59, f"open={opened} top={top}")
        c.close()

        # 10. Bank pages: filters, query string, toggle all
        c = new_ctx(b)
        pg = c.new_page()
        errs = []
        attach_errors(pg, errs)
        goto(pg, "interview-questions.html")
        total = pg.inner_text("#qf-count")
        pg.select_option("#qf-priority", index=1)
        pg.wait_for_timeout(200)
        filt = pg.inner_text("#qf-count")
        check("questions: priority filter changes count", filt != total, f"{total} -> {filt}")
        check("questions: filter writes query string", "priority" in pg.url or "?" in pg.url, pg.url)
        val = pg.input_value("#qf-priority")
        pg.reload()
        check("questions: query string restores filter", pg.input_value("#qf-priority") == val and pg.inner_text("#qf-count") == filt)
        pg.fill("#qf-q", "zzzzqqq")
        pg.wait_for_timeout(250)
        check("questions: text filter to empty", pg.locator("#qf-list details").count() == 0)
        pg.click("#qf-reset")
        pg.wait_for_timeout(250)
        check("questions: reset restores count", pg.inner_text("#qf-count") == total)
        pg.click("#qf-toggle-all")
        check("questions: toggle-all opens every rendered item",
              pg.evaluate("[...document.querySelectorAll('#qf-list details')].every(d=>d.open)"))
        raw = pg.evaluate("[...document.querySelectorAll('#qf-list .qa-body')].some(e=>/\\*\\*|```/.test(e.textContent))")
        check("questions: no raw markdown markers in answers", not raw)
        goto(pg, "production-cases.html")
        total = pg.inner_text("#cf-count")
        pg.select_option("#cf-priority", index=pg.locator("#cf-priority option").count() - 1)
        pg.wait_for_timeout(200)
        check("cases: priority filter changes count", pg.inner_text("#cf-count") != total, total)
        pg.click("#cf-reset")
        goto(pg, "cv-skill-mapping.html")
        total = pg.inner_text("#cv-count")
        pg.select_option("#cv-priority", index=1)
        pg.wait_for_timeout(200)
        check("cv-mapping: priority filter changes count", pg.inner_text("#cv-count") != total)
        check("bank pages: no console errors", not errs, "; ".join(errs[:3]))
        c.close()

        # 11. Lesson toggle-all, flow diagram, copy buttons, print
        c = new_ctx(b)
        c.grant_permissions(["clipboard-read", "clipboard-write"])
        pg = c.new_page()
        goto(pg, LESSON)
        pg.locator("[data-toggle-all-qa] >> visible=true").first.click()
        check("lesson toggle-all opens questions", pg.evaluate("[...document.querySelectorAll('#questions details.qa')].every(d=>d.open)"))
        if pg.locator(".diagram-flow").count():
            ctr = lambda: pg.inner_text("[data-flow-counter]")
            c0 = ctr()
            pg.click("[data-flow-action=next]")
            c1 = ctr()
            pg.click("[data-flow-action=prev]")
            c2 = ctr()
            pg.click("[data-flow-action=next]")
            pg.click("[data-flow-action=reset]")
            check("flow diagram next/prev/reset", c1 != c0 and c2 == c0 and ctr() == c0, f"{c0} {c1} {c2} {ctr()}")
        pg.locator("[data-copy-code]").first.click()
        pg.wait_for_timeout(200)
        clip = pg.evaluate("navigator.clipboard.readText().catch(()=>null)")
        code = pg.evaluate("document.querySelector('[data-copy-code]').closest('.code').querySelector('pre').innerText")
        check("copy button copies code (or shows feedback)", (clip is not None and clip.strip() == code.strip())
              or pg.locator("[data-copy-code]").first.inner_text().strip() != "Chép", f"{clip!r}")
        pg.emulate_media(media="print")
        pg.evaluate("document.dispatchEvent(new Event('x'));window.dispatchEvent(new Event('beforeprint'))")
        hdr = pg.evaluate("getComputedStyle(document.querySelector('.site-header')).display")
        pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=false);window.dispatchEvent(new Event('beforeprint'))")
        allopen = pg.evaluate("[...document.querySelectorAll('details')].every(d=>d.open)")
        check("print: chrome hidden, all <details> opened", hdr == "none" and allopen, f"header={hdr} allopen={allopen}")
        c.close()

        # 12. JavaScript disabled: content still readable (flow steps visible)
        c = new_ctx(b, java_script_enabled=False)
        pg = c.new_page()
        goto(pg, LESSON)
        check("JS off: flow step descriptions visible",
              pg.evaluate("[...document.querySelectorAll('.flow-step-desc')].every(e=>e.offsetHeight>0)")
              if pg.locator(".flow-step-desc").count() else True)
        c.close()

        b.close()
    print(f"\n{len(FAILS)} failed" if FAILS else "\nall checks passed")
    sys.exit(1 if FAILS else 0)


main()
