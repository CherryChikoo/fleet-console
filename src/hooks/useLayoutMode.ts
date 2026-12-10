import { useSyncExternalStore } from 'react'

/**
 * phone   < 768   map-first, panels are bottom sheets
 * tablet  < 1024  one floating panel at a time
 * laptop  < 1280  both panels fit, but the list steps aside while a vehicle is open
 * desktop          list, map and details side by side
 */
export type LayoutMode = 'phone' | 'tablet' | 'laptop' | 'desktop'

const queries = {
  tablet: window.matchMedia('(min-width: 768px)'),
  laptop: window.matchMedia('(min-width: 1024px)'),
  desktop: window.matchMedia('(min-width: 1280px)'),
}

const read = (): LayoutMode =>
  queries.desktop.matches ? 'desktop' : queries.laptop.matches ? 'laptop' : queries.tablet.matches ? 'tablet' : 'phone'

const subscribe = (onChange: () => void) => {
  const all = Object.values(queries)
  all.forEach((q) => q.addEventListener('change', onChange))
  return () => all.forEach((q) => q.removeEventListener('change', onChange))
}

export const useLayoutMode = () => useSyncExternalStore(subscribe, read)

/** Floating panel widths per mode (px). */
export const PANEL_WIDTH = {
  left: { tablet: 340, laptop: 340, desktop: 372 },
  right: { tablet: 380, laptop: 380, desktop: 400 },
} as const
export const PANEL_GAP = 12
