import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const SETTLE = `transform 420ms ${EASE}`
/** Movement before a touch counts as a drag (anything less is a tap or a scroll start). */
const SLOP_PX = 6
/** How far ahead a flick carries the sheet, in ms of its release velocity. */
const FLING_MS = 180
/** Closing needs a long, deliberate pull below the lowest snap; a flick is not enough. */
const DISMISS_PULL_PX = 150

interface Options {
  /** Visible heights the sheet rests at, smallest first, in px. */
  snaps: number[]
  index: number
  onIndexChange: (index: number) => void
  /** If set, dragging below the smallest snap closes the sheet. */
  onDismiss?: () => void
  enabled: boolean
}

/**
 * A phone bottom sheet that tracks the finger 1:1. The sheet is always laid out at its tallest
 * height and slid with `transform` (GPU-composited, no layout per frame); it rests at one of the
 * snap heights and settles there with a spring-like ease, carrying the release velocity.
 *
 * Content (inside `data-sheet-scroll`) scrolls first: a swipe there only moves the sheet up to
 * open it, or down from the very top of fully open content to shrink it; it never closes it.
 * Closing is a long pull on the handle/header from the lowest snap. One gesture moves at most
 * one snap, so a quick flick can't skip from full height straight to closed.
 */
export function useBottomSheet<T extends HTMLElement>({ snaps, index, onIndexChange, onDismiss, enabled }: Options) {
  const ref = useRef<T>(null)
  const max = snaps[snaps.length - 1] ?? 0
  const offsetOf = useCallback((i: number) => max - (snaps[i] ?? max), [max, snaps])
  const latest = useRef({ index, offsetOf, onIndexChange, onDismiss, snaps })
  latest.current = { index, offsetOf, onIndexChange, onDismiss, snaps }

  // Slide up from below on first appearance.
  useLayoutEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    el.style.transition = 'none'
    el.style.transform = `translate3d(0, ${max + 40}px, 0)`
    requestAnimationFrame(() => {
      el.style.transition = SETTLE
      el.style.transform = `translate3d(0, ${latest.current.offsetOf(latest.current.index)}px, 0)`
    })
    // Only on mount / when the sheet is (re)enabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled])

  // Rest position follows the index.
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    el.style.transition = SETTLE
    el.style.transform = `translate3d(0, ${offsetOf(index)}px, 0)`
    el.style.setProperty('--sheet-hidden', `${offsetOf(index)}px`)
  }, [enabled, index, offsetOf])

  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    let startY = 0
    let startOffset = 0
    let offset = 0
    let decided = false
    let dragging = false
    let scroller: HTMLElement | null = null
    let startIndex = 0
    let canDismiss = false
    let samples: [number, number][] = []

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      startY = e.touches[0].clientY
      startIndex = latest.current.index
      startOffset = offset = latest.current.offsetOf(startIndex)
      decided = dragging = false
      scroller = (e.target as HTMLElement).closest<HTMLElement>('[data-sheet-scroll]')
      // Closing only from the handle/header, and only when already at the lowest rest.
      canDismiss = Boolean(latest.current.onDismiss) && !scroller && startIndex === 0
      samples = [[performance.now(), startY]]
    }

    const onMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY
      const dy = y - startY
      if (!decided) {
        if (Math.abs(dy) < SLOP_PX) return
        decided = true
        const fullyOpen = startIndex === latest.current.snaps.length - 1
        if (!scroller) dragging = true
        else if (fullyOpen) dragging = scroller.scrollTop <= 0 && dy > 0 // pull down from the top: shrink
        else dragging = dy < 0 // not fully open: swiping up on the content opens the sheet
        if (dragging) el.style.transition = 'none'
      }
      if (!dragging) return
      e.preventDefault()
      const lowest = latest.current.offsetOf(0)
      let next = startOffset + dy
      if (next < 0) next *= 0.25 // rubber-band above the tallest snap
      if (next > lowest && !canDismiss) next = lowest + (next - lowest) * 0.25
      offset = next
      el.style.transform = `translate3d(0, ${offset}px, 0)`
      samples.push([performance.now(), y])
      if (samples.length > 5) samples.shift()
    }

    const onEnd = () => {
      if (!dragging) return
      dragging = false
      const [t0, y0] = samples[0]
      const [t1, y1] = samples[samples.length - 1]
      const velocity = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0 // px per ms, positive = downwards
      const projected = offset + velocity * FLING_MS
      const { snaps: s, offsetOf: off, onDismiss: dismiss, onIndexChange: change, index: i } = latest.current
      // Closing goes by the distance actually pulled, never by flick velocity.
      if (dismiss && canDismiss && offset > off(0) + DISMISS_PULL_PX) {
        el.style.transition = SETTLE
        el.style.transform = `translate3d(0, ${(s[s.length - 1] ?? 0) + 40}px, 0)`
        setTimeout(dismiss, 260)
        return
      }
      let best = 0
      for (let k = 1; k < s.length; k++) if (Math.abs(off(k) - projected) < Math.abs(off(best) - projected)) best = k
      best = Math.max(startIndex - 1, Math.min(startIndex + 1, best)) // one snap per gesture
      el.style.transition = SETTLE
      el.style.transform = `translate3d(0, ${off(best)}px, 0)`
      if (best !== i) change(best)
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [enabled])

  const style: CSSProperties | undefined = enabled ? { height: max, willChange: 'transform' } : undefined
  return { ref, style }
}
