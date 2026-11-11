"""Pins the JS constants in `automation.muse.pages` to the exact strings in
`app/src/modules/studio/muse/page-scripts.ts`, so a future edit to either side
is caught instead of silently drifting.
"""

import unittest

from automation.muse import pages


class TestPagesPortedVerbatim(unittest.TestCase):
    def test_prefix(self):
        self.assertEqual(pages.PREFIX, 40)

    def test_confirm_text(self):
        self.assertEqual(pages.CONFIRM_TEXT, "Làm mới tiếp tục")

    def test_loading_js(self):
        self.assertEqual(
            pages.LOADING_JS,
            "() => !!document.querySelector('.hatch-chat-groupable-bubble .animate-bounce')",
        )

    def test_selectors(self):
        self.assertEqual(pages.PLUS, '[data-testid="hatch-chat-compose"]')
        self.assertEqual(pages.SWITCHER, '[data-testid="hatch-chat-switcher-trigger"]')
        self.assertEqual(pages.ROW, '[data-testid="hatch-thread-row"]')

    def test_chat_ui_js(self):
        self.assertEqual(
            pages.CHAT_UI_JS,
            "() => [...document.querySelectorAll('[data-testid=\"hatch-chat-compose\"], "
            "[data-testid=\"hatch-chat-switcher-trigger\"]')].some(e => e.offsetParent)",
        )

    def test_login_pane_js(self):
        self.assertEqual(
            pages.LOGIN_PANE_JS,
            "() => { const el = document.querySelector('[data-testid=\"native-auth-access-pane\"]'); "
            "return Boolean(el && el.offsetParent) }",
        )

    def test_mark_js_body(self):
        self.assertIn("data-muse-anchor", pages.MARK_JS)
        self.assertTrue(pages.MARK_JS.startswith("p => {"))
        self.assertIn("hits[hits.length - 1].setAttribute('data-muse-anchor', '1');", pages.MARK_JS)

    def test_new_video_js_body(self):
        self.assertIn(">= 640", pages.NEW_VIDEO_JS)
        self.assertIn("v.currentSrc || v.src", pages.NEW_VIDEO_JS)

    def test_reply_js_body(self):
        self.assertIn("hatch-chat-groupable-bubble", pages.REPLY_JS)
        self.assertIn("out.join(' | ')", pages.REPLY_JS)

    def test_quick_js_body(self):
        self.assertIn("data-copy-exclude", pages.QUICK_JS)
        self.assertIn("aria-disabled", pages.QUICK_JS)

    def test_send_failed_js_body(self):
        self.assertIn("Delivery not confirmed", pages.SEND_FAILED_JS)


if __name__ == "__main__":
    unittest.main()
