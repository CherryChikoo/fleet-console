import clsx from 'clsx'
import { PanelRightClose, Phone, Route, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { energyLevel, type FleetVehicle } from '../../domain/fleet'
import { useVehicleTrips } from '../../hooks/useFleetData'
import { cardRowClass, SEVERITY_META } from '../../components/meta'
import { SeverityBadge, CardTable, EmptyState, ErrorState, IconButton, Meter, Row, Section, Segmented, SeverityIcon, Skeleton, StatusBadge, type Column } from '../../components/ui'
import { VehicleAvatar } from '../../components/VehicleAvatar'
import { dateKey, formatAgo, formatClock, formatDay, formatDuration, formatKm, formatSpeed, initials } from '../../lib/format'
import type { Trip } from '../../types/database'
import { statusStory, whereabouts } from '../fleet/describe'

interface Props {
  vehicle: FleetVehicle
  now: number
  trailTripIds: Set<string>
  onClose: () => void
  onMinimize: () => void
  onOpenTrip: (id: string) => void
  onHoverTrip: (id: string | null) => void
}

type Tab = 'overview' | 'trips'

export function VehiclePanel({ vehicle: v, now, trailTripIds, onClose, onMinimize, onOpenTrip, onHoverTrip }: Props) {
  const trips = useVehicleTrips(v.id)
  const [tab, setTab] = useState<Tab>('overview')
  const { headline, sub } = statusStory(v, now)
  const powertrain = v.powertrain === 'ev' ? 'Electric' : v.powertrain === 'cng' ? 'CNG' : 'Diesel'

  return (
    <>
      <header className="flex items-center gap-3 px-5 pb-3 pt-4">
        <VehicleAvatar vehicle={v} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-metal truncate font-display text-[22px] font-semibold leading-tight tracking-tight">{v.label}</h2>
          <p className="truncate text-[13px] text-label-2">
            <span className="font-mono">{v.registration_number}</span> · {v.make} {v.model}
          </p>
        </div>
        <IconButton onClick={onMinimize} aria-label="Minimise details" title="Minimise to see more map" className="max-md:hidden">
          <PanelRightClose className="size-4" />
        </IconButton>
        <IconButton onClick={onClose} aria-label="Close vehicle details" title="Close (Esc)">
          <X className="size-4" strokeWidth={2.5} />
        </IconButton>
      </header>

      <div data-sheet-scroll className="stagger min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--sheet-hidden,0px)+1.25rem)] scrollbar-thin">
        <div className="glass-edge rounded-2xl bg-surface p-4">
          <StatusBadge status={v.status} />
          <p className="text-metal mt-2.5 font-display text-[19px] font-semibold tracking-tight tabular">{headline}</p>
          <p className="mt-0.5 text-[13px] text-label-2">{sub}</p>
        </div>

        {v.issues.length > 0 && (
          <section aria-labelledby="alerts-heading" className="space-y-2">
            <h3 id="alerts-heading" className="flex items-baseline justify-between px-1 text-[13px] font-semibold">
              Active alerts <span className="text-[12px] font-normal text-label-2">this vehicle, right now</span>
            </h3>
            {v.issues.map((issue) => (
              <div key={issue.kind} className={clsx('flex gap-3 rounded-2xl p-3.5', SEVERITY_META[issue.severity].tint)}>
                <SeverityIcon severity={issue.severity} className="mt-0.5 size-[18px]" />
                <p className="text-[13px] leading-relaxed">
                  <span className="flex items-center gap-2">
                    <span className={clsx('text-[14px] font-semibold', SEVERITY_META[issue.severity].ink)}>{issue.label}</span>
                    <SeverityBadge severity={issue.severity} />
                  </span>
                  <span className="text-label-2">{issue.detail}</span>
                </p>
              </div>
            ))}
          </section>
        )}

        <Segmented<Tab>
          label="Vehicle details"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'trips', label: <>Trips{trips.data && <span className="text-label-3 tabular">{trips.data.length}</span>}</> },
          ]}
        />

        {tab === 'overview' ? (
          <div className="stagger space-y-4">
            <Section title="Today">
              <dl className="grid grid-cols-2">
                <TodayCell label="Distance" value={formatKm(v.distance_today_km)} />
                <TodayCell label="Trips" value={v.trips_today} />
                <TodayCell label="Driving" value={formatDuration(v.moving_today_s)} />
                <TodayCell label="Idle, engine on" value={formatDuration(v.idle_today_s)} />
              </dl>
            </Section>

            <Section title="Vehicle">
              <Row label="Location">{whereabouts(v)}</Row>
              <Row label="Speed">{v.status === 'moving' ? formatSpeed(v.speed_kmh ?? 0) : 'Stationary'}</Row>
              <EnergyRow vehicle={v} />
              <Row label="Last update">
                {v.last_seen_at ? formatClock(v.last_seen_at) : '—'} <span className="font-normal text-label-2">· {formatAgo(v.last_seen_at, now)}</span>
              </Row>
              <Row label="Odometer">{v.odometer_km !== null ? formatKm(v.odometer_km) : '—'}</Row>
              <Row label="Type">
                {powertrain} {v.vehicle_type}
              </Row>
              <Row label="Home depot">{v.home_depot}</Row>
            </Section>

            <Section title="Driver">
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/12 text-[13px] font-semibold text-accent ring-1 ring-accent/15">
                  {initials(v.driver_name)}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[14px] font-semibold">{v.driver_name ?? 'Unassigned'}</span>
                  <span className="text-[12px] text-label-2">{v.driver_name ? 'Assigned driver' : 'No driver on this vehicle'}</span>
                </span>
                {v.driver_phone && (
                  <a
                    href={`tel:${v.driver_phone.replace(/\s/g, '')}`}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-moving/14 px-3.5 text-[13px] font-semibold text-moving-ink transition hover:bg-moving/22 active:scale-95"
                    aria-label={`Call ${v.driver_name}`}
                  >
                    <Phone className="size-3.5" /> Call
                  </a>
                )}
              </div>
              {v.driver_phone && (
                <Row label="Phone" className="border-t border-hairline">
                  {v.driver_phone}
                </Row>
              )}
            </Section>
          </div>
        ) : trips.isPending ? (
          <Skeleton className="h-64" />
        ) : trips.isError ? (
          <ErrorState message={trips.error.message} onRetry={() => trips.refetch()} />
        ) : trips.data.length === 0 ? (
          <div className="rounded-2xl bg-surface">
            <EmptyState icon={<Route className="size-8" />} title="No Trips">
              Nothing recorded in the last 7 days.
            </EmptyState>
          </div>
        ) : (
          <TripList trips={trips.data} now={now} trailTripIds={trailTripIds} onOpen={onOpenTrip} onHover={onHoverTrip} />
        )}
      </div>
    </>
  )
}

function TodayCell({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="px-4 py-3 [&:nth-child(-n+2)]:border-b [&:nth-child(-n+2)]:border-hairline [&:nth-child(odd)]:border-r [&:nth-child(odd)]:border-hairline">
      <dt className="text-[12px] text-label-2">{label}</dt>
      <dd className="text-metal font-display text-[19px] font-semibold tracking-tight tabular">{value}</dd>
    </div>
  )
}

function EnergyRow({ vehicle }: { vehicle: FleetVehicle }) {
  const energy = energyLevel(vehicle)
  if (!energy) return null
  return (
    <Row label={energy.label}>
      <span className="inline-flex items-center gap-2">
        <Meter pct={energy.pct} level={energy.level} className="w-14" />
        <span className={energy.level === 'ok' ? undefined : SEVERITY_META[energy.level].ink}>{Math.round(energy.pct)}%</span>
      </span>
    </Row>
  )
}

const TRIP_COLUMNS: Column[] = [{ label: 'Time' }, { label: 'Route' }, { label: 'Distance', align: 'right' }]
const TRIP_GRID = '44px minmax(0,1fr) 62px'

function TripList({ trips, now, trailTripIds, onOpen, onHover }: {
  trips: Trip[]
  now: number
  trailTripIds: Set<string>
  onOpen: (id: string) => void
  onHover: (id: string | null) => void
}) {
  const days = useMemo(() => {
    const groups = new Map<string, Trip[]>()
    for (const t of trips) {
      const key = dateKey(t.started_at)
      groups.set(key, [...(groups.get(key) ?? []), t])
    }
    return [...groups.values()]
  }, [trips])

  return (
    <div className="animate-fade-in space-y-4" onMouseLeave={() => onHover(null)}>
      <p className="px-1 text-[12px] text-label-2">Last 7 days. Hover a trip to highlight it on the map; tags show incidents on that trip.</p>
      {days.map((dayTrips) => {
        const km = dayTrips.reduce((sum, t) => sum + Number(t.distance_km), 0)
        return (
          <section key={dayTrips[0].id}>
            <h3 className="mb-1.5 flex items-baseline justify-between px-1">
              <span className="text-[13px] font-semibold">{formatDay(dayTrips[0].started_at, now)}</span>
              <span className="text-[12px] text-label-2 tabular">
                {dayTrips.length} trips · {formatKm(km)}
              </span>
            </h3>
            <CardTable columns={TRIP_COLUMNS} template={TRIP_GRID}>
              {dayTrips.map((t) => (
                <li key={t.id}>
                  <TripRow trip={t} onTrail={trailTripIds.has(t.id)} onOpen={onOpen} onHover={onHover} />
                </li>
              ))}
            </CardTable>
          </section>
        )
      })}
    </div>
  )
}

function TripRow({ trip: t, onTrail, onOpen, onHover }: { trip: Trip; onTrail: boolean; onOpen: (id: string) => void; onHover: (id: string | null) => void }) {
  const live = t.status === 'in_progress'
  return (
    <button
      onClick={() => onOpen(t.id)}
      onMouseEnter={() => onHover(onTrail ? t.id : null)}
      onFocus={() => onHover(onTrail ? t.id : null)}
      className={clsx(cardRowClass(), 'items-start')}
      style={{ gridTemplateColumns: TRIP_GRID }}
    >
      <span className="text-[12px] leading-tight text-label-2 tabular">
        <span className="block font-semibold text-label">{formatClock(t.started_at)}</span>
        {live ? <span className="font-semibold text-moving-ink">now</span> : formatClock(t.ended_at!)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium">
          {live ? `From ${t.start_label}` : <>{t.start_label} <span className="text-label-3">→</span> {t.end_label}</>}
        </span>
        {(live || t.overspeed_count > 0 || t.long_idle_count > 0) && (
          <span className="mt-1 flex flex-wrap gap-1 text-[11px]">
            {live && <span className="rounded-full bg-moving/14 px-1.5 font-semibold text-moving-ink">Live</span>}
            {t.overspeed_count > 0 && <span className="rounded-full bg-critical/10 px-1.5 font-semibold text-critical-ink">{t.overspeed_count}× overspeed</span>}
            {t.long_idle_count > 0 && <span className="rounded-full bg-warning/12 px-1.5 font-semibold text-warning-ink">Long idle</span>}
          </span>
        )}
      </span>
      <span className="text-right text-[12px] leading-tight text-label-2 tabular">
        <span className="block font-semibold text-label">{formatKm(Number(t.distance_km))}</span>
        {formatDuration(t.duration_s)}
      </span>
    </button>
  )
}
