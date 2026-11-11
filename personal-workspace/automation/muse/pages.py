"""JS snippets evaluated in the Muse page, ported byte-identical from
`app/src/modules/studio/muse/page-scripts.ts`.

Playwright Python's `page.evaluate`/`page.wait_for_function` accept the same
JS source strings as the Node API, so these constants are copied verbatim
(including the Vietnamese comments) rather than re-expressed in Python.
"""

from __future__ import annotations

PREFIX = 40

MARK_JS = """p => {
    document.querySelectorAll('[data-muse-anchor]').forEach(e => e.removeAttribute('data-muse-anchor'));
    const hits = [...document.querySelectorAll('body *')]
        .filter(e => e.textContent.trim().startsWith(p)
                     && !e.closest('[contenteditable=true],[role=textbox],textarea'));  // chữ còn trong ô nhập chưa phải tin đã gửi
    if (!hits.length) return false;
    hits[hits.length - 1].setAttribute('data-muse-anchor', '1');
    return true;
}"""

NEW_VIDEO_JS = """() => {
    const a = document.querySelector('[data-muse-anchor]');
    if (!a) return null;
    const v = [...document.querySelectorAll('video')]
        .find(v => (a.compareDocumentPosition(v) & Node.DOCUMENT_POSITION_FOLLOWING) && (v.currentSrc || v.src)
                   && Math.max(v.videoWidth, v.videoHeight) >= 640);
    return v ? (v.currentSrc || v.src) : null;
}"""

REPLY_JS = """() => {
    const a = document.querySelector('[data-muse-anchor]');
    if (!a) return '';
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out = [];
    while (w.nextNode()) {
        const n = w.currentNode, t = n.textContent.trim();
        if (t && !a.contains(n) && (a.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)
            && n.parentElement.closest('.hatch-chat-groupable-bubble')) out.push(t);  // bỏ chữ thanh bên
    }
    return out.join(' | ');
}"""

QUICK_JS = """() => {
    const a = document.querySelector('[data-muse-anchor]');
    if (!a) return [];
    // Đã có video sau prompt (kể cả chưa nạp kích thước) thì nút là gợi ý "Làm luôn cảnh tiếp theo", không phải câu hỏi.
    const after = n => a.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING;
    if ([...document.querySelectorAll('video')].some(v => after(v) && (v.currentSrc || v.src)
            && !(v.videoWidth && Math.max(v.videoWidth, v.videoHeight) < 640))) return [];
    return [...document.querySelectorAll('.hatch-chat-groupable-bubble [data-copy-exclude] button')]
        .filter(b => b.getAttribute('aria-disabled') !== 'true' && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING))
        .map(b => b.innerText.trim());
}"""

CONFIRM_TEXT = "Làm mới tiếp tục"

LOADING_JS = "() => !!document.querySelector('.hatch-chat-groupable-bubble .animate-bounce')"

SEND_FAILED_JS = """() => {
    const a = document.querySelector('[data-muse-anchor]');
    if (!a) return false;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let hit = false;
    while (w.nextNode()) {
        const n = w.currentNode;
        if ((a.contains(n) || (a.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING))
            && n.textContent.includes('Delivery not confirmed')) hit = true;
    }
    return hit;
}"""

PLUS = '[data-testid="hatch-chat-compose"]'
SWITCHER = '[data-testid="hatch-chat-switcher-trigger"]'
CHAT_UI_JS = (
    "() => [...document.querySelectorAll('"
    + PLUS
    + ", "
    + SWITCHER
    + "')].some(e => e.offsetParent)"
)
LOGIN_PANE_JS = (
    "() => { const el = document.querySelector('[data-testid=\"native-auth-access-pane\"]'); "
    "return Boolean(el && el.offsetParent) }"
)

ROW = '[data-testid="hatch-thread-row"]'
