import { useMemo, useRef, useState, useLayoutEffect, type PointerEvent } from 'react'
import { OVERSPEED_KMH } from '../../domain/thresholds'
import { haltRuns } from '../../domain/trip-metrics'
import { formatClock, formatSpeed } from '../../lib/format'
import type { TelemetryPoint } from '../../types/database'

const HEIGHT = 156
const PAD = { top: 18, right: 10, bottom: 22, left: 30 }

/**
 * Speed over time for one trip. Hovering moves a cursor along the route on the map,
 * so "where was it doing 94?" or "where did it sit for 14 minutes?" is one gesture.
 */
export function SpeedProfile({ points, cursorIndex, onCursorChange }: {
  points: TelemetryPoint[]
  cursorIndex: number | null
  onCursorChange: (i: number | null) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(360)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const model = useMemo(() => {
    if (points.length < 2) return null
    const times = points.map((p) => Date.parse(p.recorded_at))
    const t0 = times[0]
    const t1 = times[times.length - 1]
    const yMax = Math.max(OVERSPEED_KMH + 20, Math.ceil(Math.max(...points.map((p) => p.speed_kmh)) / 20) * 20)
    const innerW = Math.max(10, width - PAD.left - PAD.right)
    const innerH = HEIGHT - PAD.top - PAD.bottom
    const x = (t: number) => PAD.left + ((t - t0) / Math.max(1, t1 - t0)) * innerW
    const y = (v: number) => PAD.top + innerH - (v / yMax) * innerH
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(times[i]).toFixed(1)},${y(p.speed_kmh).toFixed(1)}`).join('')
    const area = `${line}L${x(t1).toFixed(1)},${y(0)}L${x(t0).toFixed(1)},${y(0)}Z`
    const halts = haltRuns(points.map((p, i) => ({ t: times[i], lat: p.lat, lng: p.lng, speedKmh: p.speed_kmh }))).map((r) => ({
      x: x(r.startT),
      w: Math.max(1, x(r.endT) - x(r.startT)),
    }))
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => t0 + (t1 - t0) * f)
    return { times, x, y, line, area, halts, ticks, yMax, innerW }
  }, [points, width])

  if (!model) return <p className="text-xs text-label-2">Not enough data for a speed profile.</p>

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const t = model.times[0] + ((px - PAD.left) / model.innerW) * (model.times[model.times.length - 1] - model.times[0])
    let lo = 0
    let hi = model.times.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (model.times[mid] < t) lo = mid + 1
      else hi = mid
    }
    const i = lo > 0 && Math.abs(model.times[lo - 1] - t) < Math.abs(model.times[lo] - t) ? lo - 1 : lo
    onCursorChange(i)
  }

  const cursor = cursorIndex !== null ? points[cursorIndex] : null
  const cx = cursor ? model.x(model.times[cursorIndex!]) : 0
  const limitY = model.y(OVERSPEED_KMH)

  return (
    <div ref={ref} className="relative select-none">
      <svg width={width} height={HEIGHT} onPointerMove={onMove} onPointerLeave={() => onCursorChange(null)} className="block touch-none" role="img" aria-label="Speed over the trip">
        <defs>
          <linearGradient id="speed-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--accent)' }} stopOpacity="0.3" />
            <stop offset="1" style={{ stopColor: 'var(--accent)' }} stopOpacity="0.02" />
          </linearGradient>
          <clipPath id="over-limit">
            <rect x={0} y={0} width={width} height={limitY} />
          </clipPath>
        </defs>
        {[0, OVERSPEED_KMH / 2, OVERSPEED_KMH].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={model.y(v)} y2={model.y(v)} className="stroke-hairline" />
            <text x={PAD.left - 6} y={model.y(v)} dy="0.32em" textAnchor="end" className="fill-label-3 text-[10px] tabular">
              {v}
            </text>
          </g>
        ))}
        {model.halts.map((h, i) => (
          <rect key={i} x={h.x} y={PAD.top} width={h.w} height={HEIGHT - PAD.top - PAD.bottom} rx={2} className="fill-idle/20" />
        ))}
        <path d={model.area} fill="url(#speed-fill)" />
        <path d={model.line} fill="none" className="stroke-accent" strokeWidth={1.75} strokeLinejoin="round" />
        <path d={model.line} fill="none" className="stroke-critical" strokeWidth={2.25} strokeLinejoin="round" clipPath="url(#over-limit)" />
        <line x1={PAD.left} x2={width - PAD.right} y1={limitY} y2={limitY} className="stroke-critical" strokeDasharray="3 3" strokeOpacity={0.7} />
        <text x={width - PAD.right} y={limitY - 4} textAnchor="end" className="fill-critical-ink text-[10px] font-semibold">
          Limit {OVERSPEED_KMH}
        </text>
        <text x={4} y={9} className="fill-label-3 text-[10px] font-medium">
          km/h
        </text>
        {model.ticks.map((t, i) => (
          <text key={i} x={model.x(t)} y={HEIGHT - 5} textAnchor={i === 0 ? 'start' : i === model.ticks.length - 1 ? 'end' : 'middle'} className="fill-label-3 text-[10px] tabular">
            {formatClock(t)}
          </text>
        ))}
        {cursor && (
          <g>
            <line x1={cx} x2={cx} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-label-3" />
            <circle cx={cx} cy={model.y(cursor.speed_kmh)} r={4} className="fill-accent stroke-white" strokeWidth={2} />
          </g>
        )}
      </svg>
      {cursor && (
        <div
          className="glass pointer-events-none absolute -top-1 -translate-x-1/2 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap tabular"
          style={{ left: Math.min(Math.max(cx, 55), width - 55) }}
        >
          {formatClock(cursor.recorded_at)} · {formatSpeed(cursor.speed_kmh)}
        </div>
      )}
      <div className="mt-1.5 flex gap-4 text-[11px] text-label-2">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full bg-accent" /> Speed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full bg-critical" /> Above {OVERSPEED_KMH} km/h
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-idle/30" /> Halt
        </span>
      </div>
    </div>
  )
}
