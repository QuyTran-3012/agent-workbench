import { describe, expect, it } from "vitest"
import { chromium } from "playwright-core"
import {
  MARK_JS,
  NEW_VIDEO_JS,
  REPLY_JS,
  QUICK_JS,
  LOADING_JS,
  SEND_FAILED_JS,
  CHAT_UI_JS,
} from "./page-scripts"
import { ensureName, patchPage } from "./driver"
import { MuseError } from "./types"

describe.skipIf(!process.env.STUDIO_BROWSER_TESTS)("driver browser selftest", () => {
  it("instantiates MuseError with code and message", () => {
    const err1 = new MuseError("SESSION_EXPIRED")
    expect(err1.code).toBe("SESSION_EXPIRED")
    expect(err1.message).toBe("SESSION_EXPIRED")
    expect(err1.name).toBe("MuseError")

    const err2 = new MuseError("NOT_SENT", "Custom not sent")
    expect(err2.code).toBe("NOT_SENT")
    expect(err2.message).toBe("Custom not sent")
  })

  it("passes selftest assertions on fake page", async () => {
    const browser = await chromium.launch({ channel: "chrome" })
    try {
      const page = await browser.newPage()
      patchPage(page)

      // 1. Initial page with old video and prompt
      await page.setContent(
        '<div><video src="old.mp4"></video></div><p><span>mèo nhảy</span> <a>Xem thêm</a></p><div id="r"></div>'
      )
      expect(await page.evaluate(MARK_JS, "mèo")).toBe(true)
      expect(await page.evaluate(NEW_VIDEO_JS)).toBeNull()

      // 2. Add mascot video (480x480) and new video (720x1280)
      await page.evaluate(`() => {
        const r = document.getElementById('r');
        r.innerHTML = '<video src="mascot.mp4"></video><video src="new.mp4"></video>';
        const [m, n] = r.querySelectorAll('video');
        Object.defineProperty(m, 'videoWidth', {value: 480}); Object.defineProperty(m, 'videoHeight', {value: 480});
        Object.defineProperty(n, 'videoWidth', {value: 720}); Object.defineProperty(n, 'videoHeight', {value: 1280});
      }`)
      const newVideo = (await page.evaluate(NEW_VIDEO_JS)) as string | null
      expect(newVideo).toBeTruthy()
      expect(newVideo?.endsWith("new.mp4")).toBe(true)

      // 3. Reply bubble
      await page.evaluate(
        "document.getElementById('r').insertAdjacentHTML('beforebegin', '<div class=hatch-chat-groupable-bubble><p>Video xong</p></div>')"
      )
      expect(await page.evaluate(REPLY_JS)).toBe("Video xong")

      // 4. Quick suggestions while new video exists -> empty
      await page.evaluate(
        `() => document.getElementById('r').insertAdjacentHTML('beforebegin', '<div class=hatch-chat-groupable-bubble><div data-copy-exclude><button type=button aria-disabled=false><span>Mình muốn sửa một chi tiết</span></button><button type=button aria-disabled=false><span>Làm bản mới để so sánh</span></button></div></div>')`
      )
      expect(await page.evaluate(QUICK_JS)).toEqual([])

      // 5. Remove new video -> only mascot 480x480 remains -> quick suggestions return buttons
      await page.evaluate(
        'document.querySelector(\'#r video[src="new.mp4"]\').remove()'
      )
      expect(await page.evaluate(QUICK_JS)).toEqual([
        "Mình muốn sửa một chi tiết",
        "Làm bản mới để so sánh",
      ])

      // 6. Clean up exclude bubble, check send failed and loading
      await page.evaluate(
        "document.querySelector('[data-copy-exclude]').closest('.hatch-chat-groupable-bubble').remove()"
      )
      expect(await page.evaluate(SEND_FAILED_JS)).toBe(false)
      expect(await page.evaluate(LOADING_JS)).toBe(false)

      // 7. Loading bounce
      await page.evaluate(
        'document.body.insertAdjacentHTML(\'beforeend\', \'<div class="hatch-chat-groupable-bubble"><div><div class="h-2 animate-bounce"></div></div></div>\')'
      )
      expect(await page.evaluate(LOADING_JS)).toBe(true)

      // 8. Delivery not confirmed
      await page.evaluate(
        "document.querySelector('[data-muse-anchor]').insertAdjacentHTML('afterend', '<i>Delivery not confirmed</i>')"
      )
      expect(await page.evaluate(SEND_FAILED_JS)).toBe(true)

      // 9. Contenteditable textbox should not be marked
      await page.evaluate(
        "document.body.insertAdjacentHTML('beforeend', '<div contenteditable=true>chó con</div>')"
      )
      expect(await page.evaluate(MARK_JS, "chó")).toBe(false)
      expect(await page.evaluate(NEW_VIDEO_JS)).toBeNull()

      // 10. Thread row naming
      await page.setContent(
        `<div data-testid="hatch-thread-row"><span title="Video-001">Video-001</span></div>`
      )
      expect(await ensureName(page, "video-demo")).toBe(false)

      await page.setContent(
        `<div data-testid="hatch-thread-row" aria-current="page"><span title="video-demo">video-demo</span></div>`
      )
      expect(await ensureName(page, "video-demo")).toBe(true)

      // 11. CHAT_UI_JS check via evaluate & waitForFunction
      expect(await page.evaluate(CHAT_UI_JS)).toBe(false)
      await expect(
        page.waitForFunction(CHAT_UI_JS, undefined, { timeout: 250 })
      ).rejects.toThrow(/Timeout/i)
      await page.setContent('<div data-testid="hatch-chat-compose">New</div>')
      expect(await page.evaluate(CHAT_UI_JS)).toBe(true)
      await page.waitForFunction(CHAT_UI_JS, undefined, { timeout: 500 })

      await page.close()
    } finally {
      await browser.close()
    }
  })
})
