import type { TransitionPresentation } from "@remotion/transitions"
import { blurSlide } from "@remotion/transitions/blur-slide"
import { bookFlip } from "@remotion/transitions/book-flip"
import { clockWipe } from "@remotion/transitions/clock-wipe"
import { crossZoom } from "@remotion/transitions/cross-zoom"
import { crosswarp } from "@remotion/transitions/crosswarp"
import { cube } from "@remotion/transitions/cube"
import { dissolve } from "@remotion/transitions/dissolve"
import { dreamyZoom } from "@remotion/transitions/dreamy-zoom"
import { fade } from "@remotion/transitions/fade"
import { filmBurn } from "@remotion/transitions/film-burn"
import { flip } from "@remotion/transitions/flip"
import { iris } from "@remotion/transitions/iris"
import { linearBlur } from "@remotion/transitions/linear-blur"
import { pushCut } from "@remotion/transitions/push-cut"
import { ripple } from "@remotion/transitions/ripple"
import { slide } from "@remotion/transitions/slide"
import { swap } from "@remotion/transitions/swap"
import { wipe } from "@remotion/transitions/wipe"
import { zoomBlur } from "@remotion/transitions/zoom-blur"
import { zoomInOut } from "@remotion/transitions/zoom-in-out"
import type { TransitionId } from "./transitions"

export type PresentationSize = { width: number; height: number }

type GenericPresentation = TransitionPresentation<Record<string, unknown>>
type PresentationFactory = (size: PresentationSize) => GenericPresentation

function asPresentation<P extends Record<string, unknown>>(p: TransitionPresentation<P>): GenericPresentation {
  return p as unknown as GenericPresentation
}

const PRESENTATIONS: Record<TransitionId, PresentationFactory> = {
  fade: () => asPresentation(fade()),
  dissolve: () => asPresentation(dissolve({})),
  slide: () => asPresentation(slide()),
  wipe: () => asPresentation(wipe()),
  flip: () => asPresentation(flip()),
  "clock-wipe": (size) => asPresentation(clockWipe(size)),
  iris: (size) => asPresentation(iris(size)),
  cube: () => asPresentation(cube({ direction: "from-left" })),
  "book-flip": () => asPresentation(bookFlip({})),
  swap: () => asPresentation(swap({})),
  "push-cut": () => asPresentation(pushCut()),
  "blur-slide": () => asPresentation(blurSlide({})),
  "linear-blur": () => asPresentation(linearBlur({})),
  "zoom-blur": () => asPresentation(zoomBlur({})),
  "zoom-in-out": () => asPresentation(zoomInOut({})),
  "cross-zoom": () => asPresentation(crossZoom({})),
  "dreamy-zoom": () => asPresentation(dreamyZoom({})),
  crosswarp: () => asPresentation(crosswarp({})),
  ripple: () => asPresentation(ripple({})),
  "film-burn": () => asPresentation(filmBurn({})),
}

/** Ánh xạ id chuyển cảnh sang presentation của @remotion/transitions; id lạ rơi về fade. */
export function getPresentation(id: TransitionId, size: PresentationSize): GenericPresentation {
  const factory = Object.hasOwn(PRESENTATIONS, id) ? PRESENTATIONS[id] : PRESENTATIONS.fade
  return factory(size)
}
