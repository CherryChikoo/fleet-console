import { describe, expect, it } from 'vitest'
import { formatAgo, formatClock, formatDay, formatDuration, formatKm } from './format'

describe('format', () => {
  it('renders durations at a useful precision', () => {
    expect(formatDuration(42)).toBe('42 s')
    expect(formatDuration(24 * 60)).toBe('24 min')
    expect(formatDuration(65 * 60)).toBe('1h 05m')
    expect(formatDuration(50 * 3600)).toBe('2d 2h')
  })
  it('shows clock times in IST', () => {
    expect(formatClock('2026-10-27T07:40:00Z')).toBe('13:10')
  })
  it('labels today and yesterday in fleet time, not UTC', () => {
    const now = Date.parse('2026-10-27T07:40:00Z') // 13:10 IST
    expect(formatDay('2026-10-26T19:00:00Z', now)).toBe('Today') // 00:30 IST on the 27th
    expect(formatDay('2026-10-26T10:00:00Z', now)).toBe('Yesterday')
  })
  it('keeps relative times short', () => {
    const now = Date.parse('2026-10-27T07:40:00Z')
    expect(formatAgo('2026-10-27T07:39:40Z', now)).toBe('just now')
    expect(formatAgo('2026-10-27T04:28:00Z', now)).toBe('3h 12m ago')
    expect(formatAgo(null, now)).toBe('never')
  })
  it('uses one decimal for short distances only', () => {
    expect(formatKm(4.26)).toBe('4.3 km')
    expect(formatKm(123.4)).toBe('123 km')
  })
})
