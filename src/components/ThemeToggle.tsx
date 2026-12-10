import clsx from 'clsx'
import { Moon, Sun } from 'lucide-react'
import { setScheme, useScheme } from '../lib/theme'

/** One-click light/dark switch. The icon shows what you'll switch to. */
export function ThemeToggle({ className }: { className?: string }) {
  const scheme = useScheme()
  const next = scheme === 'dark' ? 'light' : 'dark'
  const label = `Switch to ${next} mode`
  return (
    <button
      type="button"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        setScheme(next, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
      }}
      aria-label={label}
      title={label}
      className={clsx(
        // Icons are stacked in one grid cell so they can cross-fade; no positioning of our own,
        // so callers can place the button (e.g. absolutely) without fighting this class list.
        'grid size-9 place-items-center overflow-hidden rounded-full bg-fill text-label-2 transition hover:bg-fill-2 hover:text-label active:scale-95',
        className,
      )}
    >
      <Sun className={clsx('col-start-1 row-start-1 size-[18px] transition-[transform,opacity] duration-500 ease-apple', scheme === 'dark' ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0')} />
      <Moon className={clsx('col-start-1 row-start-1 size-[17px] transition-[transform,opacity] duration-500 ease-apple', scheme === 'light' ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-50 opacity-0')} />
    </button>
  )
}
