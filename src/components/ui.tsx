import clsx from 'clsx'
import { Garage, NavigationArrow, Pause, Warning, WarningOctagon, WifiSlash } from '@phosphor-icons/react'
import { ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { Severity, VehicleStatus } from '../domain/fleet'
import { SEVERITY_META, STATUS_META } from './meta'

export function StatusDot({ status, className }: { status: VehicleStatus; className?: string }) {
  return (
    <span className={clsx('relative inline-flex size-2.5 shrink-0', className)}>
      {status === 'moving' && <span className="absolute inset-0 rounded-full bg-moving animate-pulse-ring" />}
      <span
        className={clsx(
          'relative inline-flex size-2.5 rounded-full',
          status === 'offline' ? 'border-[1.5px] border-label-3 bg-transparent' : STATUS_META[status].dot,
        )}
      />
    </span>
  )
}

const STATUS_BADGE: Record<VehicleStatus, { className: string; Icon: typeof Pause }> = {
  moving: { className: 'bg-moving text-white', Icon: NavigationArrow },
  idling: { className: 'bg-idle text-[#3d2a00]', Icon: Pause },
  parked: { className: 'bg-parked text-white', Icon: Garage },
  offline: { className: 'border border-label-3 text-label-2', Icon: WifiSlash },
}

/** Solid status pill, in the same style as the severity badges. */
export function StatusBadge({ status, children }: { status: VehicleStatus; children?: ReactNode }) {
  const { className, Icon } = STATUS_BADGE[status]
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full py-1 pl-2 pr-2.5 text-[11px] font-bold uppercase leading-none tracking-[0.06em]', className)}>
      <Icon weight="fill" className={clsx('size-3', status === 'moving' && 'rotate-45')} />
      {children ?? STATUS_META[status].label}
    </span>
  )
}

/** Solid severity pill: red for critical, amber for warning, so the level reads at a glance. */
export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const Icon = severity === 'critical' ? WarningOctagon : Warning
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-1.5 pr-2 text-[10px] font-bold uppercase leading-none tracking-[0.06em] text-white',
        severity === 'critical'
          ? 'bg-critical shadow-[0_0_10px_-3px_color-mix(in_srgb,var(--critical)_60%,transparent)]'
          : 'bg-warning shadow-[0_0_10px_-3px_color-mix(in_srgb,var(--warning)_60%,transparent)]',
        className,
      )}
    >
      <Icon weight="fill" className="size-3" />
      {severity}
    </span>
  )
}

export function SeverityIcon({ severity, className }: { severity: Severity; className?: string }) {
  const Icon = severity === 'critical' ? WarningOctagon : Warning
  return <Icon weight="duotone" aria-label={severity} className={clsx('shrink-0', SEVERITY_META[severity].ink, className ?? 'size-4')} />
}

/** Capsule gauge for fuel or charge. */
export function Meter({ pct, level, className }: { pct: number; level: Severity | 'ok'; className?: string }) {
  return (
    <span
      className={clsx('inline-block h-1.5 overflow-hidden rounded-full bg-fill', className ?? 'w-10')}
      role="meter"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span
        className={clsx('block h-full rounded-full transition-[width] duration-500', level === 'ok' ? 'bg-label-2' : SEVERITY_META[level].dot)}
        style={{ width: `${Math.max(5, Math.min(100, pct))}%` }}
      />
    </span>
  )
}

interface SegmentedProps<T extends string> {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; title?: string }[]
  label: string
  size?: 'sm' | 'md'
}

/** iOS-style segmented control with a sliding thumb. */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: SegmentedProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth })
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (ref.current) ro.observe(ref.current)
    return () => ro.disconnect()
  }, [value, options.length])

  return (
    <div ref={ref} role="radiogroup" aria-label={label} className="relative flex rounded-[10px] bg-fill p-[2px]">
      {thumb && (
        <span
          className="absolute top-[2px] bottom-[2px] rounded-[8px] bg-thumb shadow-[0_3px_8px_rgb(0_0_0/0.12),0_1px_1px_rgb(0_0_0/0.04)] transition-[left,width] duration-300 ease-apple"
          style={{ left: thumb.left, width: thumb.width }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={clsx(
            'relative z-[1] flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-[8px] font-medium transition-colors',
            size === 'sm' ? 'px-1.5 py-1 text-[12px]' : 'px-2.5 py-1.5 text-[13px]',
            o.value === value ? 'text-label' : 'text-label-2 hover:text-label',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Circular translucent button, like the controls floating over Apple Maps. */
export function GlassButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={clsx(
        'glass flex size-10 items-center justify-center rounded-full text-label transition active:scale-95 hover:bg-surface-strong',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function IconButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={clsx('flex size-8 items-center justify-center rounded-full bg-fill text-label-2 transition hover:text-label active:scale-95', className)}
    >
      {children}
    </button>
  )
}

/** Inset grouped list section, as in iOS Settings. */
export function Section({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {(title || aside) && (
        <div className="mb-1.5 flex items-baseline justify-between px-1">
          {title && <h3 className="text-[13px] font-semibold text-label">{title}</h3>}
          {aside && <span className="text-xs text-label-2">{aside}</span>}
        </div>
      )}
      <div className="glass-edge overflow-hidden rounded-2xl bg-surface">{children}</div>
    </section>
  )
}

export function Row({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex min-h-11 items-center justify-between gap-4 px-4 py-2.5 text-[14px] [&+&]:border-t [&+&]:border-hairline', className)}>
      <span className="shrink-0 text-label-2">{label}</span>
      <span className="min-w-0 truncate text-right font-medium tabular">{children}</span>
    </div>
  )
}

/** Big-number tile for key metrics. */
export function Tile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Severity }) {
  return (
    <div className="glass-edge min-w-0 rounded-2xl bg-surface px-3.5 py-3">
      <dt className="truncate text-[12px] font-medium text-label-2">{label}</dt>
      <dd className={clsx('mt-0.5 truncate font-display text-[19px] font-semibold tracking-tight tabular', tone ? SEVERITY_META[tone].ink : 'text-label')}>
        {value}
      </dd>
      {sub && <dd className="truncate text-[11px] text-label-3">{sub}</dd>}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('animate-spin text-label-3', className ?? 'size-5')} />
}

export function FullScreenSpinner() {
  return (
    <div className="flex h-full items-center justify-center">
      <Spinner className="size-6" />
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={clsx('animate-shimmer rounded-2xl bg-fill-2 bg-[length:200%_100%] bg-no-repeat', className)}
      style={{ backgroundImage: 'linear-gradient(90deg, transparent 30%, var(--edge) 50%, transparent 70%)' }}
    />
  )
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 text-label-3">{icon}</div>}
      <p className="text-[15px] font-semibold">{title}</p>
      {children && <p className="mt-1 text-[13px] text-label-2">{children}</p>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl bg-critical/10 p-4 text-sm">
      <p className="font-semibold text-critical-ink">Couldn’t load data</p>
      <p className="mt-0.5 text-[13px] text-label-2">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface-strong px-3 py-1.5 text-[13px] font-semibold text-accent shadow-sm active:scale-95"
        >
          <RefreshCw className="size-3.5" /> Try Again
        </button>
      )}
    </div>
  )
}

/** Grab handle for phone bottom sheets; tapping it expands or shrinks the sheet. */
export function SheetHandle({ expanded, onToggle, label }: { expanded: boolean; onToggle: () => void; label: string }) {
  const Icon = expanded ? ChevronDown : ChevronUp
  return (
    <button onClick={onToggle} aria-label={label} title={label} aria-expanded={expanded} className="group flex w-full shrink-0 flex-col items-center pb-1 pt-2.5">
      <span className="h-1.5 w-10 rounded-full bg-label-3/60 transition group-hover:bg-label-3 group-active:w-12" />
      <Icon className="mt-0.5 size-3.5 text-label-3" />
    </button>
  )
}

export interface Column {
  label: string
  align?: 'left' | 'right'
}

/**
 * A table drawn as a tray of row cards: muted column headers, then one rounded card per row,
 * columns aligned by a shared CSS grid template.
 */
export function CardTable({ columns, template, children, className }: { columns: Column[]; template: string; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('glass-edge rounded-[20px] bg-fill-2 p-1.5', className)}>
      <div aria-hidden className="grid gap-3 px-3 pb-1.5 pt-1 text-[11px] font-medium text-label-3" style={{ gridTemplateColumns: template }}>
        {columns.map((c) => (
          <span key={c.label} className={c.align === 'right' ? 'text-right' : undefined}>
            {c.label}
          </span>
        ))}
      </div>
      <ul className="stagger space-y-1.5">{children}</ul>
    </div>
  )
}
