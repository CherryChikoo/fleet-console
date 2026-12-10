import { FLEET_TIMEZONE } from '../domain/thresholds'

const clockFmt = new Intl.DateTimeFormat('en-IN', { timeZone: FLEET_TIMEZONE, hour: '2-digit', minute: '2-digit', hour12: false })
const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: FLEET_TIMEZONE, weekday: 'short', day: 'numeric', month: 'short' })
const dateKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: FLEET_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

const toDate = (v: string | number | Date) => (v instanceof Date ? v : new Date(v))

/** 14:05 (IST) */
export const formatClock = (v: string | number | Date) => clockFmt.format(toDate(v))

/** YYYY-MM-DD in fleet time, for grouping. */
export const dateKey = (v: string | number | Date) => dateKeyFmt.format(toDate(v))

/** "Today", "Yesterday" or "Mon, 20 Oct" */
export function formatDay(v: string | number | Date, now: number): string {
  const key = dateKey(v)
  if (key === dateKey(now)) return 'Today'
  if (key === dateKey(now - 86_400_000)) return 'Yesterday'
  return dayFmt.format(toDate(v))
}

/** 45 s · 24 min · 1h 05m · 2d 3h */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h ${String(m % 60).padStart(2, '0')}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

/** "just now", "4 min ago", "3h 12m ago" */
export function formatAgo(iso: string | null, now: number): string {
  if (!iso) return 'never'
  const seconds = (now - Date.parse(iso)) / 1000
  if (seconds < 45) return 'just now'
  return `${formatDuration(seconds)} ago`
}

export const formatKm = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-IN')} km`
export const formatSpeed = (kmh: number) => `${Math.round(kmh)} km/h`
export const formatPct = (pct: number) => `${Math.round(pct)}%`

/** "Ravi Kumar" → "RK" */
export function initials(name: string | null): string {
  if (!name) return '?'
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}
