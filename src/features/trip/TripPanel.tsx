import type { UseQueryResult } from '@tanstack/react-query'
import clsx from 'clsx'
import { ChevronLeft, Crosshair, Flag, Gauge, Hourglass, MapPin, PanelRightClose, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import type { FleetVehicle } from '../../domain/fleet'
import { OVERSPEED_KMH } from '../../domain/thresholds'
import { cardRowClass, SEVERITY_META } from '../../components/meta'
import { CardTable, ErrorState, IconButton, Section, Skeleton, type Column } from '../../components/ui'
import { formatClock, formatDay, formatDuration, formatKm, formatSpeed } from '../../lib/format'
import type { TelemetryPoint, Trip, VehicleEvent } from '../../types/database'
import { SpeedProfile } from './SpeedProfile'

interface Props {
  vehicle: FleetVehicle
  query: UseQueryResult<{ trip: Trip | null; points: TelemetryPoint[]; events: VehicleEvent[]; truncated: boolean }>
  now: number
  cursorIndex: number | null
  onCursorChange: (i: number | null) => void
  onFocusPoint: (lat: number, lng: number) => void
  onBack: () => void
  onMinimize: () => void
}

export function TripPanel({ vehicle, query, now, cursorIndex, onCursorChange, onFocusPoint, onBack, onMinimize }: Props) {
  const data = query.data
  const trip = data?.trip

  return (
    <>
      <header className="px-5 pb-3 pt-3">
        <div className="flex items-center justify-between">
          <button onClick={onBack} className="-ml-2 flex items-center rounded-full py-1 pl-0.5 pr-2.5 text-[15px] font-medium text-accent transition hover:bg-accent/10 active:opacity-60" title="Back to vehicle (Esc)">
            <ChevronLeft className="size-5" strokeWidth={2.5} /> {vehicle.label}
          </button>
          <IconButton onClick={onMinimize} aria-label="Minimise details" title="Minimise to see more map" className="max-md:hidden">
            <PanelRightClose className="size-4" />
          </IconButton>
        </div>
        {trip ? (
          <div className="animate-fade-in">
            <h2 className="text-metal mt-1.5 font-display text-[21px] font-semibold leading-tight tracking-tight">
              {trip.end_label ? (
                <>
                  {trip.start_label} <span className="text-label-3">→</span> {trip.end_label}
                </>
              ) : (
                `From ${trip.start_label}`
              )}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-label-2 tabular">
              {formatDay(trip.started_at, now)} · {formatClock(trip.started_at)}–{trip.ended_at ? formatClock(trip.ended_at) : 'now'} IST
              {vehicle.driver_name && <span>· {vehicle.driver_name}</span>}
              {trip.status === 'in_progress' && <span className="rounded-full bg-moving/14 px-2 py-0.5 text-[12px] font-semibold text-moving-ink">Live</span>}
            </p>
          </div>
        ) : (
          <Skeleton className="mt-2 h-12" />
        )}
      </header>

      <div data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--sheet-hidden,0px)+1.25rem)] scrollbar-thin">
        {query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
        ) : query.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-40" />
            <Skeleton className="h-44" />
          </div>
        ) : !trip ? (
          <p className="p-6 text-center text-[15px] text-label-2">This trip no longer exists.</p>
        ) : (
          <TripBody trip={trip} points={data.points} events={data.events} truncated={data.truncated} cursorIndex={cursorIndex} onCursorChange={onCursorChange} onFocusPoint={onFocusPoint} />
        )}
      </div>
    </>
  )
}

function TripBody({ trip, points, events, truncated, cursorIndex, onCursorChange, onFocusPoint }: {
  trip: Trip
  points: TelemetryPoint[]
  events: VehicleEvent[]
  truncated: boolean
  cursorIndex: number | null
  onCursorChange: (i: number | null) => void
  onFocusPoint: (lat: number, lng: number) => void
}) {
  const movingPct = trip.duration_s > 0 ? (trip.moving_s / trip.duration_s) * 100 : 0
  const incidents = events.filter((e) => e.event_type === 'overspeed' || e.event_type === 'long_idle')
  const speeding = Number(trip.max_speed_kmh) > OVERSPEED_KMH

  return (
    <div className="stagger space-y-4">
      {/* One summary card: headline numbers, then the details that qualify them. */}
      <section aria-label="Trip summary" className="glass-edge rounded-2xl bg-surface">
        <dl className="grid grid-cols-3 divide-x divide-hairline px-1 pt-3.5">
          <Primary label="Distance" value={formatKm(Number(trip.distance_km))} />
          <Primary label="Duration" value={formatDuration(trip.duration_s)} />
          <Primary label="Avg speed" value={formatSpeed(Number(trip.avg_speed_kmh))} hint="while moving" />
        </dl>
        <div className="mx-4 mt-3.5 flex h-2 overflow-hidden rounded-full bg-fill" title={`Moving ${Math.round(movingPct)}% of the trip`}>
          <div className="rounded-full bg-accent" style={{ width: `${movingPct}%` }} />
          <div className="ml-0.5 flex-1 rounded-full bg-idle/80" />
        </div>
        <div className="mx-4 mt-1.5 flex justify-between text-[12px] text-label-2 tabular">
          <span>
            <span className="mr-1 inline-block size-1.5 rounded-full bg-accent align-middle" />
            Moving <b className="font-semibold text-label">{formatDuration(trip.moving_s)}</b>
          </span>
          <span>
            <span className="mr-1 inline-block size-1.5 rounded-full bg-idle align-middle" />
            Stopped, engine on <b className="font-semibold text-label">{formatDuration(trip.idle_s)}</b>
          </span>
        </div>
        <dl className="mt-3 grid grid-cols-3 border-t border-hairline">
          <Secondary label="Max speed" value={formatSpeed(Number(trip.max_speed_kmh))} tone={speeding ? 'critical' : undefined} />
          <Secondary label="Halts ≥ 2 min" value={trip.halt_count} />
          <Secondary label={`Over ${OVERSPEED_KMH} km/h`} value={trip.overspeed_count === 0 ? 'None' : `${trip.overspeed_count}×`} tone={trip.overspeed_count > 0 ? 'critical' : undefined} />
        </dl>
      </section>

      <Section title="Speed over time" aside="Hover to find the moment on the map">
        <div className="px-3 pb-3 pt-3">
          <SpeedProfile points={points} cursorIndex={cursorIndex} onCursorChange={onCursorChange} />
          {truncated && <p className="mt-1 text-[12px] text-warning-ink">Showing the first 1,000 points of this trip.</p>}
        </div>
      </Section>

      <section aria-labelledby="incidents-heading">
        <h3 id="incidents-heading" className="mb-1.5 flex items-baseline justify-between px-1">
          <span className="text-[13px] font-semibold">Incidents on this trip</span>
          <span className="text-[12px] text-label-2">{incidents.length ? `${incidents.length} · tap to locate` : 'None recorded'}</span>
        </h3>
        <CardTable columns={TIMELINE_COLUMNS} template={TIMELINE_GRID}>
          <TimelineItem icon={<MapPin className="size-3.5" />} tone="start" time={trip.started_at} title={`Left ${trip.start_label}`} sub="Ignition on" onClick={() => onFocusPoint(trip.start_lat, trip.start_lng)} />
          {incidents.map((e) =>
            e.event_type === 'overspeed' ? (
              <TimelineItem
                key={e.id}
                icon={<Gauge className="size-3.5" />}
                tone="critical"
                time={e.occurred_at}
                title={`Overspeed · peak ${formatSpeed(Number(e.value))}`}
                sub={`Above ${OVERSPEED_KMH} km/h for ${formatDuration(e.duration_s ?? 0)}`}
                onClick={e.lat !== null ? () => onFocusPoint(e.lat!, e.lng!) : undefined}
              />
            ) : (
              <TimelineItem
                key={e.id}
                icon={<Hourglass className="size-3.5" />}
                tone="warning"
                time={e.occurred_at}
                title={`Long idle · ${formatDuration(e.duration_s ?? 0)}`}
                sub="Stationary with the engine running"
                onClick={e.lat !== null ? () => onFocusPoint(e.lat!, e.lng!) : undefined}
              />
            ),
          )}
          {trip.ended_at && trip.end_lat !== null ? (
            <TimelineItem icon={<Flag className="size-3.5" />} tone="end" time={trip.ended_at} title={`Arrived at ${trip.end_label}`} sub="Ignition off" onClick={() => onFocusPoint(trip.end_lat!, trip.end_lng!)} />
          ) : (
            <TimelineItem
              icon={<Timer className="size-3.5" />}
              tone="start"
              time={points[points.length - 1]?.recorded_at ?? trip.started_at}
              title="Latest position"
              sub="Trip still in progress"
              onClick={points.length ? () => onFocusPoint(points[points.length - 1].lat, points[points.length - 1].lng) : undefined}
            />
          )}
        </CardTable>
      </section>
    </div>
  )
}

const TIMELINE_COLUMNS: Column[] = [{ label: 'Time' }, { label: 'Event' }, { label: '' }]
const TIMELINE_GRID = '40px minmax(0,1fr) 16px'

function Primary({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0 px-3">
      <dt className="truncate text-[12px] text-label-2">{label}</dt>
      <dd className="text-metal truncate font-display text-[20px] font-semibold tracking-tight tabular">{value}</dd>
      {hint && <dd className="truncate text-[11px] text-label-3">{hint}</dd>}
    </div>
  )
}

function Secondary({ label, value, tone }: { label: string; value: ReactNode; tone?: 'critical' }) {
  return (
    <div className="min-w-0 px-4 py-2.5 [&+&]:border-l [&+&]:border-hairline">
      <dt className="truncate text-[11px] text-label-2">{label}</dt>
      <dd className={clsx('truncate text-[15px] font-semibold tabular', tone ? SEVERITY_META[tone].ink : 'text-label')}>{value}</dd>
    </div>
  )
}

const TONES = {
  start: 'bg-moving text-white',
  end: 'bg-label text-canvas',
  critical: 'bg-critical text-white',
  warning: 'bg-warning text-white',
}

function TimelineItem({ icon, tone, time, title, sub, onClick }: {
  icon: ReactNode
  tone: keyof typeof TONES
  time: string
  title: string
  sub?: string
  onClick?: () => void
}) {
  return (
    <li>
      <button
        onClick={onClick}
        disabled={!onClick}
        className={clsx(cardRowClass(), 'group disabled:hover:translate-y-0')}
        style={{ gridTemplateColumns: TIMELINE_GRID }}
        title={onClick ? 'Show on map' : undefined}
      >
        <span className="text-[12px] font-semibold text-label tabular">{formatClock(time)}</span>
        <span className="flex min-w-0 items-center gap-2.5">
          <span className={clsx('flex size-7 shrink-0 items-center justify-center rounded-full', TONES[tone])}>{icon}</span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium">{title}</span>
            {sub && <span className="block truncate text-[12px] text-label-2">{sub}</span>}
          </span>
        </span>
        {onClick ? <Crosshair className="size-4 text-label-3 transition group-hover:text-accent" aria-hidden /> : <span />}
      </button>
    </li>
  )
}
