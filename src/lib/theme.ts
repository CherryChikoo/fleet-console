import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Scheme = 'light' | 'dark'

export const STORAGE_KEY = 'fleet-console.appearance'
const media = window.matchMedia('(prefers-color-scheme: dark)')
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
// Phones and low-power devices get a quick cross-fade instead of the circle reveal:
// re-blurring every glass panel on each frame of the reveal stutters there.
const lightweight = () => window.matchMedia('(max-width: 767px)').matches || (navigator.hardwareConcurrency ?? 8) <= 4
const listeners = new Set<() => void>()

/** An explicit choice wins; otherwise follow the operating system. */
function readStored(): Scheme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

let chosen = readStored()
export const currentScheme = (): Scheme => chosen ?? (media.matches ? 'dark' : 'light')

function apply() {
  const dark = currentScheme() === 'dark'
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  // The pre-paint script in index.html set a background colour; the stylesheet owns it from now on.
  document.documentElement.style.backgroundColor = ''
  listeners.forEach((l) => l())
}

media.addEventListener('change', () => chosen === null && apply())
apply()

/**
 * Switch theme, revealed in one motion: a circle growing from the control that was pressed,
 * or a quick cross-fade on phones and low-power devices. Everything, the map included, is
 * styled by CSS, so the new theme is ready in the same frame.
 */
export function setScheme(next: Scheme, origin?: { x: number; y: number }) {
  const commit = () => {
    chosen = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Private mode or blocked storage: the choice just won't persist.
    }
    flushSync(apply)
  }
  if (!document.startViewTransition || reducedMotion.matches) return commit()

  const quick = lightweight()
  const root = document.documentElement
  root.dataset.themeTransition = quick ? 'quick' : ''
  const transition = document.startViewTransition(commit)
  transition.finished.finally(() => delete root.dataset.themeTransition)
  if (quick) return
  const x = origin?.x ?? window.innerWidth / 2
  const y = origin?.y ?? 0
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', pseudoElement: '::view-transition-new(root)' },
    )
  })
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useScheme = () => useSyncExternalStore(subscribe, currentScheme)
