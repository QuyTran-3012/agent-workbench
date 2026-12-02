import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Dialog } from "@/components/ui/dialog"
import { selectableTransitions } from "@/modules/studio/remotion/transitions"
import {
  markTransitionPreviewFailed,
  TransitionPicker,
  TransitionPickerPanel,
} from "./transition-picker"

type ElementPredicate = (el: React.ReactElement<Record<string, unknown>>) => boolean

function findElements(node: React.ReactNode, match: ElementPredicate): React.ReactElement<Record<string, unknown>>[] {
  const out: React.ReactElement<Record<string, unknown>>[] = []
  const visit = (cur: React.ReactNode) => {
    if (cur == null || typeof cur === "boolean" || typeof cur === "string" || typeof cur === "number") return
    if (Array.isArray(cur)) {
      cur.forEach(visit)
      return
    }
    if (React.isValidElement(cur)) {
      const el = cur as React.ReactElement<Record<string, unknown>>
      if (match(el)) out.push(el)
      visit(el.props.children as React.ReactNode)
    }
  }
  visit(node)
  return out
}

describe("TransitionPicker", () => {
  it("renders selectableTransitions().length cards without inherit item when inheritLabel is omitted", () => {
    const items = selectableTransitions()
    const html = renderToString(
      <Dialog open={true}>
        <TransitionPickerPanel value="fade" onPick={vi.fn()} />
      </Dialog>
    )

    const liMatches = html.match(/<li\b/g) ?? []
    expect(liMatches).toHaveLength(items.length)
    expect(html).not.toContain("Theo video")
    for (const item of items) {
      expect(html).toContain(`/api/studio/transition-previews/${item.id}`)
      expect(html).toContain(item.name)
      expect(html).toContain(item.desc)
    }
    expect(html).toContain("controls")
    expect(html).toContain("muted")
    expect(html).toContain("loop")
    expect(html).toContain("playsInline")
    expect(html).toContain('preload="metadata"')
  })

  it("shows inheritLabel as the first card and calls onChange(null) when selected", () => {
    const onPick = vi.fn()
    const html = renderToString(
      <Dialog open={true}>
        <TransitionPickerPanel value={null} inheritLabel="Theo video" resolvedName="Trượt ngang" onPick={onPick} />
      </Dialog>
    )

    const items = selectableTransitions()
    const liMatches = html.match(/<li\b/g) ?? []
    expect(liMatches).toHaveLength(items.length + 1)
    const firstLiEnd = html.indexOf("</li>")
    expect(html.slice(0, firstLiEnd)).toContain("Theo video")

    const triggerHtml = renderToString(
      <TransitionPicker value={null} inheritLabel="Theo video" resolvedName="Trượt ngang" onChange={vi.fn()} />
    )
    expect(triggerHtml).toContain("Trượt ngang")

    const tree = TransitionPickerPanel({ value: "iris", inheritLabel: "Theo video", resolvedName: "Trượt ngang", onPick })
    const listItems = findElements(tree, (el) => el.type === "li")
    expect(listItems).toHaveLength(items.length + 1)
    const inheritButtons = findElements(listItems[0], (el) => typeof el.props.onClick === "function")
    expect(inheritButtons).toHaveLength(1)
    ;(inheritButtons[0].props.onClick as () => void)()
    expect(onPick).toHaveBeenCalledWith(null)
  })

  it('calls onChange("iris") when clicking "Chọn" on the iris card', () => {
    const onPick = vi.fn()
    const tree = TransitionPickerPanel({ value: "fade", onPick })
    const irisCard = findElements(tree, (el) => el.type === "li" && el.key === "iris")[0]
    expect(irisCard).toBeDefined()
    const chooseBtn = findElements(irisCard, (el) => typeof el.props.onClick === "function")[0]
    expect(chooseBtn).toBeDefined()
    ;(chooseBtn.props.onClick as () => void)()
    expect(onPick).toHaveBeenCalledWith("iris")
  })

  it("disables the trigger button when disabled is true", () => {
    const html = renderToString(<TransitionPicker value="fade" disabled={true} onChange={vi.fn()} />)
    expect(html).toMatch(/<button[^>]* disabled(=|>| )/)
  })

  it('shows "Chưa có clip xem trước" when a video fires onError', () => {
    const onVideoError = vi.fn()
    const tree = TransitionPickerPanel({ value: "fade", onPick: vi.fn(), onVideoError })
    const irisVideo = findElements(
      tree,
      (el) => el.type === "video" && el.props.src === "/api/studio/transition-previews/iris"
    )[0]
    expect(irisVideo).toBeDefined()
    ;(irisVideo.props.onError as () => void)()
    expect(onVideoError).toHaveBeenCalledWith("iris")

    const failedIds = markTransitionPreviewFailed(new Set(), "iris")
    const html = renderToString(
      <Dialog open={true}>
        <TransitionPickerPanel value="fade" failedIds={failedIds} onPick={vi.fn()} />
      </Dialog>
    )
    expect(html).toContain("Chưa có clip xem trước")
    expect(html).not.toContain('src="/api/studio/transition-previews/iris"')
    expect(html).toContain('src="/api/studio/transition-previews/fade"')
  })
})
